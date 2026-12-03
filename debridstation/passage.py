"""Un passage : chaque torrent avance d'une étape si c'est possible.

    Réception      un *arr dépose un .torrent ou un .magnet dans le dossier surveillé
    Envoi          le fichier part sur AllDebrid
    Suivi          AllDebrid télécharge ; une fois prêt, ses liens sont publiés dans le flux RSS
    Relance        un torrent en erreur sur AllDebrid est relancé
    Historisation  au bout de CONSERVER_JOURS, il est supprimé d'AllDebrid et retiré du flux

Le Moteur lance un passage toutes les INTERVALLE_MINUTES, ou tout de suite quand on le demande.
"""

from __future__ import annotations

import logging
import shutil
import threading
import time
import traceback
from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Callable, Iterable

from .alldebrid import EN_COURS, PRET, AllDebrid, ErreurAllDebrid
from .arr import Arr, signaler_echec
from .base import Base, horodatage

log = logging.getLogger("debridstation")

EXTENSIONS = {".torrent": "torrent", ".magnet": "magnet"}

# Refus qui ne changeront pas au prochain essai : le torrent est mis de côté
REFUS_DEFINITIFS = {"MAGNET_INVALID_FILE", "MAGNET_INVALID_URI"}


def maintenant_utc() -> datetime:
    return datetime.now(timezone.utc)


# ---------------------------------------------------------------- Résultat d'un torrent dans une étape

@dataclass(frozen=True)
class Resultat:
    type: str      # ok : il a avancé ; attente : rien à faire pour l'instant ; echec ; arret : fin de l'étape
    message: str


def ok(message: str) -> Resultat:
    return Resultat("ok", message)


def attente(motif: str) -> Resultat:
    return Resultat("attente", motif)


def echec(message: str) -> Resultat:
    return Resultat("echec", message)


def arret(message: str) -> Resultat:
    return Resultat("arret", message)


@dataclass
class Rapport:
    lignes: list[str] = field(default_factory=list)
    compteurs: Counter = field(default_factory=Counter)
    vides: list[str] = field(default_factory=list)

    @property
    def bilan(self) -> str:
        return (f"{self.compteurs['ok']} avancé(s) · {self.compteurs['echec']} en échec · "
                f"{self.compteurs['attente']} en attente")

    @property
    def texte(self) -> str:
        fin = [f"Rien à traiter : {', '.join(self.vides)}"] if self.vides else []
        return "\n".join([*self.lignes, "", *fin, self.bilan]).strip()


# ---------------------------------------------------------------- Le passage

