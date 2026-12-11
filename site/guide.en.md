---
titre: "DebridStation: the *arr apps, AllDebrid and Plex, without a BitTorrent client"
description: "The full tutorial, from the Ubuntu VM to the first imported download: the *arr apps search, AllDebrid downloads, the Synology NAS brings it home."
---

# DebridStation: the \*arr apps, AllDebrid and Plex, without a BitTorrent client

The English version of `guide.md`. Each `##` section becomes a page of the site under /en (see PAGES in construire-site.mjs). Any text added or changed in one guide is changed in the other.

## Is it legal?

Let's be clear: **this setup must not be used for piracy.**

The technologies used here are legal. BitTorrent is just a file-sharing protocol, used every day to distribute operating systems, games and updates. Direct download is the most ordinary way to get a file from the Internet. AllDebrid is a legal commercial service, and the \*arr apps are free software. What can be illegal is **what you download**.

In France, as in most countries, downloading a protected work (film, series, book, music) without the permission of its rights holders is copyright infringement, whether through BitTorrent, direct download or a debrid service. Going through AllDebrid changes **the path** the files take, not their legal status: an IP address that does not show up in the swarm does not make an unlawful download lawful.

What you can download perfectly legally, for example:

- **Linux distributions** and free software, often distributed by torrent: Ubuntu, Debian, Fedora…
- **royalty-free films**: the Blender Institute films (*Big Buck Bunny*, *Sintel*, *Tears of Steel*), public domain works shared by the Internet Archive;
- **public domain audiobooks**, such as those from LibriVox, and Project Gutenberg ebooks;
- works under a **Creative Commons licence**, and content you hold the rights to.

I am not a lawyer: if you have any doubt about a work, look into it before downloading it. Your choice of indexers, and what you do with them, is your responsibility alone.

## The \*arr family in two minutes

The "\*arr" apps are a family of free software that automates a media library. They share the same interface and the same logic: you tell them what you want, they take care of the rest.

| Tool | Role | In this guide |
|---|---|---|
| **Prowlarr** | manages the **indexers**, the sites where torrents are searched for, in a single place, and passes them on to the others | yes |
| **Radarr** | **movies**: it monitors the ones you asked for, searches for and picks a release, then renames and files it | yes |
| **Sonarr** | **series and anime**: the same, episode by episode or season by season, including upcoming episodes | yes |
| **Chaptarr** | **audiobooks and ebooks**, author by author. It carries on from Readarr, abandoned in 2025 | yes |
| Lidarr | music | no, but it installs and is set up the same way |
| Bazarr | subtitles, alongside Radarr and Sonarr | no |
| Overseerr, Jellyseerr | a nice page to request movies or series, to share with the family | no |

Radarr, Sonarr and Chaptarr do **exactly the same job**, each for one type of media. Everything this guide says about one applies to the other two. When I say "the \*arr", I mean any of the three.

What the \*arr apps don't do is download. For that, they go through a **download client**. Here, that will be DebridStation, with AllDebrid and Download Station.

## Why go through AllDebrid

With a regular BitTorrent client, your machine joins the **swarm**: all the computers that hold pieces of the file. It downloads pieces from the others and, in return, uploads the ones it already has. That is the very principle of BitTorrent: everyone shares what they receive.

With DebridStation, **your connection never joins the swarm**. AllDebrid plays the role of the participant: its servers exchange with the other peers, assemble the file, then serve it to you as an ordinary download. At home, there is only a direct HTTPS download, like any file on a website.

| | BitTorrent client at home | DebridStation and AllDebrid |
|---|---|---|
| Who exchanges with the swarm | your machine | AllDebrid's servers |
| What goes through your connection | BitTorrent traffic, both ways | a direct download |
| Uploading from home | yes, often as much as the download | no |
| Software to keep running | the BitTorrent client | nothing more than the NAS |
| Port to open on the router | often, for good performance | none |
| Speed | the swarm's | often almost instant: AllDebrid already has most well-known torrents in its cache |

**The trade-off**: you depend on AllDebrid, a paid service, and you give nothing back to the swarm. Those who care about the spirit of sharing can keep a BitTorrent client running alongside.

## How it works

### The architecture

![Architecture: the Synology NAS hosts Download Station and an Ubuntu VM with the \*arr apps and DebridStation](images/en/architecture.svg)

Everything fits in a Synology NAS:

- **Download Station** and, if you use it, **Plex**, run directly on the NAS;
- an **Ubuntu VM**, created with Virtual Machine Manager, runs Prowlarr, Radarr and Sonarr, as well as Chaptarr and DebridStation in Docker;
- the files live in two **shared folders** on the NAS, which the VM mounts over NFS: `Multimedia` for the library, `DebridStation` for the exchanges between the \*arr apps and Download Station.

The VM does not need the NAS: any Linux machine on your network will do. Download Station, however, only exists on Synology. If you don't have one, see [the alternatives](#limits-and-alternatives).

### The path of a download

![The path of a download in seven steps, from search to library](images/en/parcours.svg)

The key point is step 2: the \*arr does not talk to DebridStation. It uses a long-standing download client, **Torrent Blackhole**, which simply drops the `.torrent` file into a folder, then watches another folder where the result will eventually arrive. DebridStation does all the work in between. Radarr, Sonarr and Chaptarr each have this client, and all three are set up the same way.

