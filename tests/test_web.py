"""La page d'état, le bouton et le flux RSS."""

import xml.etree.ElementTree as ET
from datetime import datetime, timezone

import pytest

from debridstation.alldebrid import Lien
from debridstation.base import Base
from debridstation.web import creer_application, flux_rss

MOMENT = datetime(2026, 11, 13, 9, 25, tzinfo=timezone.utc)


class FauxMoteur:
    en_cours = False
    prochain = None
    demandes = 0

    def __init__(self, base=None):
        self.base = base

    def demander(self):
        self.demandes += 1

    def supprimer(self, identifiant):
        torrent = self.base.torrent(identifiant)
        if torrent is None:
            raise LookupError(f"torrent {identifiant} introuvable")
        self.base.retirer(identifiant)
        return torrent["nom"]


@pytest.fixture
def base(tmp_path):
    base = Base(tmp_path / "debridstation.db")
    identifiant = base.ajouter("Film & Co.2026.torrent", "torrent", MOMENT)
    base.publier(identifiant, [Lien("Film.mkv", "https://alldebrid.com/f/a?x=1&y=2")], MOMENT,
                 code_alldebrid=4, statut_alldebrid="Ready")
    base.ajouter("Serie.S01E01.magnet", "magnet", MOMENT)
    return base


@pytest.fixture
def navigateur(base):
    moteur = FauxMoteur(base)
    app = creer_application(base, moteur, "Europe/Paris")
    return app.test_client(), moteur


def test_page_d_etat(navigateur):
    client, _ = navigateur
    page = client.get("/").get_data(as_text=True)
    assert "Film &amp; Co.2026" in page
    assert "Dans le flux RSS" in page
    assert "lien magnet" in page
    assert "13/11 10:25" in page                     # heure de Paris
    assert "http://localhost/rss" in page


def test_bouton_lancer_un_passage(navigateur):
    client, moteur = navigateur
    reponse = client.post("/passage")
    assert reponse.status_code == 302
    assert moteur.demandes == 1


def test_bouton_supprimer(navigateur):
    client, _ = navigateur
    page = client.post("/torrents/1/supprimer", follow_redirects=True).get_data(as_text=True)
    assert "Supprimé : Film &amp; Co.2026" in page
    assert "alldebrid.com/f/a" not in client.get("/rss").get_data(as_text=True)


def test_supprimer_un_torrent_inconnu(navigateur):
    client, _ = navigateur
    page = client.post("/torrents/99/supprimer", follow_redirects=True).get_data(as_text=True)
    assert "Suppression impossible" in page


def test_flux_rss_valide(navigateur):
    client, _ = navigateur
    reponse = client.get("/rss")
    assert reponse.mimetype == "application/rss+xml"
    canal = ET.fromstring(reponse.get_data()).find("channel")
    elements = canal.findall("item")
    assert elements[0].find("title").text == "Initialisation RSS"
    assert elements[1].find("title").text == "Film & Co.2026 (1/1)"
    assert elements[1].find("link").text == "https://alldebrid.com/f/a?x=1&y=2"


def test_flux_rss_vide():
    canal = ET.fromstring(flux_rss([], "http://nas/")).find("channel")
    assert [e.find("title").text for e in canal.findall("item")] == ["Initialisation RSS"]


def test_sante(navigateur):
    client, _ = navigateur
    assert client.get("/sante").get_data(as_text=True) == "ok"