class Passage:
    def __init__(self, base: Base, alldebrid: AllDebrid, dossier_surveille: Path, dossier_donnees: Path,
                 conserver_jours: float = 2, historique_jours: float = 7, abandon_jours: float = 1,
                 arrs: Iterable[Arr] = (), horloge: Callable[[], datetime] = maintenant_utc,
                 age_minimum_secondes: float = 10):
        self.base = base
        self.alldebrid = alldebrid
        self.arrs = list(arrs)
        self.abandon = timedelta(days=abandon_jours)  # délai depuis la première erreur avant d'abandonner
        self.abandon_texte = f"{abandon_jours:g} jour(s)"
        self.dossier_surveille = dossier_surveille
        self.dossier_torrents = dossier_donnees / "torrents"
        self.dossier_torrents.mkdir(parents=True, exist_ok=True)
        self.conserver = timedelta(days=conserver_jours)
        self.historique = timedelta(days=historique_jours)  # durée d'affichage d'un torrent terminé ou refusé
        self.horloge = horloge
        self.age_minimum = age_minimum_secondes

    def lancer(self) -> Rapport:
        rapport = Rapport()
        try:
            deposes = self._fichiers_deposes()
        except OSError as e:  # dossier surveillé absent ou montage NFS tombé : les autres étapes tournent quand même
            rapport.lignes += ["", "▸ Réception", f"  ✖ {e}"]
            rapport.compteurs["echec"] += 1
        else:
            self._etape(rapport, "Réception", deposes, lambda p: p.name, self._recevoir)
        self._etape(rapport, "Envoi sur AllDebrid", self.base.torrents("recu"), _nom, self._envoyer)
        self._etape(rapport, "Suivi sur AllDebrid", self.base.torrents("en_cours"), _nom, self._suivre)
        self._etape(rapport, "Relance des erreurs", self.base.torrents("erreur"), _nom, self._relancer)
        self._etape(rapport, "Historisation", self.base.torrents("publie"), _nom, self._historiser)
        self._purger()
        return rapport

    def _etape(self, rapport: Rapport, titre: str, elements: Iterable, nom: Callable,
               traiter: Callable[[object], Resultat]) -> None:
        """Applique `traiter` à chaque élément. Une erreur sur l'un n'arrête pas les autres."""
        elements = list(elements)
        if not elements:
            rapport.vides.append(titre)
            return

        rapport.lignes += ["", f"▸ {titre} · {len(elements)}"]
        en_attente: Counter = Counter()
        for element in elements:
            try:
                resultat = traiter(element)
            except ErreurAllDebrid as e:  # réseau coupé, API indisponible : le message suffit
                resultat = echec(f"AllDebrid : {e}")
            except Exception as e:  # une erreur inattendue ne doit pas bloquer le passage
                log.exception("%s : %s", titre, nom(element))
                resultat = echec(str(e) or type(e).__name__)

            if resultat.type == "attente":
                en_attente[resultat.message] += 1
                rapport.compteurs["attente"] += 1
                continue

            symbole = {"ok": "✔", "echec": "✖", "arret": "■"}[resultat.type]
            rapport.lignes += [f"  {symbole} {sans_extension(nom(element))}", f"      {resultat.message}"]
            rapport.compteurs["attente" if resultat.type == "arret" else resultat.type] += 1
            if resultat.type == "arret":
                break

        for motif, nombre in en_attente.items():
            rapport.lignes.append(f"  · {nombre} : {motif}")

    # ------------------------------------------------------------ Les étapes

    def _fichiers_deposes(self) -> list[Path]:
        if not self.dossier_surveille.is_dir():
            raise FileNotFoundError(f"dossier surveillé introuvable : {self.dossier_surveille}")
        return sorted(p for p in self.dossier_surveille.rglob("*")
                      if p.is_file() and p.suffix.lower() in EXTENSIONS)

    def _recevoir(self, chemin: Path) -> Resultat:
        if time.time() - chemin.stat().st_mtime < self.age_minimum:
            return attente("en cours d'écriture, repris au prochain passage")
        type_ = EXTENSIONS[chemin.suffix.lower()]
        identifiant = self.base.ajouter(chemin.name, type_, self.horloge())
        destination = self._fichier(identifiant, type_)
        try:
            # Le fichier quitte le dossier surveillé : il ne sera pas reçu deux fois
            shutil.move(chemin, destination)
        except Exception as e:
            # Par exemple un dossier surveillé dont on n'a pas les droits : la copie déjà faite est effacée
            self.base.retirer(identifiant)
            if chemin.exists():
                destination.unlink(missing_ok=True)
            if isinstance(e, PermissionError):
                raise PermissionError(f"droits insuffisants sur le dossier surveillé ({e.strerror})") from e
            raise
        return ok("reçu")

    def _envoyer(self, torrent) -> Resultat:
        fichier = self._fichier(torrent["id"], torrent["type"])
        try:
            if torrent["type"] == "magnet":
                cree = self.alldebrid.envoyer_magnet(fichier.read_text(encoding="utf-8").strip())
            else:
                cree = self.alldebrid.envoyer_torrent(fichier, torrent["nom"])
        except ErreurAllDebrid as e:
            if e.code == "MAGNET_TOO_MANY_ACTIVE":
                return arret("limite de torrents actifs atteinte sur AllDebrid : celui-ci et les suivants "
                             "attendent le prochain passage")
            if e.code in REFUS_DEFINITIFS:
                self.base.modifier(torrent["id"], self.horloge(), etat="refuse", message=str(e))
                return echec(f"refusé par AllDebrid, mis de côté : {e}")
            self.base.modifier(torrent["id"], self.horloge(), message=str(e),
                               tentatives=torrent["tentatives"] + 1)
            return echec(f"refusé, nouvel essai au prochain passage : {e}")

        self.base.modifier(torrent["id"], self.horloge(), etat="en_cours", magnet_id=str(cree["id"]),
                           nom_alldebrid=cree.get("name") or cree.get("filename"), message=None,
                           tentatives=torrent["tentatives"] + 1)
        return ok(f"envoyé sur AllDebrid (id {cree['id']})")

    def _suivre(self, torrent) -> Resultat:
        magnet = self.alldebrid.etat(torrent["magnet_id"])
        code, statut = int(magnet["statusCode"]), magnet.get("status", "")
        etat_alldebrid = {"code_alldebrid": code, "statut_alldebrid": statut}

        if code in EN_COURS:
            self.base.modifier(torrent["id"], self.horloge(), **etat_alldebrid)
            return attente(f"en cours sur AllDebrid ({statut})")

        if code == PRET:
            liens = self.alldebrid.liens(torrent["magnet_id"])
            if not liens:
                self.base.modifier(torrent["id"], self.horloge(), **etat_alldebrid)
                return attente("prêts sur AllDebrid, liens pas encore disponibles")
            self.base.publier(torrent["id"], liens, self.horloge(), **etat_alldebrid)
            return ok(f"{len(liens)} lien(s) publié(s) dans le flux RSS")

        # La date de la première erreur n'est jamais remise à zéro : un torrent qui repart puis retombe
        # en erreur à chaque relance finit quand même par être abandonné
        premiere_erreur = torrent["erreur_le"] or horodatage(self.horloge())
        self.base.modifier(torrent["id"], self.horloge(), etat="erreur", message=statut,
                           erreur_le=premiere_erreur, **etat_alldebrid)
        return echec(f"en erreur sur AllDebrid : {statut} (code {code}), relancé au prochain passage")

    def _relancer(self, torrent) -> Resultat:
        if torrent["erreur_le"] and self.horloge() - datetime.fromisoformat(torrent["erreur_le"]) >= self.abandon:
            return self._abandonner(torrent)
        try:
            self.alldebrid.relancer(torrent["magnet_id"])
        except ErreurAllDebrid as e:
            self.base.modifier(torrent["id"], self.horloge(), message=str(e))
            return attente(f"en erreur sur AllDebrid, relance refusée pour l'instant ({e.code})")
        self.base.modifier(torrent["id"], self.horloge(), etat="en_cours", message=None)
        return ok("relancé sur AllDebrid")

    def _abandonner(self, torrent) -> Resultat:
        """En erreur depuis trop longtemps : retiré d'AllDebrid, et l'*arr qui l'avait demandé est prévenu."""
        try:
            self.alldebrid.supprimer(torrent["magnet_id"])
        except ErreurAllDebrid as e:
            if e.code != "MAGNET_INVALID_ID":  # déjà absent d'AllDebrid
                raise  # AllDebrid injoignable : nouvel essai au prochain passage
        prevenu = signaler_echec(self.arrs, torrent["nom"])
        message = f"abandonné après {self.abandon_texte} en erreur ({torrent['statut_alldebrid'] or 'erreur AllDebrid'}). {prevenu}"
        self.base.modifier(torrent["id"], self.horloge(), etat="abandonne", message=message[0].upper() + message[1:])
        self._fichier(torrent["id"], torrent["type"]).unlink(missing_ok=True)
        return echec(message)

    def _historiser(self, torrent) -> Resultat:
        publie_le = datetime.fromisoformat(torrent["publie_le"])
        if self.horloge() - publie_le < self.conserver:
            return attente("dans le flux RSS, en attente de Download Station")
        try:
            self.alldebrid.supprimer(torrent["magnet_id"])
        except ErreurAllDebrid as e:
            # Déjà absent d'AllDebrid (supprimé à la main, expiré) : comme s'il venait d'être supprimé
            if e.code != "MAGNET_INVALID_ID":
                raise
        self.base.historiser(torrent["id"], self.horloge())
        self._fichier(torrent["id"], torrent["type"]).unlink(missing_ok=True)
        return ok("supprimé d'AllDebrid et retiré du flux RSS")

    def supprimer(self, identifiant: int) -> str:
        """Supprime un torrent d'AllDebrid, de la base et du flux RSS (bouton de la page d'état)."""
        torrent = self.base.torrent(identifiant)
        if torrent is None:
            raise LookupError(f"torrent {identifiant} introuvable")
        if torrent["magnet_id"] and torrent["etat"] in {"en_cours", "publie", "erreur"}:
            try:
                self.alldebrid.supprimer(torrent["magnet_id"])
            except ErreurAllDebrid as e:
                if e.code != "MAGNET_INVALID_ID":  # déjà absent d'AllDebrid
                    raise
        self.base.retirer(identifiant)
        self._fichier(identifiant, torrent["type"]).unlink(missing_ok=True)
        return torrent["nom"]

    def _purger(self) -> None:
        for torrent in self.base.purger(self.horloge() - self.historique):
            self._fichier(torrent["id"], torrent["type"]).unlink(missing_ok=True)

    def _fichier(self, identifiant: int, type_: str) -> Path:
        return self.dossier_torrents / f"{identifiant}.{type_}"