### The states of a torrent

Each torrent is tracked in a small database and shown on a status page. DebridStation's status page and messages are in French; the diagram gives their meaning:

![The states of a torrent: received, on AllDebrid, in the RSS feed, done, with the error, rejected and abandoned cases](images/en/etats.svg)

Two rules are worth remembering:

- **links stay in the RSS feed for 2 days**, long enough for Download Station to download them. After that, the torrent is deleted from AllDebrid;
- **a torrent that stays in error for more than a day is abandoned**, for example because nobody shares it any more. DebridStation then tells the \*arr that asked for it, which blocklists it and searches for another release on its own.

## What you need

**Hardware**

- a Synology NAS running DSM 7, compatible with Virtual Machine Manager, with at least 4 GB of free memory for the VM;
- or, failing that, any Linux machine (mini PC, Raspberry Pi 4 or 5…) alongside the NAS for Download Station.

**Accounts**

- an **AllDebrid** subscription, and its API key (alldebrid.com > My account > API keys).

**Know-how**

- being able to open an SSH session (with PuTTY, MobaXterm, or the Windows terminal) and copy-paste commands.

**Values to adapt**

Throughout the guide, I use these example addresses. Replace them with yours:

| What | Example | At your place |
|---|---|---|
| Local network | `192.168.1.0/24` | often `192.168.0.0/24` or `192.168.1.0/24` |
| NAS | `192.168.1.10` | your NAS's address |
| VM | `192.168.1.20` | the address you will reserve for the VM |
| VM user | `admin` | the one you will create during installation |

## 1. Prepare the NAS

### 1.1 The shared folders

In DSM: **Control Panel > Shared Folder > Create**. Create two shared folders:

| Shared folder | Subfolders to create (with File Station) | Role |
|---|---|---|
| `Multimedia` | `Films`, `Series`, `Animes`, `Audiobook`, `Ebook` | the library, filed by the \*arr apps |
| `DebridStation` | `Torrents`, `Downloaded` | the `.torrent` files dropped by the \*arr apps, and the files brought home by Download Station |

If you already have a library, keep your folders: you will just need to adapt the paths later on. The guide keeps the folder names above (`Films` for movies) so the commands match.

### 1.2 Enable NFS

**Control Panel > File Services > NFS**: tick **Enable NFS service**, then **Apply**.

### 1.3 Allow the VM

For **each** of the two shared folders: **Control Panel > Shared Folder >** select the folder **> Edit > NFS Permissions > Create**:

| Setting | Value |
|---|---|
| Hostname or IP | `192.168.1.20` (the address of the future VM) |
| Privilege | Read/Write |
| Squash | **Map all users to admin** |
| Security | sys |

> **Why "Map all users to admin"?** On the VM, Radarr, Sonarr, Chaptarr and DebridStation each run under a different user. With this setting, the NAS treats them all as a single user: no more permission problems between them.

### 1.4 Install Download Station

**Package Center > Download Station > Install**. We will connect it in step 10.

## 2. Create the Ubuntu VM

### 2.1 The virtual machine

1. Download the **Ubuntu Server 26.04 LTS** image from ubuntu.com, and copy it to the NAS.
2. **Virtual Machine Manager > Virtual Machine > Create > Linux**:
   - 2 CPUs, 4 GB of memory;
   - a 32 GB disk;
   - the default network (*Default VM Network*);
   - the Ubuntu ISO image at boot.
3. Start the VM and open its console.

### 2.2 Installing Ubuntu

Follow the installer with the default choices, except:

- **Profile**: choose your user name (in this guide, `admin`) and a strong password;
- **SSH**: tick **Install OpenSSH server**.

At the end, reboot the VM and log in at the console.

### 2.3 A fixed address

Note the VM's address:

```bash
ip -br -4 addr
```

**Expected result**: a line like `enp3s0  UP  192.168.1.20/24`.

In your router's interface, DHCP section, **reserve this address** for the VM: it will keep it after every reboot. If this address is not `192.168.1.20`, the one you allowed in step 1.3, go back to the NFS permissions of both shared folders and replace it. Otherwise, the NAS will refuse the mounts in step 3.

From here on, connect over SSH from your PC: `ssh admin@192.168.1.20`.

### 2.4 Updates and time zone

Replace `Europe/London` with your own time zone (`timedatectl list-timezones` lists them):

```bash
sudo apt update && sudo apt full-upgrade -y && sudo timedatectl set-timezone Europe/London
```

### 2.5 The firewall

We only allow the local network, and we allow SSH **before** enabling the firewall: otherwise the current session is cut off.

```bash
sudo ufw allow from 192.168.1.0/24 to any port 22 proto tcp && sudo ufw --force enable && sudo ufw status
```

**Expected result**:

```
Status: active

To                         Action      From
--                         ------      ----
22/tcp                     ALLOW       192.168.1.0/24
```

## 3. Mount the NAS folders

Each shared folder is mounted once, under `/mnt/nas`:

```bash
sudo apt install -y nfs-common && sudo mkdir -p /mnt/nas/Multimedia /mnt/nas/DebridStation
```

Open the mounts file:

```bash
sudo nano /etc/fstab
```

Add these two lines at the end, with your NAS's address:

