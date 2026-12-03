"""Le client de l'API AllDebrid (https://docs.alldebrid.com).

La clé part dans l'en-tête Authorization et les paramètres dans le corps de la requête :
depuis janvier 2025, l'API ignore les paramètres placés dans l'adresse (?id=...).
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import requests

API = "https://api.alldebrid.com"

# statusCode d'un torrent sur AllDebrid
EN_COURS = {0, 1, 2, 3}  # file d'attente, téléchargement, compression, envoi
PRET = 4
# 5 à 15 : erreurs (aucune source, fichier trop gros, plus de 72 h de téléchargement...)


class ErreurAllDebrid(Exception):
    """Une erreur renvoyée par AllDebrid ; `code` vaut par exemple MAGNET_TOO_MANY_ACTIVE."""

    def __init__(self, code: str, message: str = ""):
        super().__init__(f"{code} ({message})" if message else code)
        self.code = code
        self.message = message


@dataclass(frozen=True)
class Lien:
    nom: str  # chemin du fichier dans le torrent, par exemple « Saison 1/Episode 01.mkv »
    url: str


class AllDebrid:
    def __init__(self, cle: str, session: requests.Session | None = None, delai: float = 60):
        self.session = session or requests.Session()
        self.session.headers["Authorization"] = f"Bearer {cle}"
        self.delai = delai

    def _appel(self, chemin: str, champs: list[tuple[str, object]] = (), fichier: tuple | None = None) -> dict:
        """Envoie une requête POST (formulaire multipart) et renvoie la partie `data` de la réponse."""
        parties = [(nom, (None, str(valeur))) for nom, valeur in champs]
        if fichier:
            parties.append(fichier)
        try:
            reponse = self.session.post(f"{API}/{chemin}", files=parties, timeout=self.delai)
        except requests.RequestException as e:
            raise ErreurAllDebrid("RESEAU", str(e)) from e
        try:
            contenu = reponse.json()
        except ValueError:
            raise ErreurAllDebrid("REPONSE_ILLISIBLE", f"HTTP {reponse.status_code}") from None
        if contenu.get("status") != "success":
            erreur = contenu.get("error") or {}
            raise ErreurAllDebrid(erreur.get("code", "INCONNUE"), erreur.get("message", ""))
        return contenu.get("data") or {}

    @staticmethod
    def _sans_erreur(element: dict) -> dict:
        """Une réponse « success » peut cacher une erreur propre à un fichier ou à un torrent."""
        if "error" in element:
            erreur = element["error"] or {}
            raise ErreurAllDebrid(erreur.get("code", "INCONNUE"), erreur.get("message", ""))
        return element

    def envoyer_torrent(self, chemin: Path, nom: str) -> dict:
        """Envoie un fichier .torrent. Renvoie le torrent créé : id, name, hash."""
        with open(chemin, "rb") as f:
            data = self._appel("v4/magnet/upload/file", fichier=("files[0]", (nom, f, "application/x-bittorrent")))
        fichiers = data.get("files") or []
        if not fichiers:
            raise ErreurAllDebrid("REPONSE_VIDE")
        return self._sans_erreur(fichiers[0])

    def envoyer_magnet(self, magnet: str) -> dict:
        """Envoie un lien magnet. Renvoie le torrent créé : id, name, hash."""
        magnets = self._appel("v4/magnet/upload", champs=[("magnets[]", magnet)]).get("magnets") or []
        if not magnets:
            raise ErreurAllDebrid("REPONSE_VIDE")
        return self._sans_erreur(magnets[0])

    def etat(self, identifiant: str) -> dict:
        """L'état d'un torrent : statusCode, status, filename..."""
        magnets = self._appel("v4.1/magnet/status", champs=[("id", identifiant)]).get("magnets")
        # Pour un seul torrent, l'API renvoie selon les cas un objet ou une liste d'un élément
        if isinstance(magnets, dict) and "statusCode" in magnets:
            return magnets
        for magnet in magnets if isinstance(magnets, list) else []:
            if isinstance(magnet, dict) and str(magnet.get("id")) == str(identifiant) and "statusCode" in magnet:
                return magnet
        raise ErreurAllDebrid("TORRENT_ABSENT", f"le torrent {identifiant} n'est pas dans la réponse")

    def liens(self, identifiant: str) -> list[Lien]:
        """Les liens de téléchargement d'un torrent terminé (liste vide s'ils ne sont pas encore prêts)."""
        for magnet in self._appel("v4/magnet/files", champs=[("id[]", identifiant)]).get("magnets") or []:
            if str(magnet.get("id")) == str(identifiant):
                return extraire_liens(self._sans_erreur(magnet).get("files") or [])
        raise ErreurAllDebrid("TORRENT_ABSENT", f"le torrent {identifiant} n'est pas dans la réponse")

    def supprimer(self, identifiant: str) -> None:
        self._appel("v4/magnet/delete", champs=[("id", identifiant)])

    def relancer(self, identifiant: str) -> None:
        self._appel("v4/magnet/restart", champs=[("id", identifiant)])


def extraire_liens(arborescence: list[dict], dossier: str = "") -> list[Lien]:
    """Parcourt l'arborescence renvoyée par AllDebrid, à n'importe quelle profondeur.

    Un fichier a `n` (nom), `s` (taille) et `l` (lien) ; un dossier a `n` et `e` (son contenu).
    """
    liens = []
    for element in arborescence:
        nom = f"{dossier}/{element.get('n', '')}" if dossier else element.get("n", "")
        if "e" in element:
            liens += extraire_liens(element["e"], nom)
        if "l" in element:
            liens.append(Lien(nom, element["l"]))
    return liens
