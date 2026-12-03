"""Les réglages, lus dans les variables d'environnement (fichier .env de docker compose)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

# Les *arr que DebridStation peut prévenir d'un échec : nom, préfixe des variables, version de leur API
ARR_CONNUS = (("Radarr", "RADARR", "v3"), ("Sonarr", "SONARR", "v3"), ("Chaptarr", "CHAPTARR", "v1"))


@dataclass(frozen=True)
class ReglageArr:
    nom: str
    url: str
    cle: str
    version_api: str


@dataclass(frozen=True)
class Reglages:
    cle_alldebrid: str
    dossier_surveille: Path
    dossier_donnees: Path
    intervalle_minutes: float
    conserver_jours: float
    historique_jours: float
    abandon_jours: float
    arrs: tuple[ReglageArr, ...]
    fuseau: str

    @classmethod
    def depuis_environnement(cls) -> Reglages:
        cle = os.environ.get("ALLDEBRID_API_KEY", "").strip()
        if not cle:
            raise SystemExit("ALLDEBRID_API_KEY est vide : ajouter la clé API AllDebrid dans le fichier .env")
        return cls(
            cle_alldebrid=cle,
            dossier_surveille=Path(os.environ.get("DOSSIER_SURVEILLE", "/torrents")),
            dossier_donnees=Path(os.environ.get("DOSSIER_DONNEES", "/data")),
            intervalle_minutes=float(os.environ.get("INTERVALLE_MINUTES", "5")),
            conserver_jours=float(os.environ.get("CONSERVER_JOURS", "2")),
            historique_jours=float(os.environ.get("HISTORIQUE_JOURS", "7")),
            abandon_jours=float(os.environ.get("ABANDON_JOURS", "1")),
            arrs=tuple(
                ReglageArr(nom, os.environ[f"{prefixe}_URL"].strip(), os.environ[f"{prefixe}_API_KEY"].strip(),
                           os.environ.get(f"{prefixe}_API", version).strip())
                for nom, prefixe, version in ARR_CONNUS
                if os.environ.get(f"{prefixe}_URL", "").strip() and os.environ.get(f"{prefixe}_API_KEY", "").strip()
            ),
            fuseau=os.environ.get("TZ", "Europe/Paris"),
        )