```
192.168.1.10:/volume1/Multimedia     /mnt/nas/Multimedia     nfs  rw,hard,nolock,_netdev,nofail  0  0
192.168.1.10:/volume1/DebridStation   /mnt/nas/DebridStation   nfs  rw,hard,nolock,_netdev,nofail  0  0
```

Save (Ctrl+O, Enter) and exit (Ctrl+X).

What the mount options do:

| Option | What it does |
|---|---|
| `rw` | read and write |
| `hard` | if the share stops answering for a moment, the VM waits for it to come back instead of returning an error |
| `nolock` | no file locking over the network, not needed here |
| `_netdev` | wait for the VM's network to be ready before mounting the folder |
| `nofail` | if the share is not available yet when the VM boots (the NAS has just restarted and its NFS service is not ready), the VM boots anyway instead of hanging. You then just run `sudo mount -a` |

Mount them and check:

```bash
sudo systemctl daemon-reload && sudo mount -a && ls /mnt/nas/Multimedia /mnt/nas/DebridStation
```

**Expected result**:

```
/mnt/nas/Multimedia:
Animes  Audiobook  Ebook  Films  Series

/mnt/nas/DebridStation:
Downloaded  Torrents
```

Finally, check that you can write to the torrents folder:

```bash
touch /mnt/nas/DebridStation/Torrents/test && rm /mnt/nas/DebridStation/Torrents/test && echo "Write OK"
```

**Expected result**: `Write OK`. If you see `Permission denied`, the NAS refuses writes from the VM. Go back to the NFS permissions of both shared folders (step 1.3) and check that **Squash** is set to **Map all users to admin**.

> Your volume is not necessarily `volume1`. The exact path is shown in **Control Panel > Shared Folder >** your folder **> Edit > NFS Permissions**, at the bottom of the window.

## 4. Install Prowlarr, Radarr and Sonarr

All three install the same way: download the official release, create a dedicated user, and declare a service that starts with the machine. The following function does it all; paste it as is into the terminal, it does nothing until it is called.

```bash
installer_arr() {
  local app="$1" App="$2" url="$3"
  sudo groupadd -f media
  sudo useradd --system --no-create-home --shell /usr/sbin/nologin --gid media "$app"
  sudo mkdir -p "/var/lib/$app" && sudo chown "$app:media" "/var/lib/$app"
  cd /tmp && wget -q --content-disposition "$url"
  tar -xzf ${App}*.linux*.tar.gz && sudo mv "$App" /opt/ && rm ${App}*.linux*.tar.gz
  sudo chown -R "$app:media" "/opt/$App"
  sudo tee "/etc/systemd/system/$app.service" > /dev/null <<EOF
[Unit]
Description=$App
After=network-online.target remote-fs.target

[Service]
User=$app
Group=media
UMask=0002
ExecStart=/opt/$App/$App -nobrowser -data=/var/lib/$app/
Restart=on-failure
TimeoutStopSec=20
KillMode=process

[Install]
WantedBy=multi-user.target
EOF
  sudo systemctl daemon-reload && sudo systemctl enable --now "$app"
  cd ~
}
```

Then install all three:

```bash
sudo apt install -y curl wget sqlite3
installer_arr prowlarr Prowlarr 'https://prowlarr.servarr.com/v1/update/master/updatefile?os=linux&runtime=netcore&arch=x64'
installer_arr radarr   Radarr   'https://radarr.servarr.com/v1/update/master/updatefile?os=linux&runtime=netcore&arch=x64'
installer_arr sonarr   Sonarr   'https://services.sonarr.tv/v1/download/main/latest?version=4&os=linux&arch=x64'
```

On an ARM processor (Raspberry Pi), replace `x64` with `arm64` in all three addresses.

Check that they are running:

```bash
systemctl is-active prowlarr radarr sonarr
```

**Expected result**: three `active` lines.

Open their ports to the local network:

```bash
sudo ufw allow from 192.168.1.0/24 to any port 9696,7878,8989 proto tcp
```

| Application | Address |
|---|---|
| Prowlarr | `http://192.168.1.20:9696` |
| Radarr | `http://192.168.1.20:7878` |
| Sonarr | `http://192.168.1.20:8989` |

On the first visit, Radarr, Sonarr and Prowlarr ask you to create a login: choose **Forms (Login Page)**, a user name and a password. If one of them doesn't ask, do it in **Settings > General > Security > Authentication**. We set them up in steps 8 and 9.

## 5. Install Docker

Chaptarr and DebridStation run in Docker. Install it from the official repository:

```bash
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update && sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

To use Docker without `sudo`, add yourself to the `docker` group, then **log out and back in**:

```bash
sudo usermod -aG docker $USER
```

After logging back in, check:

```bash
docker run --rm hello-world
```

**Expected result**: a message starting with `Hello from Docker!`.

> **Good to know.** A port published by Docker bypasses the firewall: it can be reached from the network even without a `ufw` rule. Here it doesn't matter, everything stays on your local network. But never open these ports to the Internet from your router.

**Your IDs.** Chaptarr and DebridStation must create their files as your user, not as `root`. Note your user and group IDs:

```bash
id
```

**Expected result**: a line like `uid=1000(admin) gid=1000(admin) …`. Remember both numbers: they will replace `1000` in the `PUID` and `PGID` settings of the next two steps.

## 6. Install Chaptarr

Chaptarr is only distributed as a Docker image. If you don't manage books, skip this step and ignore everything about it later on.

```bash
sudo mkdir -p /opt/chaptarr/config && sudo chown -R $USER: /opt/chaptarr && nano /opt/chaptarr/docker-compose.yml
```

Paste (with your own time zone in `TZ`):

```yaml
services:
  chaptarr:
    image: chaptarr/chaptarr:latest
    container_name: chaptarr
    environment:
      - PUID=1000
      - PGID=1000
      - UMASK=002
      - TZ=Europe/London
    volumes:
      - /opt/chaptarr/config:/config
      - /mnt/nas/Multimedia/Audiobook:/mnt/nas/Multimedia/Audiobook
      - /mnt/nas/Multimedia/Ebook:/mnt/nas/Multimedia/Ebook
      - /mnt/nas/DebridStation:/mnt/nas/DebridStation
    ports:
      - "8789:8789"
    restart: unless-stopped
