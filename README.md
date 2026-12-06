# DebridStation

Radarr, Sonarr et Chaptarr trouvent un torrent ; **AllDebrid** le télécharge à leur place ; **Download Station** (Synology) récupère les fichiers en téléchargement direct sur le NAS. Aucun client BitTorrent ne tourne chez vous.

**Le guide complet**, de la machine virtuelle vide au premier téléchargement importé dans la médiathèque : **https://debridstation.dataairplane.com**

```
Radarr / Sonarr / Chaptarr
   │  client « Torrent Blackhole » : dépose un .torrent (ou un .magnet)
   ▼
DebridStation ── envoie le torrent ──►  AllDebrid (télécharge sur ses serveurs)
   │           ◄── liens directs ───
   ▼
Flux RSS  ──►  Download Station télécharge les fichiers sur le NAS
                  │
                  ▼
           dossier surveillé par les *arr  ──►  import dans la médiathèque
```

Un passage a lieu toutes les 5 minutes. À chaque passage, chaque torrent avance d'une étape si c'est possible :

| Étape | Ce qui se passe |
|---|---|
| Réception | un `.torrent` ou un `.magnet` apparaît dans le dossier surveillé ; il est enregistré et retiré du dossier |
| Envoi | il part sur AllDebrid. Au-delà de 30 torrents actifs, AllDebrid refuse : les suivants attendent |
| Suivi | AllDebrid télécharge ; une fois prêt, les liens directs sont publiés dans le flux RSS |
| Relance | un torrent en erreur sur AllDebrid (aucune source, par exemple) est relancé |
| Abandon | en erreur depuis 1 jour : il est supprimé d'AllDebrid et l'*arr qui l'a demandé est prévenu ; il cherche une autre version |
| Historisation | 2 jours après sa publication, il est supprimé d'AllDebrid et retiré du flux |

## Installation

Prérequis : Docker avec `docker compose`, un compte AllDebrid, et un dossier partagé entre les *arr et DebridStation. Le pas-à-pas complet, NAS, VM et réglages des *arr compris, est sur [le site](https://debridstation.dataairplane.com/installation.html) ; en voici l'essentiel.

Deux fichiers suffisent : l'image Docker est publiée sur `ghcr.io/dataairplane/debridstation`.

```bash
sudo mkdir -p /opt/debridstation && sudo chown $USER: /opt/debridstation && cd /opt/debridstation
curl -fsSLO https://raw.githubusercontent.com/DataAIrplane/debridstation/main/docker-compose.yml
curl -fsSL https://raw.githubusercontent.com/DataAIrplane/debridstation/main/.env.example -o .env
nano .env                      # clé AllDebrid, dossier des .torrent, PUID et PGID
mkdir donnees                  # avant le premier lancement, pour qu'il appartienne au bon utilisateur
docker compose up -d
```

La page d'état est sur `http://<machine>:1455`. Pour mettre à jour : `docker compose pull && docker compose up -d`.

Pour construire l'image vous-même, depuis une copie du dépôt : `docker build -t ghcr.io/dataairplane/debridstation:latest .`, puis `docker compose up -d`.

### Dans Radarr, Sonarr et Chaptarr

Settings > Download Clients > + > **Torrent Blackhole** :

- **Torrent Folder** : le dossier `DOSSIER_TORRENTS` du fichier `.env`, vu par l'*arr
- **Watch Folder** : le dossier où Download Station enregistre les fichiers
- **Save Magnet Files** : à cocher, avec l'extension `.magnet`. DebridStation les envoie aussi à AllDebrid

Pour qu'un *arr soit prévenu quand un torrent est abandonné, ajoutez son adresse et sa clé API dans le `.env` (`RADARR_URL`, `RADARR_API_KEY`, etc.). DebridStation retrouve la ligne « Grabbed » de son historique et la marque en échec, comme le bouton « Mark as Failed » : l'*arr met la release sur liste noire et en cherche une autre, si l'option **Redownload Failed** est activée (Settings > Download Clients, activée par défaut). Au démarrage, le journal du conteneur dit si chaque *arr a été joint.

### Dans Download Station

Onglet RSS > Ajouter : `http://<machine>:1455/rss`, destination le Watch Folder des *arr.

## La page d'état

Sur `http://<machine>:1455` : les torrents par étape, le détail du dernier passage, l'adresse du flux RSS, un bouton **Lancer un passage** pour ne pas attendre les 5 minutes, et un bouton **Supprimer** par torrent (il le retire d'AllDebrid, de la base et du flux RSS).

## La base de données

Un seul fichier SQLite : `donnees/debridstation.db`. Le service `base-web` (sqlite-web) l'ouvre dans le navigateur sur `http://<machine>:1456`, pour lire ou modifier les tables comme dans phpMyAdmin. En ligne de commande : `sqlite3 donnees/debridstation.db`.

Pour repartir de zéro : `docker compose down && rm -rf donnees/* && docker compose up -d`.

Un torrent effacé directement dans la base reste sur AllDebrid : préférer le bouton **Supprimer** de la page d'état.

## Réglages

Dans le fichier `.env` :

| Variable | Par défaut | Rôle |
|---|---|---|
| `ALLDEBRID_API_KEY` | (obligatoire) | clé API AllDebrid |
| `DOSSIER_TORRENTS` | (obligatoire) | dossier où les *arr déposent leurs fichiers |
| `PUID`, `PGID` | `1000` | utilisateur et groupe qui écrivent dans ces dossiers |
| `PORT` | `1455` | port de la page d'état et du flux RSS |
| `INTERVALLE_MINUTES` | `5` | temps entre deux passages |
| `CONSERVER_JOURS` | `2` | durée de présence d'un torrent dans le flux RSS, et sur AllDebrid |
| `ABANDON_JOURS` | `1` | durée en erreur sur AllDebrid avant d'abandonner un torrent, comptée depuis sa première erreur |
| `RADARR_URL`, `RADARR_API_KEY` | (aucun) | Radarr à prévenir des torrents abandonnés ; de même `SONARR_…` et `CHAPTARR_…` |
| `HISTORIQUE_JOURS` | `7` | durée d'affichage d'un torrent terminé, refusé ou abandonné sur la page d'état, avant son effacement de la base |
| `TZ` | `Europe/Paris` | fuseau des heures affichées |

## Sécurité

La page d'état et le flux RSS n'ont pas de mot de passe : ils sont faits pour un réseau local. Ne pas les ouvrir sur Internet. La clé AllDebrid ne quitte jamais le fichier `.env`.

## Tests

Les tests simulent AllDebrid : ils ne touchent pas à votre compte.

```bash
docker build --target tests .
```

La construction s'arrête si un test échoue.

## Limites

- AllDebrid accepte 30 torrents actifs au plus : au-delà, les suivants attendent leur tour.
- Les *arr ne voient pas la progression d'un téléchargement : seulement son arrivée dans le Watch Folder, ou son échec quand DebridStation l'abandonne.
- Un torrent déposé à la main n'a pas d'*arr à prévenir : s'il est abandonné, seule la page d'état le signale.
- Tous les fichiers du torrent sont publiés, y compris `.nfo` et extraits : les *arr les ignorent à l'import.

## Licence

© 2026 DataAIrplane. DebridStation est publié sous la [licence PolyForm Strict 1.0.0](LICENSE) : vous pouvez l'installer et l'utiliser gratuitement, pour un usage personnel et non commercial. Le code est consultable, mais le copier, le modifier ou le redistribuer demande l'accord de l'auteur.
