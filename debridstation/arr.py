"""Prévenir Radarr, Sonarr ou Chaptarr qu'un téléchargement a échoué.

Avec le client « Torrent Blackhole », un *arr ne sait rien de ce que devient le fichier qu'il dépose.
Quand DebridStation abandonne un torrent, il retrouve la ligne « Grabbed » correspondante dans
l'historique de l'*arr et la marque en échec, comme le bouton « Mark as Failed » de l'onglet History :
l'*arr met la release sur liste noire et cherche une autre version (option « Redownload Failed »).
"""

from __future__ import annotations

import re
from datetime import datetime, timedelta
from typing import Iterable

import requests


class ErreurArr(Exception):
    pass


def normaliser(titre: str) -> str:
    """Le titre réduit à ses lettres et chiffres : l'*arr retire du nom de fichier les caractères interdits."""
    return "".join(c for c in titre.lower() if c.isalnum())


def sans_extension(nom: str) -> str:
    return re.sub(r"\.(torrent|magnet)$", "", nom, flags=re.IGNORECASE)


class Arr:
    def __init__(self, nom: str, url: str, cle: str, version_api: str = "v3",
                 session: requests.Session | None = None, delai: float = 20):
        self.nom = nom
        self.url = url.rstrip("/")
        self.version_api = version_api
        self.session = session or requests.Session()
        self.session.headers["X-Api-Key"] = cle
        self.delai = delai

    def _appel(self, methode: str, chemin: str, **options):
        try:
            reponse = self.session.request(methode, f"{self.url}/api/{self.version_api}/{chemin}",
                                           timeout=self.delai, **options)
        except requests.RequestException as e:
            raise ErreurArr(f"{self.nom} injoignable ({type(e).__name__})") from e
        if reponse.status_code == 401:
            raise ErreurArr(f"{self.nom} refuse la clé API")
        if reponse.status_code >= 400:
            raise ErreurArr(f"{self.nom} a répondu HTTP {reponse.status_code}")
        try:
            return reponse.json() if reponse.content else None
        except ValueError:
            raise ErreurArr(f"{self.nom} a renvoyé une réponse illisible") from None

    def version(self) -> str:
        """Pour vérifier au démarrage que l'adresse et la clé sont bonnes."""
        return (self._appel("GET", "system/status") or {}).get("version", "?")

    def telechargements(self, nom_fichier: str, pages: int = 5) -> list[dict]:
        """Les lignes « Grabbed » du dernier envoi de ce fichier, parmi les 500 plus récentes.

        Une saison complète donne une ligne par épisode dans Sonarr : elles ont toutes le même titre.
        """
        cible = normaliser(sans_extension(nom_fichier))
        trouvees = []
        for page in range(1, pages + 1):
            donnees = self._appel("GET", "history", params={
                "page": page, "pageSize": 100, "sortKey": "date", "sortDirection": "descending", "eventType": 1,
            }) or {}
            trouvees += [ligne for ligne in donnees.get("records") or []
                         if ligne.get("eventType") in ("grabbed", 1)
                         and normaliser(ligne.get("sourceTitle", "")) == cible]
            if page * 100 >= (donnees.get("totalRecords") or 0):
                break
        if not trouvees:
            return []
        # Seulement le dernier envoi : la même release a pu être demandée plusieurs fois
        dernier = trouvees[0]
        if dernier.get("downloadId"):
            return [ligne for ligne in trouvees if ligne.get("downloadId") == dernier["downloadId"]]
        reference = _date(dernier)
        return [ligne for ligne in trouvees
                if reference and _date(ligne) and abs(reference - _date(ligne)) <= timedelta(minutes=10)] or [dernier]

    def marquer_echec(self, lignes: list[dict]) -> None:
        """Marque l'envoi en échec. Avec un identifiant de téléchargement, l'*arr retrouve seul toutes ses
        lignes (tous les épisodes) à partir d'une seule ; sans, il faut les marquer une par une."""
        if lignes[0].get("downloadId"):
            lignes = lignes[:1]
        for ligne in lignes:
            self._appel("POST", f"history/failed/{ligne['id']}")


def _date(ligne: dict) -> datetime | None:
    try:
        return datetime.fromisoformat(str(ligne.get("date", "")).replace("Z", "+00:00"))
    except ValueError:
        return None


def signaler_echec(arrs: Iterable[Arr], nom_fichier: str) -> str:
    """Prévient l'*arr qui a demandé ce fichier. Renvoie une phrase pour le journal et la page d'état."""
    arrs = list(arrs)
    if not arrs:
        return "Aucun *arr configuré : relancer une recherche à la main."
    problemes = []
    for arr in arrs:
        try:
            lignes = arr.telechargements(nom_fichier)
            if lignes:
                arr.marquer_echec(lignes)
                return f"{arr.nom} prévenu : téléchargement marqué en échec, il cherche une autre version."
        except ErreurArr as e:
            problemes.append(str(e))
    if problemes:
        return f"{' ; '.join(problemes)} : relancer une recherche à la main."
    return "Aucun *arr ne l'avait demandé (dépôt manuel ?) : relancer une recherche à la main."