```

Replace `1000` in `PUID` and `PGID` with the two numbers given by `id` (step 5).

The folders have **the same path in the container as on the VM**. Chaptarr therefore sees exactly the same paths as Radarr and Sonarr, and is set up exactly like them.

```bash
cd /opt/chaptarr && docker compose up -d && docker compose ps
```

**Expected result**: a `chaptarr` line with the state `Up`. Chaptarr is at `http://192.168.1.20:8789`; create its login as for the others.

## 7. Install DebridStation

DebridStation's code and Docker image are published on GitHub: **https://github.com/DataAIrplane/debridstation**. The installation only fetches two files from it: the `docker-compose.yml` and the settings template.

### 7.1 Get the files

```bash
sudo mkdir -p /opt/debridstation && sudo chown $USER: /opt/debridstation && cd /opt/debridstation
curl -fsSLO https://raw.githubusercontent.com/DataAIrplane/debridstation/main/docker-compose.yml
curl -fsSL https://raw.githubusercontent.com/DataAIrplane/debridstation/main/.env.example -o .env
mkdir donnees
```

`donnees` ("data") will hold the database. It is created **before** the first start so that it belongs to you: created by Docker, it would belong to `root`, and DebridStation could not write to it.

### 7.2 The \*arr API keys

DebridStation needs each \*arr's API key to tell it when it abandons a torrent. In **Radarr, Sonarr and Chaptarr**: **Settings > General > Security > API Key**, copy the key.

### 7.3 The settings file

```bash
nano /opt/debridstation/.env
```

Fill in:

```
ALLDEBRID_API_KEY=your_alldebrid_key
DOSSIER_TORRENTS=/mnt/nas/DebridStation/Torrents
PUID=1000
PGID=1000
PORT=1455

RADARR_URL=http://192.168.1.20:7878
RADARR_API_KEY=radarr_key
SONARR_URL=http://192.168.1.20:8989
SONARR_API_KEY=sonarr_key
CHAPTARR_URL=http://192.168.1.20:8789
CHAPTARR_API_KEY=chaptarr_key
```

Replace `1000` in `PUID` and `PGID` with the two numbers given by `id` (step 5). Use the VM's address, not `localhost`: for a container, `localhost` means the container itself. Without Chaptarr, leave its two lines empty. Set `TZ` to your time zone if it isn't `Europe/Paris`.

