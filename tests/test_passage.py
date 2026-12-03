"""Le parcours complet d'un torrent, avec un faux AllDebrid et une horloge que l'on fait avancer."""

from datetime import datetime, timedelta, timezone

import pytest

from debridstation.alldebrid import ErreurAllDebrid, Lien
from debridstation.base import Base
from debridstation.passage import Passage


class FauxAllDebrid:
    """Imite AllDebrid : chaque torrent envoyé reçoit un identifiant et un état que le test choisit."""

    def __init__(self):
        self.torrents = {}         # identifiant -> statusCode
        self.liens_prets = {}      # identifiant -> liste de Lien
        self.envois, self.suppressions, self.relances = [], [], []
        self.refus_envoi = None    # code d'erreur à renvoyer au prochain envoi
        self.refus_relance = None
        self.refus_suppression = None
        self.dernier = 100

    def _creer(self, contenu):
        if self.refus_envoi:
            raise ErreurAllDebrid(self.refus_envoi)
        self.dernier += 1
        self.torrents[str(self.dernier)] = 0
        self.envois.append(contenu)
        return {"id": self.dernier, "name": "Nom chez AllDebrid", "hash": "abc"}

    def envoyer_torrent(self, chemin, nom):
        return self._creer(nom)

    def envoyer_magnet(self, magnet):
        return self._creer(magnet)

    def etat(self, identifiant):
        code = self.torrents[identifiant]
        return {"id": identifiant, "statusCode": code,
                "status": {0: "In Queue", 1: "Downloading", 4: "Ready"}.get(code, "File not available - no peer")}

    def liens(self, identifiant):
        return self.liens_prets.get(identifiant, [])

    def supprimer(self, identifiant):
        if self.refus_suppression:
            raise ErreurAllDebrid(self.refus_suppression)
        self.suppressions.append(identifiant)

    def relancer(self, identifiant):
        if self.refus_relance:
            raise ErreurAllDebrid(self.refus_relance, "File not available due to no peer")
        self.relances.append(identifiant)
        self.torrents[identifiant] = 1


class Horloge:
    def __init__(self):
        self.moment = datetime(2026, 11, 13, 10, 0, tzinfo=timezone.utc)

    def __call__(self):
        return self.moment

    def avancer(self, **duree):
        self.moment += timedelta(**duree)


@pytest.fixture
def monde(tmp_path):
    depot = tmp_path / "torrents"
    depot.mkdir()
    base = Base(tmp_path / "data" / "debridstation.db")
    alldebrid = FauxAllDebrid()
    horloge = Horloge()
    passage = Passage(base, alldebrid, depot, tmp_path / "data", conserver_jours=2,
                      horloge=horloge, age_minimum_secondes=0)
    return depot, base, alldebrid, horloge, passage


def deposer(depot, nom="Film.2026.MULTi.1080p.torrent", contenu=b"d4:infoe"):
    (depot / nom).write_bytes(contenu)


def test_parcours_complet(monde):
    depot, base, alldebrid, horloge, passage = monde
    deposer(depot)

    rapport = passage.lancer()
    assert list(depot.iterdir()) == []                       # le fichier a quitté le dossier surveillé
    assert [t["etat"] for t in base.recents()] == ["en_cours"]
    assert alldebrid.envois == ["Film.2026.MULTi.1080p.torrent"]
    assert "✔ Film.2026.MULTi.1080p" in rapport.texte

    passage.lancer()                                         # toujours en téléchargement
    assert base.recents()[0]["statut_alldebrid"] == "In Queue"

    alldebrid.torrents["101"] = 4
    alldebrid.liens_prets["101"] = [Lien("Film.mkv", "https://alldebrid.com/f/a"),
                                    Lien("Film.nfo", "https://alldebrid.com/f/b")]
    rapport = passage.lancer()
    assert "2 lien(s) publié(s)" in rapport.texte
    assert [ligne["url"] for ligne in base.liens_publies()] == ["https://alldebrid.com/f/a", "https://alldebrid.com/f/b"]

    horloge.avancer(days=1)
    passage.lancer()                                         # pas encore deux jours après la publication
    assert alldebrid.suppressions == []

    horloge.avancer(days=1, minutes=1)
    passage.lancer()
    assert alldebrid.suppressions == ["101"]
    assert base.recents()[0]["etat"] == "historise"
    assert base.liens_publies() == []

    horloge.avancer(days=6)
    passage.lancer()
    assert base.recents()[0]["etat"] == "historise"          # encore dans l'historique

    horloge.avancer(days=2)
    passage.lancer()
    assert base.recents() == []                              # effacé 7 jours après la fin