def _nom(torrent) -> str:
    return torrent["nom"]


def sans_extension(nom: str) -> str:
    for extension in EXTENSIONS:
        if nom.lower().endswith(extension):
            return nom[: -len(extension)]
    return nom


# ---------------------------------------------------------------- Le moteur

class Moteur:
    """Lance les passages l'un après l'autre, dans un fil à part de la page web."""

    def __init__(self, passage: Passage, base: Base, intervalle_minutes: float,
                 horloge: Callable[[], datetime] = maintenant_utc):
        self.passage = passage
        self.base = base
        self.intervalle = intervalle_minutes * 60
        self.horloge = horloge
        self.en_cours = False
        self.prochain: datetime | None = None
        self._reveil = threading.Event()
        self._verrou = threading.Lock()  # une suppression attend la fin du passage en cours

    def demarrer(self) -> None:
        threading.Thread(target=self._boucle, name="passages", daemon=True).start()

    def demander(self) -> None:
        """Lance un passage tout de suite (bouton de la page d'état)."""
        self._reveil.set()

    def supprimer(self, identifiant: int) -> str:
        with self._verrou:
            return self.passage.supprimer(identifiant)

    def un_passage(self) -> None:
        identifiant = self.base.debut_passage(self.horloge())
        self.en_cours = True
        try:
            with self._verrou:
                rapport = self.passage.lancer()
            bilan, journal = rapport.bilan, rapport.texte
            if rapport.compteurs["ok"] or rapport.compteurs["echec"]:
                log.info("Passage terminé\n%s", journal)
            else:
                log.info("Passage terminé : %s", bilan)
        except Exception:
            log.exception("Le passage a échoué")
            bilan, journal = "le passage a échoué", traceback.format_exc()
        finally:
            self.en_cours = False
        self.base.fin_passage(identifiant, self.horloge(), bilan, journal)

    def _boucle(self) -> None:
        while True:
            try:
                self.un_passage()
            except Exception:  # base illisible, disque plein : on réessaie au passage suivant
                log.exception("Impossible d'enregistrer le passage")
                self.en_cours = False
            self.prochain = self.horloge() + timedelta(seconds=self.intervalle)
            self._reveil.wait(self.intervalle)
            self._reveil.clear()