The other settings have defaults that work fine; they are described in the file and [further down](#settings).

### 7.4 Let the container reach Radarr and Sonarr

Radarr and Sonarr run directly on the VM, and the firewall only accepts the local network. But a Docker container comes with a `172.x` address. So their ports must be opened to it:

```bash
sudo ufw allow from 172.16.0.0/12 to any port 7878,8989 proto tcp
```

Chaptarr runs in Docker: no rule to add.

### 7.5 Start

```bash
cd /opt/debridstation && docker compose up -d && docker compose logs debridstation
```

**Expected result** (DebridStation writes its log in French: "joint" means reached, "passage" is a pass):

```
debridstation  | 16/11/2026 21:04:12 INFO    Radarr joint (version 6.3.0) : il sera prévenu des torrents abandonnés
debridstation  | 16/11/2026 21:04:12 INFO    Sonarr joint (version 4.0.19) : il sera prévenu des torrents abandonnés
debridstation  | 16/11/2026 21:04:12 INFO    Chaptarr joint (version 0.9.965.0) : il sera prévenu des torrents abandonnés
debridstation  | 16/11/2026 21:04:12 INFO    DebridStation 1.0.0 : surveille /torrents, un passage toutes les 5 min, page d'état sur le port 8080
debridstation  | 16/11/2026 21:04:13 INFO    Passage terminé : 0 avancé(s) · 0 en échec · 0 en attente
```

Port 8080 on the last line is **the container's**: from your browser, the page is on port 1455.

Open **`http://192.168.1.20:1455`**: the status page appears, empty for now. After a few downloads, it looks like this:

![The DebridStation status page after a few downloads](images/en/page-etat.svg)

The compose file also starts **sqlite-web**, at `http://192.168.1.20:1456`: the database in your browser, in the manner of phpMyAdmin.

## 8. Set up Prowlarr and the indexers

Prowlarr is the address book of the other three. You declare the indexers once, and it copies them into Radarr, Sonarr and Chaptarr, with the right categories for each (movies, series, books…).

### 8.1 Add indexers

**Indexers > Add Indexer**. Prowlarr knows several hundred of them. Use the filters at the top of the list: **Protocol** set to *torrent*, **Language** to find those in your language, **Privacy** to tell apart:

| Type | What you need to provide | Note |
|---|---|---|
| **Public** | nothing | open to everyone, more or less well stocked |
| **Semi-private** | a free account | user name and password, sometimes a session cookie |
| **Private** | an invitation-only account | usually an API key or a *passkey*, to copy from your profile on the site |

For each indexer: fill in the fields asked for, click **Test** (green tick expected), then **Save**.

Two useful settings on an indexer's page:

- **Priority**: from 1 (highest priority) to 50. At equal quality, the \*arr prefers the indexer with the highest priority;
- **Tags**: to reserve an indexer for certain applications, by putting the same tag on the application (see 8.3).

> Some sites are protected by Cloudflare and refuse automated requests. Prowlarr says so when you add them. You then need a go-between called FlareSolverr (**Settings > Indexers > Indexer Proxies**). I don't cover it here: the indexers that need it change often.

### 8.2 Check that an indexer answers

**Search** menu: type the name of a Linux distribution, for example `debian`, and run the search.

**Expected result**: a list of results, with the indexer, size and number of *seeders* for each.

### 8.3 Connect Prowlarr to the three \*arr apps

**Settings > Apps > +**, once for each \*arr, with its API key (copied in step 7.2):

| Application | Type to choose | Prowlarr Server | Application address |
|---|---|---|---|
| Radarr | Radarr | `http://localhost:9696` | `http://localhost:7878` |
| Sonarr | Sonarr | `http://localhost:9696` | `http://localhost:8989` |
| Chaptarr | Readarr | `http://localhost:9696` | `http://localhost:8789` |

Leave **Sync Level** on **Full Sync**: Prowlarr adds, changes and removes the indexers in each application itself. Click **Test**, then **Save**.

**Expected result**: a few seconds later, your indexers appear in **Settings > Indexers** in Radarr, Sonarr and Chaptarr, marked *(Prowlarr)*. Don't edit them there: always do it in Prowlarr.

### 8.4 Sync profiles

**Settings > Apps > Sync Profiles** sets what the \*arr apps are allowed to do with the indexers. The *Standard* profile is fine:

| Option | Role |
|---|---|
| Enable RSS | the \*arr watches the indexers for new releases, about every 15 minutes, and grabs what you are waiting for on its own |
| Enable Automatic Search | it searches as soon as you add a movie, a series or a book |
| Enable Interactive Search | you can search by hand and pick a release |
| Minimum Seeders | below this, the release is ignored. Set at least **1**: a torrent with no source ends up in error at AllDebrid |

## 9. Set up Radarr, Sonarr and Chaptarr

Setup is quick: about ten minutes per \*arr, and most settings are identical. Only the quality profiles, adding media and a few movie- or series-specific options differ. I give each setting once, with a table when the values differ, and say at the top of each part which \*arr apps it applies to.

> **Chaptarr: audiobooks and ebooks.** Chaptarr handles both formats in the same application. Each has its root folder (`Audiobook` and `Ebook`, step 9.1) and its ready-made profile: *Audiobook* for audiobooks (M4B, MP3, FLAC) and *E-Book* for ebooks (AZW3, EPUB, MOBI, PDF). When adding an author, you choose audiobook, ebook, or both.

### 9.1 Root folders

*Applies to: Radarr, Sonarr and Chaptarr.*

This is where the \*arr files the library. **Settings > Media Management > Root Folders > Add Root Folder**:

| Application | Root folder(s) |
|---|---|
| Radarr | `/mnt/nas/Multimedia/Films/` |
| Sonarr | `/mnt/nas/Multimedia/Series/` and `/mnt/nas/Multimedia/Animes/` |
| Chaptarr | `/mnt/nas/Multimedia/Audiobook/` and `/mnt/nas/Multimedia/Ebook/` |

### 9.2 Renaming

*Applies to: Radarr, Sonarr and Chaptarr.*

On the same page, tick **Rename Movies** (Radarr), **Rename Episodes** (Sonarr) or **Rename Books** (Chaptarr). The default names are clean, and Plex recognises those of movies and series with no extra setting.

### 9.3 The download client: Torrent Blackhole

*Applies to: Radarr, Sonarr and Chaptarr.*

This is the connection to DebridStation. **Settings > Download Clients > + > Torrent Blackhole**, with **the same values in all three \*arr apps**:

| Field | Value |
|---|---|
| Name | `DebridStation` |
| Torrent Folder | `/mnt/nas/DebridStation/Torrents/` |
| Watch Folder | `/mnt/nas/DebridStation/Downloaded/` |
| Save Magnet Files | ticked |
| Save Magnet Files Extension | `.magnet` |

Click **Test** (green tick expected), then **Save**.

- **Torrent Folder**: where the \*arr drops the `.torrent` it picked, and where DebridStation fetches it.
- **Watch Folder**: where Download Station drops the files, and where the \*arr waits for them to import them.
- **Save Magnet Files**: some indexers only provide a magnet link, with no `.torrent` file. The \*arr then writes it into a small `.magnet` file, which DebridStation can also send to AllDebrid.

### 9.4 Failed download handling

*Applies to: Radarr, Sonarr and Chaptarr.*

On the same page, **Failed Download Handling** section: check that **Redownload** is ticked (it is the default). This is what lets the \*arr search for another release when DebridStation abandons a torrent.

### 9.5 Quality profiles

*Applies to: Radarr, Sonarr and Chaptarr.*

**Settings > Profiles**: each \*arr has ready-made profiles. A profile says which qualities the \*arr accepts, which one it prefers, and from which one it stops looking for better (**Upgrade Until**).

| Application | Ready-made profiles |
|---|---|
| Radarr, Sonarr | *HD-1080p*, *Ultra-HD*… |
| Chaptarr | *Audiobook* (M4B, MP3, FLAC) and *E-Book* (AZW3, EPUB, MOBI, PDF) |

**Nothing to create here**: you will pick a profile each time you add media (step 9.8). The only change you may want in a profile is a language preference, just below.

### 9.6 Prefer a language

*Applies to: Radarr and Sonarr only.*

Radarr's profiles have a **Language** setting, English by default, and most releases on English-language indexers are in English: if that suits you, skip this step. To prefer another language, or multi-language releases, create a **custom format**, in Radarr then in Sonarr. Example for French:

**Settings > Custom Formats > +**:

- **Name**: `French`
- **Conditions > + > Release Title**:
  - Name: `VF or MULTi`
  - Regular Expression: `\b(MULTI|VFF|VFQ|VFI|VF2|TRUEFRENCH|FRENCH)\b`

**Save**, then in **Settings > Profiles**, open the profile you will use, for example *HD-1080p*:

- **Custom Formats**: give `French` a score of **100**;
- **Language** (Radarr only): **Any**, the custom format takes care of it;
- **Minimum Custom Format Score**: **0** to simply prefer French, **1** to accept French releases **only**.

**Expected result**: in a manual search, French releases show `French` in the formats column, with a score of 100.

### 9.7 Rule out unusable releases

*Applies to: Radarr and Sonarr only.*

**Settings > Profiles > Release Profiles > +**, **Must Not Contain**: `BDMV`. These full Blu-ray discs contain hundreds of files the \*arr cannot import.

### 9.8 Add a first movie, series or book

*Applies to: Radarr, Sonarr and Chaptarr.*

| | Radarr | Sonarr | Chaptarr |
|---|---|---|---|
| Where | **Movies > Add New** | **Series > Add New** | **Authors > Add New** |
| Root Folder | `Films` | `Series`, or `Animes` for anime | `Audiobook` for audiobooks, `Ebook` for ebooks |
| Quality Profile | *HD-1080p*, for example | *HD-1080p*, for example | *Audiobook* and/or *E-Book* |
| Own setting | **Minimum Availability**: *Released* (waits for the digital release) | **Series Type**: *Anime* for anime (absolute episode numbering) | audiobook, ebook, or both; **Monitor**: the author's books to monitor |

Tick **Start search for missing…** before confirming: the \*arr searches right away.

**Not out yet?** Add it anyway. It shows as *missing* and in the \*arr's **Calendar**; as soon as a release matching your profile appears on an indexer, it grabs it on its own (that is the *Enable RSS* option of the sync profiles, step 8.4). For a series, choose **Monitor: Future Episodes** if you only want the next episodes, or **All Episodes** to get everything.

### 9.9 Tell Plex

*Applies to: Radarr and Sonarr only.*

Plex runs on the NAS, where the files arrive: it can notice them on its own.

1. In Plex, create one library per media type, each on its NAS folder: *Movies* on `Multimedia/Films`, *TV Shows* on `Multimedia/Series` and `Multimedia/Animes`.
2. **Settings > Library**: tick **Scan my library automatically** (and **Run a partial scan when changes are detected**).

**Expected result**: a few moments after each import by Radarr or Sonarr, the new movie or episode appears in Plex.

For stragglers, Radarr and Sonarr can also tell Plex directly: **Settings > Connect > + > Plex Media Server**, the NAS's address, port `32400`, then **Authenticate with Plex.tv** and **Update Library** ticked.

## 10. Connect Download Station

In Download Station:

1. **Settings > Location**: choose `DebridStation/Downloaded` as the default destination.
2. **RSS** (feed icon in the left column) **> Add**:
   - URL: `http://192.168.1.20:1455/rss`;
   - tick **automatic download of new items**.
3. **Settings > RSS**: set the feed's update interval, for example every 15 minutes.

The feed always contains an "Initialisation RSS" item, with no link: it lets Download Station accept the feed even when it is empty. Ignore it.

## 11. The first test, end to end

In Radarr, Sonarr or Chaptarr, add something you are allowed to download, then run a **manual search** (person icon) and pick a release. Here is what should happen:

| When | Where to look | What you should see |
|---|---|---|
| right away | the \*arr > Activity > History | a **Grabbed** line |
| on the next pass (5 min at most) | status page | the torrent **Sur AllDebrid** (on AllDebrid) |
| from a few seconds to a few hours | status page | the torrent **Dans le flux RSS** (in the RSS feed), with its links |
| on the next feed read | Download Station | the download starts in `Downloaded` |
| once the file has arrived | the \*arr > Activity > History | an **Imported** line: the file is filed in the library |
| 2 days later | status page | the torrent becomes **Terminé** (done) |

Not to wait the 5 minutes, click **Lancer un passage** (run a pass) on the status page.

The details of each pass are shown at the bottom of the page. For a first download, something like:

```
▸ Réception · 1
  ✔ My.Release.1080p.WEB
      reçu

▸ Envoi sur AllDebrid · 1
  ✔ My.Release.1080p.WEB
      envoyé sur AllDebrid (id 851885288)

▸ Suivi sur AllDebrid · 1
  ✔ My.Release.1080p.WEB
      1 lien(s) publié(s) dans le flux RSS

Rien à traiter : Relance des erreurs, Historisation
3 avancé(s) · 0 en échec · 0 en attente
```

Run this test once with each of the three \*arr apps. Their settings are identical, but you typed them three times: a mistake in one of them, a mistyped path in Torrent Blackhole for example, would otherwise only show up on the first real download.

## Day to day

### The status page

The page is in French. What you will find on it:

| Item | Role |
|---|---|
| Counters | the number of torrents in each state |
| Table | each torrent, its state, what AllDebrid says about it, the number of links, the dates, and a message if something is wrong |
| **Lancer un passage** | run a pass now, without waiting the 5 minutes |
| **Supprimer** | delete a torrent from AllDebrid, the database and the RSS feed, after confirmation |
| Dernier passage | the details of what just happened (last pass) |

**Supprimer** (delete) does not tell the \*arr. To replace a release, also remove it from its queue (**Activity > Queue**, ticking *Blocklist*), then run a new search.

### Drive it from your phone with nzb360

Once the chain is in place, you hardly ever open the web interfaces. On Android, **nzb360** brings Radarr, Sonarr, Chaptarr and Prowlarr together in a single app, and it is the one I use every day. With a fingertip you can:

- **add** a movie, a series or an author: a search, a quality profile, and the \*arr does the rest;
- check the **calendar** of upcoming releases for all the \*arr apps at once;
- follow each one's **queue** and **history**, to see where a download is;
- run a **manual search** and pick a release yourself, when the automatic choice doesn't suit you;
- query **all the indexers** at once, through Prowlarr.

**Setup**: in nzb360, add each service with its address and API key, the same as in step 7.2 (**Settings > General > Security > API Key** in each \*arr).

| Service | Type in nzb360 | Address |
|---|---|---|
| Radarr | Radarr | `http://192.168.1.20:7878` |
| Sonarr | Sonarr | `http://192.168.1.20:8989` |
| Chaptarr | Chaptarr | `http://192.168.1.20:8789` |
| Prowlarr | Prowlarr | `http://192.168.1.20:9696` |

nzb360 knows Chaptarr as such: its books and audiobooks show up like movies and series.

**Expected result**: each service shows its library, and the calendar fills with upcoming releases.

nzb360 only exists on Android. The app is free to install, but limited until you pay: you unlock the services you use for life (*Lifetime Unlocks*), or take the *All Access* subscription, which opens everything and gives access to beta versions. Prices are shown in the app. Past buyers of the *Pro* version, the old one-off purchase model, kept their features.

**Away from home**: these addresses only answer on your local network, and that is just as well. Don't open the \*arr ports on your router: their interfaces are not made to be exposed to the Internet. To drive them from outside, go through a VPN (your router's, WireGuard or Tailscale): once connected, nzb360 works as it does at home.