def test_les_deux_jours_comptent_depuis_la_publication(monde):
    """Un torrent resté longtemps sur AllDebrid garde ses deux jours dans le flux RSS."""
    depot, base, alldebrid, horloge, passage = monde
    deposer(depot)
    passage.lancer()
    horloge.avancer(days=5)
    alldebrid.torrents["101"] = 4
    alldebrid.liens_prets["101"] = [Lien("Film.mkv", "https://alldebrid.com/f/a")]
    passage.lancer()
    passage.lancer()
    assert alldebrid.suppressions == []
    assert len(base.liens_publies()) == 1


def test_liens_pas_encore_prets(monde):
    depot, base, alldebrid, _, passage = monde
    deposer(depot)
    passage.lancer()
    alldebrid.torrents["101"] = 4
    rapport = passage.lancer()
    assert base.recents()[0]["etat"] == "en_cours"
    assert "liens pas encore disponibles" in rapport.texte


def test_limite_de_torrents_actifs(monde):
    depot, base, alldebrid, _, passage = monde
    for i in range(3):
        deposer(depot, f"Episode.{i}.torrent")
    alldebrid.refus_envoi = "MAGNET_TOO_MANY_ACTIVE"
    rapport = passage.lancer()
    assert [t["etat"] for t in base.recents()] == ["recu"] * 3
    assert rapport.texte.count("■") == 1                     # l'étape s'arrête au premier refus

    alldebrid.refus_envoi = None
    passage.lancer()
    assert [t["etat"] for t in base.recents()] == ["en_cours"] * 3


def test_fichier_refuse_pour_de_bon(monde):
    depot, base, alldebrid, _, passage = monde
    deposer(depot)
    alldebrid.refus_envoi = "MAGNET_INVALID_FILE"
    passage.lancer()
    assert base.recents()[0]["etat"] == "refuse"
    alldebrid.refus_envoi = None
    passage.lancer()
    assert alldebrid.envois == []                            # il n'est plus renvoyé


def test_erreur_puis_relance(monde):
    depot, base, alldebrid, _, passage = monde
    deposer(depot)
    passage.lancer()
    alldebrid.torrents["101"] = 15
    alldebrid.refus_relance = "MAGNET_PROCESSING_COOLDOWN"
    rapport = passage.lancer()
    assert base.recents()[0]["etat"] == "erreur"
    assert "relance refusée pour l'instant" in rapport.texte

    alldebrid.refus_relance = None
    passage.lancer()
    assert alldebrid.relances == ["101"]
    assert base.recents()[0]["etat"] == "en_cours"


def test_torrent_deja_supprime_sur_alldebrid(monde):
    depot, base, alldebrid, horloge, passage = monde
    deposer(depot)
    passage.lancer()
    alldebrid.torrents["101"] = 4
    alldebrid.liens_prets["101"] = [Lien("Film.mkv", "https://alldebrid.com/f/a")]
    passage.lancer()
    horloge.avancer(days=3)
    alldebrid.refus_suppression = "MAGNET_INVALID_ID"
    passage.lancer()
    assert base.recents()[0]["etat"] == "historise"


