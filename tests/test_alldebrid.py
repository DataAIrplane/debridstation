"""Le client AllDebrid face à des réponses de l'API recopiées de sa documentation."""

import pytest

from debridstation.alldebrid import AllDebrid, ErreurAllDebrid, Lien, extraire_liens


class FausseReponse:
    def __init__(self, contenu, code=200):
        self.contenu, self.status_code = contenu, code

    def json(self):
        if isinstance(self.contenu, Exception):
            raise self.contenu
        return self.contenu


class FausseSession:
    """Remplace requests.Session : garde les requêtes envoyées et renvoie la réponse prévue."""

    def __init__(self, contenu):
        self.headers, self.requetes, self.contenu = {}, [], contenu

    def post(self, url, files=None, timeout=None):
        champs = {nom: valeur[1] for nom, valeur in files or [] if valeur[0] is None}
        self.requetes.append({"url": url, "champs": champs, "fichiers": [n for n, v in files or [] if v[0]]})
        return FausseReponse(self.contenu)


def client(contenu):
    session = FausseSession(contenu)
    return AllDebrid("cle-de-test", session=session), session


def test_cle_dans_l_en_tete_et_parametres_dans_le_corps():
    alldebrid, session = client({"status": "success", "data": {"message": "ok"}})
    alldebrid.supprimer("123")
    assert session.headers["Authorization"] == "Bearer cle-de-test"
    assert session.requetes[0]["url"] == "https://api.alldebrid.com/v4/magnet/delete"
    assert "?" not in session.requetes[0]["url"]
    assert session.requetes[0]["champs"] == {"id": "123"}


def test_erreur_de_l_api():
    alldebrid, _ = client({"status": "error", "error": {"code": "AUTH_BAD_APIKEY", "message": "The auth apikey is invalid"}})
    with pytest.raises(ErreurAllDebrid) as e:
        alldebrid.relancer("1")
    assert e.value.code == "AUTH_BAD_APIKEY"


def test_reponse_illisible():
    alldebrid, _ = client(ValueError("pas du JSON"))
    with pytest.raises(ErreurAllDebrid) as e:
        alldebrid.relancer("1")
    assert e.value.code == "REPONSE_ILLISIBLE"


def test_envoi_d_un_fichier(tmp_path):
    fichier = tmp_path / "film.torrent"
    fichier.write_bytes(b"d4:infod4:name4:testee")
    alldebrid, session = client({"status": "success", "data": {"files": [
        {"file": "film.torrent", "name": "Film", "size": 1, "hash": "abc", "ready": False, "id": 123456}]}})
    cree = alldebrid.envoyer_torrent(fichier, "film.torrent")
    assert cree["id"] == 123456
    assert session.requetes[0]["fichiers"] == ["files[0]"]


def test_erreur_cachee_dans_une_reponse_success(tmp_path):
    """C'est ce qui bloquait l'ancienne version : le fichier refusé était pris pour un envoi réussi."""
    fichier = tmp_path / "film.torrent"
    fichier.write_bytes(b"x")
    alldebrid, _ = client({"status": "success", "data": {"files": [
        {"file": "film.torrent", "error": {"code": "MAGNET_TOO_MANY_ACTIVE", "message": "Too many active magnets"}}]}})
    with pytest.raises(ErreurAllDebrid) as e:
        alldebrid.envoyer_torrent(fichier, "film.torrent")
    assert e.value.code == "MAGNET_TOO_MANY_ACTIVE"


def test_envoi_d_un_magnet():
    alldebrid, session = client({"status": "success", "data": {"magnets": [
        {"magnet": "magnet:?xt=urn:btih:abc", "name": "Film", "id": 42, "hash": "abc", "ready": True}]}})
    assert alldebrid.envoyer_magnet("magnet:?xt=urn:btih:abc")["id"] == 42
    assert session.requetes[0]["champs"] == {"magnets[]": "magnet:?xt=urn:btih:abc"}


@pytest.mark.parametrize("magnets", [
    {"id": 7, "status": "Ready", "statusCode": 4},           # un objet
    [{"id": 7, "status": "Ready", "statusCode": 4}],         # une liste d'un élément
    [{"id": 8, "statusCode": 1}, {"id": 7, "status": "Ready", "statusCode": 4}],  # tout le compte
])
def test_etat_sous_toutes_ses_formes(magnets):
    alldebrid, _ = client({"status": "success", "data": {"magnets": magnets}})
    assert alldebrid.etat("7")["statusCode"] == 4


def test_etat_absent_de_la_reponse():
    alldebrid, _ = client({"status": "success", "data": {"magnets": [{"id": 8, "statusCode": 1}]}})
    with pytest.raises(ErreurAllDebrid) as e:
        alldebrid.etat("7")
    assert e.value.code == "TORRENT_ABSENT"


def test_liens_imbriques():
    alldebrid, session = client({"status": "success", "data": {"magnets": [
        {"id": "456", "error": {"code": "MAGNET_INVALID_ID", "message": "invalide"}},
        {"id": "123", "files": [
            {"n": "Episode 01.mkv", "s": 1, "l": "https://alldebrid.com/f/a"},
            {"n": "Extras", "e": [
                {"n": "Opening.mkv", "s": 1, "l": "https://alldebrid.com/f/b"},
                {"n": "Vide", "e": []},
            ]},
        ]},
    ]}})
    assert alldebrid.liens("123") == [
        Lien("Episode 01.mkv", "https://alldebrid.com/f/a"),
        Lien("Extras/Opening.mkv", "https://alldebrid.com/f/b"),
    ]
    assert session.requetes[0]["champs"] == {"id[]": "123"}


def test_liens_en_erreur():
    alldebrid, _ = client({"status": "success", "data": {"magnets": [
        {"id": "123", "error": {"code": "MAGNET_INVALID_ID", "message": "invalide"}}]}})
    with pytest.raises(ErreurAllDebrid) as e:
        alldebrid.liens("123")
    assert e.value.code == "MAGNET_INVALID_ID"


def test_arborescence_vide():
    assert extraire_liens([]) == []