### Drop a torrent by hand

Drop the `.torrent` into the NAS's `DebridStation/Torrents` shared folder, from File Station or your PC's network share. It goes on the next pass. A file is only picked up 10 seconds after its last change: a slow copy is not a problem. Since no \*arr asked for it, it is up to you to file it once it has arrived in `Downloaded`.

### The database

A single file: `/opt/debridstation/donnees/debridstation.db`.

- **In the browser**: `http://192.168.1.20:1456` (sqlite-web).
- **On the command line**:

```bash
sqlite3 -box /opt/debridstation/donnees/debridstation.db "SELECT id, etat, statut_alldebrid, nom FROM torrents;"
```

- **Start from scratch**:

```bash
cd /opt/debridstation && docker compose down && rm -rf donnees/* && docker compose up -d
```

### The logs

```bash
cd /opt/debridstation && docker compose logs -f debridstation
```

Ctrl+C to quit. A pass with nothing happening fits on one line; a pass where something moves shows its details.

### Updating

```bash
cd /opt/debridstation && docker compose pull && docker compose up -d
```

Same command for Chaptarr, in `/opt/chaptarr`. Radarr, Sonarr and Prowlarr update from their own interface (**System > Updates**).

### Settings

In `/opt/debridstation/.env`, then `docker compose up -d` to apply them:

