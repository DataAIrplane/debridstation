"""La base SQLite : un torrent par ligne avec son état, ses liens, et l'historique des passages."""

from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from typing import Iterable, Iterator

from .alldebrid import Lien

# Le parcours d'un torrent
ETATS = {
    "recu": "Reçu",                # déposé par un *arr, en attente d'envoi
    "en_cours": "Sur AllDebrid",   # envoyé, AllDebrid le télécharge
    "publie": "Dans le flux RSS",  # liens publiés pour Download Station
    "erreur": "En erreur",         # en erreur sur AllDebrid, relancé à chaque passage
    "refuse": "Refusé",            # refusé pour de bon par AllDebrid (fichier invalide)
    "abandonne": "Abandonné",      # resté en erreur trop longtemps, supprimé d'AllDebrid
    "historise": "Terminé",        # supprimé d'AllDebrid et retiré du flux RSS
}

SCHEMA = """
CREATE TABLE IF NOT EXISTS torrents (
    id               INTEGER PRIMARY KEY,
    nom              TEXT NOT NULL,     -- nom du fichier déposé par Radarr, Sonarr ou Chaptarr
    type             TEXT NOT NULL,     -- 'torrent' ou 'magnet'
    etat             TEXT NOT NULL,     -- une clé de ETATS
    magnet_id        TEXT,              -- identifiant du torrent sur AllDebrid
    nom_alldebrid    TEXT,
    code_alldebrid   INTEGER,
    statut_alldebrid TEXT,
    message          TEXT,              -- dernière erreur rencontrée
    tentatives       INTEGER NOT NULL DEFAULT 0,
    recu_le          TEXT NOT NULL,     -- dates en UTC, format ISO
    publie_le        TEXT,
    erreur_le        TEXT,              -- première erreur sur AllDebrid : le délai d'abandon part de là
    maj_le           TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS torrents_etat ON torrents (etat);

CREATE TABLE IF NOT EXISTS liens (
    torrent_id INTEGER NOT NULL REFERENCES torrents (id) ON DELETE CASCADE,
    position   INTEGER NOT NULL,
    nom        TEXT NOT NULL,
    url        TEXT NOT NULL,
    PRIMARY KEY (torrent_id, position)
);

CREATE TABLE IF NOT EXISTS passages (
    id      INTEGER PRIMARY KEY,
    debut   TEXT NOT NULL,
    fin     TEXT,
    bilan   TEXT,
    journal TEXT
);
"""

COLONNES_MODIFIABLES = {
    "etat", "magnet_id", "nom_alldebrid", "code_alldebrid", "statut_alldebrid",
    "message", "tentatives", "publie_le", "erreur_le",
}

# Colonnes ajoutées après la première version : ajoutées aux bases existantes au démarrage
COLONNES_AJOUTEES = {"erreur_le": "TEXT"}

# États qui ne bougeront plus : effacés de la base après HISTORIQUE_JOURS
ETATS_FINIS = ("historise", "refuse", "abandonne")


def horodatage(moment: datetime) -> str:
    return moment.isoformat(timespec="seconds")


