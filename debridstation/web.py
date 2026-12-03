"""La page web : l'état des torrents, le bouton « Lancer un passage », le flux RSS pour Download Station."""

from __future__ import annotations

from datetime import datetime
from xml.sax.saxutils import escape
from zoneinfo import ZoneInfo

from flask import Flask, Response, redirect, render_template, request, url_for

from . import __version__
from .base import ETATS, Base
from .passage import Moteur, sans_extension


def flux_rss(lignes, adresse: str) -> str:
    """Un élément par lien. Le premier élément est toujours là : Download Station accepte ainsi un flux vide."""
    elements = [
        "<item><title>Initialisation RSS</title>"
        "<description>Élément toujours présent, pour que Download Station accepte le flux même vide</description>"
        "</item>"
    ]
    for ligne in lignes:
        titre = f"{sans_extension(ligne['nom'])} ({ligne['position']}/{ligne['total']})"
        elements.append(
            f"<item><title>{escape(titre)}</title><link>{escape(ligne['url'])}</link>"
            f"<guid isPermaLink=\"false\">debridstation-{ligne['id']}-{ligne['position']}</guid></item>"
        )
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<rss version="2.0"><channel>'
        f"<title>DebridStation</title><link>{escape(adresse)}</link>"
        "<description>Liens directs AllDebrid des torrents déposés par les *arr</description>"
        + "".join(elements)
        + "</channel></rss>\n"
    )


def creer_application(base: Base, moteur: Moteur, fuseau: str = "Europe/Paris",
                      historique_jours: float = 7) -> Flask:
    app = Flask(__name__)
    zone = ZoneInfo(fuseau)

    @app.template_filter("heure")
    def heure(valeur) -> str:
        """Une date UTC (ISO ou datetime) à l'heure locale : « 13/11 10:25 »."""
        if not valeur:
            return ""
        moment = valeur if isinstance(valeur, datetime) else datetime.fromisoformat(valeur)
        return moment.astimezone(zone).strftime("%d/%m %H:%M")

    app.add_template_filter(sans_extension, "sans_extension")

    @app.get("/")
    def etat():
        return render_template(
            "etat.html",
            version=__version__,
            etats=ETATS,
            compteurs=base.compter(),
            torrents=base.recents(),
            passage=base.dernier_passage(),
            moteur=moteur,
            lance="lance" in request.args,
            avis=request.args.get("avis"),
            erreur=request.args.get("erreur"),
            historique_jours=f"{historique_jours:g}",
            adresse_rss=url_for("rss", _external=True),
        )

    @app.post("/passage")
    def lancer():
        moteur.demander()
        return redirect(url_for("etat", lance=1))

    @app.post("/torrents/<int:identifiant>/supprimer")
    def supprimer(identifiant: int):
        try:
            nom = moteur.supprimer(identifiant)
        except Exception as e:
            return redirect(url_for("etat", erreur=f"Suppression impossible : {e}"))
        return redirect(url_for("etat", avis=f"Supprimé : {sans_extension(nom)}"))

    @app.get("/rss")
    def rss():
        return Response(flux_rss(base.liens_publies(), url_for("etat", _external=True)),
                        mimetype="application/rss+xml")

    @app.get("/sante")
    def sante():
        return "ok"

    return app