| Variable | Default | Role |
|---|---|---|
| `INTERVALLE_MINUTES` | `5` | time between two passes |
| `CONSERVER_JOURS` | `2` | how long links stay in the RSS feed, before deletion from AllDebrid |
| `ABANDON_JOURS` | `1` | how long in error before a torrent is abandoned, counted from the first error |
| `HISTORIQUE_JOURS` | `7` | how long a done, rejected or abandoned torrent stays listed |
| `TZ` | `Europe/Paris` | time zone of the times shown |

If your NAS is switched off at night, raise `CONSERVER_JOURS`: Download Station must have time to download.

### Backing up

What cannot be rebuilt:

| Path | Contents |
|---|---|
| `/var/lib/prowlarr`, `/var/lib/radarr`, `/var/lib/sonarr` | settings and libraries of Prowlarr, Radarr and Sonarr |
| `/opt/chaptarr/config` | Chaptarr's settings and library |
| `/opt/debridstation/.env` and `donnees/` | DebridStation's settings and database |

The simplest: back up the whole VM with Virtual Machine Manager's backup feature, or Hyper Backup, to an external drive. Each \*arr also makes its own backups, in **System > Backup**.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| A dropped torrent doesn't move, the passes say "0 en attente" (0 waiting) | DebridStation watches another folder | `grep DOSSIER_TORRENTS /opt/debridstation/.env`, fix it, then `docker compose up -d` (a simple restart is not enough) |
| `droits insuffisants sur le dossier surveillé` (insufficient permissions on the watched folder) | DebridStation cannot remove files from the folder: the NAS refuses writes from the VM | in the NFS permissions of both shared folders (step 1.3), check that **Squash** is set to **Map all users to admin** |
| `unable to open database file` at startup | `donnees/` belongs to `root` | `sudo chown -R $USER: /opt/debridstation/donnees`, then `docker compose restart` |
| After a reboot, nothing arrives any more | the NFS share was not ready yet when the VM started: the containers see empty folders | `sudo mount -a`, then `docker compose restart` in `/opt/debridstation` and `/opt/chaptarr` |
| The Torrent Blackhole client test fails in an \*arr | the folder doesn't exist or cannot be reached | check the mounts (step 3); for Chaptarr, the volumes in its `docker-compose.yml` |
| No indexer in an \*arr | the application is not connected in Prowlarr | Prowlarr's **Settings > Apps**: **Test**, then **Sync App Indexers** |
| `Radarr injoignable` (unreachable) in the log | the firewall rule from step 7.4 is missing, or the address is wrong | `sudo ufw status`, check `RADARR_URL` (same for Sonarr) |
| `Sonarr refuse la clé API` (rejects the API key) | key copied wrong, or regenerated since | copy it again into `.env`, then `docker compose up -d` |
| `Chaptarr a répondu HTTP 404` | a different API version | add `CHAPTARR_API=v1` (or the version Chaptarr gives) to `.env` |
| `Erreur AllDebrid : AUTH_BAD_APIKEY` | invalid AllDebrid key | copy it again from alldebrid.com |
| "limite de torrents actifs atteinte" (active torrent limit reached) | AllDebrid accepts 30 active torrents at most | nothing to do: the next ones go as soon as a slot frees up |
| A torrent stays "En erreur" (error) | no source shares it | nothing to do: it is abandoned after a day, and the \*arr searches for another release |
| Download Station downloads nothing | feed entered wrong, or automatic download unticked | open `http://192.168.1.20:1455/rss` in a browser: the links must be there |
| The file is downloaded but never imported | Watch Folder different from Download Station's destination, or a `BDMV` release | check both paths; rule out `BDMV` (step 9.7) |

