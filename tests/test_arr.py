"""Le signalement d'un échec à Radarr, Sonarr ou Chaptarr, face à des réponses imitant leur API."""

import pytest
import requests

from debridstation.arr import Arr, ErreurArr, normaliser, signaler_echec


class FausseReponse:
    def __init__(self, contenu=None, code=200):
        self.contenu, self.status_code = contenu, code
        self.content = b"" if contenu is None else b"{}"

    def json(self):
        return self.contenu


class FausseSession:
    """Remplace requests.Session : renvoie l'historique prévu et garde les requêtes envoyées."""

    def __init__(self, pages=None, code=200, panne=False):
        self.headers, self.requetes = {}, []
        self.pages, self.code, self.panne = pages or [], code, panne

    def request(self, methode, url, timeout=None, params=None):
        self.requetes.append((methode, url, params))
        if self.panne:
            raise requests.ConnectionError("refusé")
        if self.code != 200:
            return FausseReponse({}, self.code)
        if url.endswith("/history"):
            page = params["page"]
            records = self.pages[page - 1] if page <= len(self.pages) else []
            return FausseReponse({"page": page, "totalRecords": 100 * len(self.pages), "records": records})
        if url.endswith("/system/status"):
            return FausseReponse({"version": "5.14.0"})
        return FausseReponse(None)


def grab(identifiant, titre, type_="grabbed", date="2026-11-14T00:26:12Z", download_id=None):
    return {"id": identifiant, "eventType": type_, "sourceTitle": titre, "date": date, "downloadId": download_id}


def echecs(session):
    return [url.rsplit("/", 1)[1] for methode, url, _ in session.requetes if methode == "POST"]


def arr(session, nom="Sonarr", version="v3"):
    return Arr(nom, "http://192.168.1.20:8989/", "cle-de-test", version, session=session)


def test_le_nom_de_fichier_retrouve_le_titre():
    """L'*arr retire du nom de fichier les caractères interdits (« : » ici)."""
    assert normaliser("Black Lagoon: S01 MULTi 720p") == normaliser("Black Lagoon S01 MULTi 720p")


def test_retrouve_et_marque_en_echec():
    session = FausseSession(pages=[[grab(7, "Autre.Serie.S02"), grab(42, "Black.Lagoon.S01.MULTI.720p-NOTAG")]])
    message = signaler_echec([arr(session)], "Black.Lagoon.S01.MULTI.720p-NOTAG.torrent")
    assert "Sonarr prévenu" in message
    assert session.headers["X-Api-Key"] == "cle-de-test"
    assert session.requetes[-1][:2] == ("POST", "http://192.168.1.20:8989/api/v3/history/failed/42")


def test_ignore_les_autres_evenements():
    """Une ligne « downloadFailed » au même titre ne doit pas être prise pour le téléchargement."""
    session = FausseSession(pages=[[grab(5, "Film.2026", "downloadFailed"), grab(6, "Film.2026")]])
    assert [ligne["id"] for ligne in arr(session).telechargements("Film.2026.magnet")] == [6]


def test_cherche_sur_plusieurs_pages():
    session = FausseSession(pages=[[grab(1, "A")], [grab(2, "B")], [grab(3, "Film.2026")]])
    assert [ligne["id"] for ligne in arr(session).telechargements("Film.2026.torrent")] == [3]
    assert len(session.requetes) == 3


SAISON = "Black.Lagoon.S01.MULTI.VFF.720p.BluRay.HDLight.AC3.2.0.x264-NOTAG"


def test_saison_complete_sans_identifiant_de_telechargement():
    """Une ligne par épisode : toutes sont marquées, pas un envoi plus ancien de la même release."""
    session = FausseSession(pages=[[
        grab(12, SAISON, date="2026-11-14T00:26:13Z"),
        grab(11, SAISON, date="2026-11-14T00:26:12Z"),
        grab(10, SAISON, date="2026-11-14T00:26:12Z"),
        grab(3, SAISON, date="2026-11-01T20:00:00Z"),
    ]])
    signaler_echec([arr(session)], SAISON + ".torrent")
    assert echecs(session) == ["12", "11", "10"]


def test_saison_complete_avec_identifiant_de_telechargement():
    """Avec un identifiant, l'*arr retrouve seul les autres épisodes : une seule demande suffit."""
    session = FausseSession(pages=[[grab(i, SAISON, download_id="ABC") for i in (12, 11, 10)]
                                   + [grab(3, SAISON, download_id="ANCIEN")]])
    signaler_echec([arr(session)], SAISON + ".torrent")
    assert echecs(session) == ["12"]


def test_le_premier_arr_ne_l_a_pas_demande():
    radarr = arr(FausseSession(pages=[[grab(1, "Un.Film")]]), "Radarr")
    sonarr = arr(FausseSession(pages=[[grab(9, "Une.Serie.S01")]]))
    assert "Sonarr prévenu" in signaler_echec([radarr, sonarr], "Une.Serie.S01.torrent")


def test_personne_ne_l_a_demande():
    message = signaler_echec([arr(FausseSession(pages=[[grab(1, "Autre")]]))], "Depot.Manuel.torrent")
    assert "Aucun *arr ne l'avait demandé" in message


def test_aucun_arr_configure():
    assert "Aucun *arr configuré" in signaler_echec([], "Film.torrent")


def test_cle_refusee():
    with pytest.raises(ErreurArr, match="refuse la clé API"):
        arr(FausseSession(code=401)).version()


def test_arr_injoignable():
    message = signaler_echec([arr(FausseSession(panne=True), "Radarr")], "Film.torrent")
    assert "Radarr injoignable" in message
    assert "relancer une recherche à la main" in message


def test_api_v1_de_chaptarr():
    session = FausseSession(pages=[[grab(3, "Un.Livre.Audio")]])
    signaler_echec([arr(session, "Chaptarr", "v1")], "Un.Livre.Audio.torrent")
    assert session.requetes[-1][1].endswith("/api/v1/history/failed/3")