class Base:
    def __init__(self, chemin: Path):
        self.chemin = chemin
        chemin.parent.mkdir(parents=True, exist_ok=True)
        with self.connexion() as c:
            c.execute("PRAGMA journal_mode = WAL")  # lectures de la page d'état pendant un passage
            c.executescript(SCHEMA)
            existantes = {ligne["name"] for ligne in c.execute("PRAGMA table_info(torrents)")}
            for colonne, type_ in COLONNES_AJOUTEES.items():
                if colonne not in existantes:
                    c.execute(f"ALTER TABLE torrents ADD COLUMN {colonne} {type_}")

    @contextmanager
    def connexion(self) -> Iterator[sqlite3.Connection]:
        """Une connexion par opération : la page web et les passages tournent dans des fils différents."""
        c = sqlite3.connect(self.chemin, timeout=30)
        c.row_factory = sqlite3.Row
        c.execute("PRAGMA foreign_keys = ON")
        try:
            yield c
            c.commit()
        except Exception:
            c.rollback()
            raise
        finally:
            c.close()

    # ------------------------------------------------------------ Torrents

    def ajouter(self, nom: str, type_: str, moment: datetime) -> int:
        with self.connexion() as c:
            curseur = c.execute(
                "INSERT INTO torrents (nom, type, etat, recu_le, maj_le) VALUES (?, ?, 'recu', ?, ?)",
                (nom, type_, horodatage(moment), horodatage(moment)),
            )
            return curseur.lastrowid

    def retirer(self, identifiant: int) -> None:
        with self.connexion() as c:
            c.execute("DELETE FROM torrents WHERE id = ?", (identifiant,))

    def modifier(self, identifiant: int, moment: datetime, **champs) -> None:
        inconnues = set(champs) - COLONNES_MODIFIABLES
        if inconnues:
            raise ValueError(f"colonnes inconnues : {inconnues}")
        affectations = ", ".join(f"{colonne} = ?" for colonne in champs)
        with self.connexion() as c:
            c.execute(
                f"UPDATE torrents SET {affectations}, maj_le = ? WHERE id = ?",
                (*champs.values(), horodatage(moment), identifiant),
            )

    def torrent(self, identifiant: int) -> sqlite3.Row | None:
        with self.connexion() as c:
            return c.execute("SELECT * FROM torrents WHERE id = ?", (identifiant,)).fetchone()

    def torrents(self, etat: str) -> list[sqlite3.Row]:
        with self.connexion() as c:
            return c.execute("SELECT * FROM torrents WHERE etat = ? ORDER BY id", (etat,)).fetchall()

    def publier(self, identifiant: int, liens: Iterable[Lien], moment: datetime, **champs) -> None:
        """Enregistre les liens et passe le torrent dans le flux RSS, en une seule fois."""
        with self.connexion() as c:
            c.execute("DELETE FROM liens WHERE torrent_id = ?", (identifiant,))
            c.executemany(
                "INSERT INTO liens (torrent_id, position, nom, url) VALUES (?, ?, ?, ?)",
                [(identifiant, i, lien.nom, lien.url) for i, lien in enumerate(liens, 1)],
            )
            c.execute(
                "UPDATE torrents SET etat = 'publie', publie_le = ?, maj_le = ?, message = NULL,"
                " code_alldebrid = ?, statut_alldebrid = ? WHERE id = ?",
                (horodatage(moment), horodatage(moment), champs.get("code_alldebrid"),
                 champs.get("statut_alldebrid"), identifiant),
            )

    def historiser(self, identifiant: int, moment: datetime) -> None:
        """Retire les liens du flux RSS et garde la ligne pour l'historique de la page d'état."""
        with self.connexion() as c:
            c.execute("DELETE FROM liens WHERE torrent_id = ?", (identifiant,))
            c.execute(
                "UPDATE torrents SET etat = 'historise', maj_le = ? WHERE id = ?",
                (horodatage(moment), identifiant),
            )

    def purger(self, avant: datetime) -> list[sqlite3.Row]:
        """Efface les torrents finis depuis longtemps. Renvoie les lignes effacées."""
        with self.connexion() as c:
            lignes = c.execute(
                f"SELECT * FROM torrents WHERE etat IN ({', '.join('?' * len(ETATS_FINIS))}) AND maj_le < ?",
                (*ETATS_FINIS, horodatage(avant)),
            ).fetchall()
            c.executemany("DELETE FROM torrents WHERE id = ?", [(ligne["id"],) for ligne in lignes])
            # Liens dont le torrent a été effacé à la main (dans sqlite-web, par exemple)
            c.execute("DELETE FROM liens WHERE torrent_id NOT IN (SELECT id FROM torrents)")
            return lignes

    # ------------------------------------------------------------ Lectures pour la page web

    def liens_publies(self) -> list[sqlite3.Row]:
        with self.connexion() as c:
            return c.execute(
                "SELECT t.id, t.nom, l.position, l.nom AS fichier, l.url,"
                " (SELECT COUNT(*) FROM liens WHERE torrent_id = t.id) AS total"
                " FROM liens l JOIN torrents t ON t.id = l.torrent_id"
                " WHERE t.etat = 'publie' ORDER BY t.publie_le, t.id, l.position"
            ).fetchall()

    def recents(self, limite: int = 200) -> list[sqlite3.Row]:
        with self.connexion() as c:
            return c.execute(
                "SELECT t.*, (SELECT COUNT(*) FROM liens WHERE torrent_id = t.id) AS nb_liens"
                " FROM torrents t ORDER BY (t.etat IN ('historise', 'refuse', 'abandonne')), t.id DESC LIMIT ?",
                (limite,),
            ).fetchall()

    def compter(self) -> dict[str, int]:
        with self.connexion() as c:
            nombres = dict(c.execute("SELECT etat, COUNT(*) FROM torrents GROUP BY etat").fetchall())
        return {etat: nombres.get(etat, 0) for etat in ETATS}

    # ------------------------------------------------------------ Passages

    def debut_passage(self, moment: datetime) -> int:
        with self.connexion() as c:
            return c.execute("INSERT INTO passages (debut) VALUES (?)", (horodatage(moment),)).lastrowid

    def fin_passage(self, identifiant: int, moment: datetime, bilan: str, journal: str) -> None:
        with self.connexion() as c:
            c.execute(
                "UPDATE passages SET fin = ?, bilan = ?, journal = ? WHERE id = ?",
                (horodatage(moment), bilan, journal, identifiant),
            )
            # On ne garde que les 500 derniers passages (un peu moins de deux jours)
            c.execute("DELETE FROM passages WHERE id <= ?", (identifiant - 500,))

    def dernier_passage(self) -> sqlite3.Row | None:
        with self.connexion() as c:
            return c.execute("SELECT * FROM passages WHERE fin IS NOT NULL ORDER BY id DESC LIMIT 1").fetchone()