## Limits and alternatives

DebridStation is deliberately simple. Its limits:

- **The \*arr apps don't see progress.** With Torrent Blackhole, they only see the file arrive, or the failure when DebridStation abandons a torrent. No progress bar in their queue.
- **The delay depends on Download Station**, which only rereads the feed at regular intervals.
- **A single debrid service**: AllDebrid.
- **No password** on the status page or on sqlite-web: they are made for a local network. Never publish them on the Internet, neither by port forwarding nor through a reverse proxy.
- **All the torrent's files are downloaded**, including `.nfo` files and samples. The \*arr apps ignore them on import, but they stay in `Downloaded`: cleaning that folder regularly helps.

### And without a Synology?

The best-known alternative is called **RDT-Client**. It builds the same bridge between the \*arr apps and a debrid service, but differently:

| | DebridStation | RDT-Client |
|---|---|---|
| How the \*arr apps talk to it | Torrent Blackhole client: a folder | it poses as **qBittorrent**: the \*arr apps drive it like a real BitTorrent client |
| Who downloads the files at home | Download Station, on the NAS | RDT-Client itself, on the machine it runs on |
| Progress visible in the \*arr apps | no | yes |
| Debrid services | AllDebrid | AllDebrid, Real-Debrid, Premiumize, TorBox… |
| For whom | those who have a Synology and want the NAS to do the work | everyone, NAS or not |

If you don't have a Synology, or if progress in the \*arr apps matters to you, RDT-Client is the right choice. DebridStation bets on simplicity and on a tool many people already have: Download Station.

## Under the hood

For the curious, DebridStation fits in a few hundred lines of Python:

| File | Role |
|---|---|
| `alldebrid.py` | the AllDebrid API client |
| `arr.py` | telling Radarr, Sonarr or Chaptarr about a failure |
| `base.py` | the SQLite database: one torrent per row |
| `passage.py` | the steps of a pass, and the engine that runs them every 5 minutes |
| `web.py` | the status page and the RSS feed |

About fifty automated tests simulate AllDebrid and the \*arr apps. They run on every new version, before the Docker image is published.

Comments and improvements are welcome on GitHub.

*Logos in the diagrams come from the dashboard-icons collection and remain the property of their respective owners: Synology, Plex, Canonical, Docker, and the Prowlarr, Radarr, Sonarr, Chaptarr and SQLite projects. AllDebrid and DebridStation are shown with pictograms drawn for this site. The Plex, phone, calendar and status page screens are illustrations, not screenshots: the films are the Blender Institute's free ones, the other torrents are Linux distributions, and the series and books are made up.*