def test_lien_magnet(monde):
    depot, base, alldebrid, _, passage = monde
    deposer(depot, "Serie.S01E01.magnet", b"magnet:?xt=urn:btih:abc\n")
    passage.lancer()
    assert alldebrid.envois == ["magnet:?xt=urn:btih:abc"]
    assert base.recents()[0]["type"] == "magnet"


def test_fichier_en_cours_d_ecriture(monde, tmp_path):
    depot, base, alldebrid, horloge, _ = monde
    passage = Passage(base, alldebrid, depot, tmp_path / "data", horloge=horloge, age_minimum_secondes=3600)
    deposer(depot)
    rapport = passage.lancer()
    assert base.recents() == []
    assert "en cours d'écriture" in rapport.texte


def test_autres_fichiers_ignores(monde):
    depot, base, _, _, passage = monde
    deposer(depot, "lisez-moi.txt")
    passage.lancer()
    assert base.recents() == []


def test_dossier_surveille_absent(monde):
    depot, base, alldebrid, horloge, passage = monde
    deposer(depot)
    passage.lancer()
    depot.rename(depot.with_name("ailleurs"))
    alldebrid.torrents["101"] = 4
    alldebrid.liens_prets["101"] = [Lien("Film.mkv", "https://alldebrid.com/f/a")]
    rapport = passage.lancer()
    assert "dossier surveillé introuvable" in rapport.texte
    assert base.recents()[0]["etat"] == "publie"            # les autres étapes ont tourné


class FauxArr:
    nom = "Sonarr"

    def __init__(self):
        self.echecs = []

    def telechargements(self, nom_fichier):
        return [{"id": 42, "sourceTitle": nom_fichier}]

    def marquer_echec(self, lignes):
        self.echecs += [ligne["id"] for ligne in lignes]


def en_erreur(monde, arrs=()):
    """Un torrent envoyé, puis en erreur sur AllDebrid, dont la relance est refusée."""
    depot, base, alldebrid, horloge, _ = monde
    passage = Passage(base, alldebrid, depot, depot.parent / "data", abandon_jours=1, arrs=arrs,
                      horloge=horloge, age_minimum_secondes=0)
    deposer(depot)
    passage.lancer()
    alldebrid.torrents["101"] = 15
    alldebrid.refus_relance = "MAGNET_PROCESSING_COOLDOWN"
    passage.lancer()
    return passage


def test_abandon_apres_un_jour_en_erreur(monde):
    _, base, alldebrid, horloge, _ = monde
    sonarr = FauxArr()
    passage = en_erreur(monde, [sonarr])

    horloge.avancer(hours=23)
    passage.lancer()
    assert base.recents()[0]["etat"] == "erreur"             # pas encore un jour

    horloge.avancer(hours=2)
    rapport = passage.lancer()
    torrent = base.recents()[0]
    assert torrent["etat"] == "abandonne"
    assert alldebrid.suppressions == ["101"]                 # retiré d'AllDebrid
    assert sonarr.echecs == [42]                             # Sonarr prévenu
    assert "Sonarr prévenu" in torrent["message"]
    assert "✖ Film.2026.MULTi.1080p" in rapport.texte
    assert list(passage.dossier_torrents.iterdir()) == []


def test_le_delai_compte_depuis_la_premiere_erreur(monde):
    """Relancé, reparti, puis retombé en erreur : le compteur ne repart pas de zéro."""
    _, base, alldebrid, horloge, _ = monde
    passage = en_erreur(monde)
    premiere = base.recents()[0]["erreur_le"]

    alldebrid.refus_relance = None
    horloge.avancer(hours=12)
    passage.lancer()                                         # relancé : de nouveau en cours
    assert base.recents()[0]["etat"] == "en_cours"
    alldebrid.torrents["101"] = 15
    horloge.avancer(hours=6)
    passage.lancer()                                         # retombé en erreur, puis relancé
    assert base.recents()[0]["erreur_le"] == premiere

    alldebrid.torrents["101"] = 15
    horloge.avancer(hours=7)
    passage.lancer()                                         # 25 h après la première erreur
    assert base.recents()[0]["etat"] == "abandonne"


