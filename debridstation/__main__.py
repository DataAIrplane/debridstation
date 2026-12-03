"""Point d'entrée du conteneur : `python -m debridstation`."""

from __future__ import annotations

import logging
import sys

from waitress import serve

from . import __version__
from .alldebrid import AllDebrid
from .arr import Arr, ErreurArr
from .base import Base
from .passage import Moteur, Passage
from .reglages import Reglages
from .web import creer_application

PORT = 8080  # port dans le conteneur ; le port visible se règle dans docker-compose.yml

log = logging.getLogger("debridstation")


def connecter_arrs(reglages: Reglages) -> list[Arr]:
    """Les *arr configurés dans le .env, avec une vérification de l'adresse et de la clé au démarrage."""
    arrs = [Arr(r.nom, r.url, r.cle, r.version_api) for r in reglages.arrs]
    if not arrs:
        log.info("Aucun *arr configuré : un torrent abandonné ne sera signalé que sur la page d'état")
    for arr in arrs:
        try:
            log.info("%s joint (version %s) : il sera prévenu des torrents abandonnés", arr.nom, arr.version())
        except ErreurArr as e:
            log.warning("%s : %s. Vérifier son adresse et sa clé dans le .env", arr.nom, e)
    return arrs


def main() -> None:
    logging.basicConfig(level=logging.INFO, stream=sys.stdout,
                        format="%(asctime)s %(levelname)-7s %(message)s", datefmt="%d/%m/%Y %H:%M:%S")
    reglages = Reglages.depuis_environnement()

    base = Base(reglages.dossier_donnees / "debridstation.db")
    passage = Passage(base, AllDebrid(reglages.cle_alldebrid), reglages.dossier_surveille, reglages.dossier_donnees,
                      reglages.conserver_jours, reglages.historique_jours, reglages.abandon_jours,
                      connecter_arrs(reglages))
    moteur = Moteur(passage, base, reglages.intervalle_minutes)

    log.info("DebridStation %s : surveille %s, un passage toutes les %g min, page d'état sur le port %d",
             __version__, reglages.dossier_surveille, reglages.intervalle_minutes, PORT)
    moteur.demarrer()
    serve(creer_application(base, moteur, reglages.fuseau, reglages.historique_jours),
          host="0.0.0.0", port=PORT, threads=4, ident="DebridStation")


if __name__ == "__main__":
    main()