def test_abandon_sans_arr_configure(monde):
    _, base, _, horloge, _ = monde
    passage = en_erreur(monde)
    horloge.avancer(days=2)
    passage.lancer()
    assert "Aucun *arr configuré" in base.recents()[0]["message"]


def test_abandon_reporte_si_alldebrid_ne_repond_pas(monde):
    _, base, alldebrid, horloge, _ = monde
    passage = en_erreur(monde)
    horloge.avancer(days=2)
    alldebrid.refus_suppression = "RESEAU"
    passage.lancer()
    assert base.recents()[0]["etat"] == "erreur"             # nouvel essai au passage suivant
    alldebrid.refus_suppression = None
    passage.lancer()
    assert base.recents()[0]["etat"] == "abandonne"


def test_une_base_existante_recoit_les_nouvelles_colonnes(tmp_path):
    import sqlite3
    chemin = tmp_path / "ancienne.db"
    with sqlite3.connect(chemin) as c:
        c.execute("CREATE TABLE torrents (id INTEGER PRIMARY KEY, nom TEXT NOT NULL, type TEXT NOT NULL,"
                  " etat TEXT NOT NULL, magnet_id TEXT, nom_alldebrid TEXT, code_alldebrid INTEGER,"
                  " statut_alldebrid TEXT, message TEXT, tentatives INTEGER NOT NULL DEFAULT 0,"
                  " recu_le TEXT NOT NULL, publie_le TEXT, maj_le TEXT NOT NULL)")
    base = Base(chemin)
    with base.connexion() as c:
        assert "erreur_le" in {ligne["name"] for ligne in c.execute("PRAGMA table_info(torrents)")}


def test_bouton_supprimer(monde):
    depot, base, alldebrid, _, passage = monde
    deposer(depot)
    passage.lancer()
    alldebrid.torrents["101"] = 4
    alldebrid.liens_prets["101"] = [Lien("Film.mkv", "https://alldebrid.com/f/a")]
    passage.lancer()
    identifiant = base.recents()[0]["id"]

    assert passage.supprimer(identifiant) == "Film.2026.MULTi.1080p.torrent"
    assert alldebrid.suppressions == ["101"]
    assert base.recents() == []
    assert base.liens_publies() == []
    assert list(passage.dossier_torrents.iterdir()) == []


def test_supprimer_un_torrent_pas_encore_envoye(monde):
    depot, base, alldebrid, _, passage = monde
    deposer(depot)
    alldebrid.refus_envoi = "MAGNET_NO_SERVER"
    passage.lancer()
    passage.supprimer(base.recents()[0]["id"])
    assert alldebrid.suppressions == []                      # rien à supprimer sur AllDebrid
    assert base.recents() == []


def test_liens_orphelins_effaces(monde):
    """Un torrent effacé à la main dans sqlite-web, sans ses liens : le passage suivant les efface."""
    depot, base, alldebrid, _, passage = monde
    deposer(depot)
    passage.lancer()
    alldebrid.torrents["101"] = 4
    alldebrid.liens_prets["101"] = [Lien("Film.mkv", "https://alldebrid.com/f/a")]
    passage.lancer()
    with base.connexion() as c:
        c.execute("PRAGMA foreign_keys = OFF")
        c.execute("DELETE FROM torrents")
    passage.lancer()
    with base.connexion() as c:
        assert c.execute("SELECT COUNT(*) FROM liens").fetchone()[0] == 0


def test_une_erreur_n_arrete_pas_les_autres(monde):
    depot, base, alldebrid, _, passage = monde
    deposer(depot, "A.torrent")
    deposer(depot, "B.torrent")
    passage.lancer()
    alldebrid.torrents.pop("101")                            # KeyError dans le faux AllDebrid pour A
    rapport = passage.lancer()
    assert "✖ A" in rapport.texte
    assert rapport.compteurs["attente"] == 1                 # B a bien été suivi
