// Construit le site de DebridStation dans public/, en français et en anglais.
// Usage : node construire-site.mjs   (dans ce dossier, sans aucune dépendance)
//
// guide.md (français) et guide.en.md (anglais) sont les sources du guide : chaque section y devient une page (voir PAGES).
// source/ contient le reste : l'accueil (accueil.html), la FAQ, les pages légales (Markdown, en français seulement),
// le style, le script et la police ; source/en/ l'accueil et la FAQ en anglais.
// Avant : node construire-schemas.mjs, si un schéma a changé.
//
// Le français garde les adresses d'origine (/comment-ca-marche), l'anglais est sous /en (/en/how-it-works).
// Tout texte ajouté ou changé l'est dans les deux langues.

import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, rmSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dossier = dirname(fileURLToPath(import.meta.url));
const sources = join(dossier, "source");
const sortie = join(dossier, "public");
const lire = (chemin) => readFileSync(chemin, "utf8").replace(/\r\n/g, "\n");

const GITHUB = "https://github.com/DataAIrplane/debridstation";
// L'adresse officielle : URL canoniques, aperçus de partage, plan du site, robots.txt
const SITE = "https://debridstation.dataairplane.com";
const NOM = "DebridStation";
const POLICE = "/polices/bangers-v5.woff2";

// L'adresse publique d'une page : sans « .html » (cleanUrls dans vercel.json), l'accueil en « / » et « /en »
const adresse = (fichier) => `${SITE}/${fichier.replace(/(^|\/)index\.html$/, "$1").replace(/\/$/, "").replace(/\.html$/, "")}`;

// ------------------------------------------------------------------ Les textes de l'interface, dans chaque langue

const TEXTES = {
  fr: {
    lang: "fr", locale: "fr_FR", inLanguage: "fr-FR", prefixe: "",
    description: "Le guide pour relier Radarr, Sonarr et Chaptarr à AllDebrid et Download Station : une médiathèque Plex qui se remplit toute seule, sans client BitTorrent.",
    titreAccueil: "DebridStation : les *arr avec AllDebrid et Download Station",
    descriptionAccueil: "Radarr, Sonarr et Chaptarr cherchent, AllDebrid télécharge, Download Station rapatrie sur le NAS : votre médiathèque Plex se remplit toute seule.",
    partage: "partage.png", altPartage: "DebridStation : les *arr, AllDebrid, Download Station et Plex",
    accueil: "Accueil", filAriane: "Fil d'Ariane", surCettePage: "Sur cette page",
    menuPrincipal: "Menu principal", ouvrirMenu: "Ouvrir le menu", fermerMenu: "Fermer le menu",
    menu: { accueil: "Accueil", comment: "Comment ça marche", installation: "Installation", quotidien: "Au quotidien", depannage: "Dépannage", faq: "FAQ" },
    autreLangue: { label: "English version", lang: "en" }, theme: "Changer de thème (clair ou sombre)",
    resultatAttendu: "Résultat attendu", motResultat: "Résultat attendu", motsAttention: "Avant de commencer|Attention",
    copier: "Copier", terminal: "Terminal", texte: "Texte", agrandir: "Agrandir",
    causeProbable: "Cause probable", solution: "Solution", filtrer: "Filtrer les symptômes",
    filtrePlaceholder: "Un mot du symptôme ou du message : AllDebrid, NFS, 404…",
    aucunePanne: (lien) => `Aucun symptôme ne correspond. Le journal dit presque toujours ce qui ne va pas : voir <a href="${lien}">Les journaux</a>.`,
    lienJournaux: "au-quotidien.html#les-journaux",
    etapesInstallation: "Les étapes de l'installation", avantDeCommencer: "Avant de commencer",
    etape: (n) => `Étape ${n}`, etapeSur: (n, t) => `Étape ${n} sur ${t}`,
    marquerTerminee: "Marquer cette étape comme terminée", etapesVoisines: "Étapes voisines", ensuite: "Ensuite →",
    vosAdresses: "Vos adresses",
    aideAdresses: "Les commandes du guide utilisent des adresses d'exemple. Indiquez les vôtres : toutes les commandes s'y adaptent, sur toutes les pages. Elles restent dans votre navigateur, rien n'est envoyé.",
    chapeauInstallation: "Onze étapes, de la machine virtuelle vide au premier téléchargement importé dans la médiathèque, avec chaque commande, chaque réglage et ce qu'il doit afficher. Comptez une après-midi. Votre progression est retenue par votre navigateur : vous pouvez reprendre plus tard.",
    avantLegalite: (lien) => `<strong>Avant d'aller plus loin</strong>, lisez la page <a href="${lien}">Et la légalité ?</a> : cet outil sert à automatiser des téléchargements légaux.`,
    sectionBesoins: "Ce qu'il vous faut", lesOnzeEtapes: "Les onze étapes", commencerEtape1: "Commencer par l'étape 1 →",
    descriptionInstallation: "Installer DebridStation, les *arr et Download Station en onze étapes : ce qu'il vous faut avant de commencer.",
    descriptionEtape: (n, t, nom) => `Installation de DebridStation, étape ${n} sur ${t} : ${nom}.`,
    revenirHaut: "Revenir en haut de la page", schemaAgrandi: "Schéma agrandi", fermer: "Fermer", ouvrirImage: "Ouvrir l'image seule ↗",
    pied: "DebridStation est un projet gratuit et indépendant, sans lien avec AllDebrid, Synology, Plex ni les projets *arr. Les logos restent la propriété de leurs détenteurs.",
    piedLegal: "",
    piedPage: "Pied de page", legalite: "Légalité", mentions: "Mentions légales", confidentialite: "Confidentialité",
    aide: "Aide", informations: "Informations",
  },
  en: {
    lang: "en", locale: "en_GB", inLanguage: "en", prefixe: "en/",
    description: "The guide to connecting Radarr, Sonarr and Chaptarr to AllDebrid and Download Station: a Plex library that fills itself, with no BitTorrent client.",
    titreAccueil: "DebridStation: the *arr apps with AllDebrid and Download Station",
    descriptionAccueil: "Radarr, Sonarr and Chaptarr search, AllDebrid downloads, Download Station brings it home to the NAS: your Plex library fills itself.",
    partage: "partage-en.png", altPartage: "DebridStation: the *arr apps, AllDebrid, Download Station and Plex",
    accueil: "Home", filAriane: "Breadcrumb", surCettePage: "On this page",
    menuPrincipal: "Main menu", ouvrirMenu: "Open the menu", fermerMenu: "Close the menu",
    menu: { accueil: "Home", comment: "How it works", installation: "Installation", quotidien: "Day to day", depannage: "Troubleshooting", faq: "FAQ" },
    autreLangue: { label: "Version française", lang: "fr" }, theme: "Switch theme (light or dark)",
    resultatAttendu: "Expected result", motResultat: "Expected result", motsAttention: "Before you start|Warning",
    copier: "Copy", terminal: "Terminal", texte: "Text", agrandir: "Enlarge",
    causeProbable: "Likely cause", solution: "Fix", filtrer: "Filter the symptoms",
    filtrePlaceholder: "A word from the symptom or the message: AllDebrid, NFS, 404…",
    aucunePanne: (lien) => `No symptom matches. The log almost always says what is wrong: see <a href="${lien}">The logs</a>.`,
    lienJournaux: "day-to-day.html#the-logs",
    etapesInstallation: "Installation steps", avantDeCommencer: "Before you start",
    etape: (n) => `Step ${n}`, etapeSur: (n, t) => `Step ${n} of ${t}`,
    marquerTerminee: "Mark this step as done", etapesVoisines: "Previous and next steps", ensuite: "Next →",
    vosAdresses: "Your addresses",
    aideAdresses: "The guide's commands use example addresses. Enter yours: every command adapts, on every page. They stay in your browser, nothing is sent.",
    chapeauInstallation: "Eleven steps, from an empty virtual machine to the first download imported into your library, with every command, every setting and what it should display. Allow an afternoon. Your progress is remembered by your browser: you can pick up later.",
    avantLegalite: (lien) => `<strong>Before going further</strong>, read <a href="${lien}">Is it legal?</a>: this tool is meant to automate legal downloads.`,
    sectionBesoins: "What you need", lesOnzeEtapes: "The eleven steps", commencerEtape1: "Start with step 1 →",
    descriptionInstallation: "Install DebridStation, the *arr apps and Download Station in eleven steps: what you need before you start.",
    descriptionEtape: (n, t, nom) => `Installing DebridStation, step ${n} of ${t}: ${nom}.`,
    revenirHaut: "Back to the top of the page", schemaAgrandi: "Enlarged diagram", fermer: "Close", ouvrirImage: "Open the image on its own ↗",
    pied: "DebridStation is a free, independent project, not affiliated with AllDebrid, Synology, Plex or the *arr projects. Logos remain the property of their owners.",
    piedLegal: "The legal notice and privacy pages are in French, as the site is published in France.",
    piedPage: "Footer", legalite: "Legality", mentions: "Legal notice (French)", confidentialite: "Privacy (French)",
    aide: "Help", informations: "Information",
  },
};
let T = TEXTES.fr; // la langue de la page en cours de construction

// ------------------------------------------------------------------ Markdown

const echapper = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const ancre = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/[^a-z0-9 -]/g, "").trim().replace(/\s+/g, "-").replace(/-+/g, "-");
const sansMarkdown = (t) => t.replace(/\\\*/g, "*").replace(/\*\*|`/g, "");

function enLigne(texte) {
  const codes = [];
  let t = texte.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  t = echapper(t.replace(/\\\*/g, "\u0001"))
    .replace(/!\[([^\]]*)\]\(([^)]+)\)/g,
      `<figure><a class="agrandir" href="$2" title="${T.agrandir}" data-agrandir="${T.agrandir}"><img src="$2" alt="$1" loading="lazy"></a><figcaption>$1</figcaption></figure>`)
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>")
    .replace(/(https:\/\/github\.com\/[\w./-]+)(?![^<]*<\/a>)/g, '<a href="$1">$1</a>');
  return t.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${echapper(codes[i])}</code>`).replace(/\u0001/g, "*");
}

// decalage : 1 fait de « ### » un <h2>, quand la section devient une page entière
function convertir(markdown, decalage = 0) {
  const lignes = markdown.split("\n");
  const html = [];
  let i = 0;
  const motResultat = new RegExp(`^\\*\\*${T.motResultat}\\*\\*`);
  const motsAttention = new RegExp(`^\\*\\*(${T.motsAttention})`);

  const liste = (ordonnee) => {
    const balise = ordonnee ? "ol" : "ul";
    const motif = ordonnee ? /^\d+\.\s+(.*)$/ : /^-\s+(.*)$/;
    const items = [];
    while (i < lignes.length && motif.test(lignes[i])) {
      const item = { texte: lignes[i].match(motif)[1], sous: [] };
      i++;
      while (i < lignes.length && /^\s{2,}-\s+/.test(lignes[i])) item.sous.push(lignes[i++].replace(/^\s+-\s+/, ""));
      items.push(item);
    }
    html.push(`<${balise}>` + items.map((it) => `<li>${enLigne(it.texte)}`
      + (it.sous.length ? `<ul>${it.sous.map((s) => `<li>${enLigne(s)}</li>`).join("")}</ul>` : "")
      + "</li>").join("") + `</${balise}>`);
  };

  // Un bloc de code, lu à partir de la ligne « ``` »
  const blocCode = () => {
    const langue = lignes[i].slice(3).trim();
    const code = [];
    i++;
    while (i < lignes.length && !lignes[i].startsWith("```")) code.push(lignes[i++]);
    i++;
    const etiquette = { bash: T.terminal, yaml: "docker-compose.yml" }[langue] ?? T.texte;
    const icone = langue === "bash" ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 8 4 4-4 4M12 16h7"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13H7zM14 3v5h5"/></svg>';
    return `<div class="code"><div class="code-tete"><span>${icone}${etiquette}</span><button class="copier" type="button">${T.copier}</button></div>`
      + `<pre data-langue="${langue}"><code>${echapper(code.join("\n"))}</code></pre></div>`;
  };

  while (i < lignes.length) {
    const ligne = lignes[i];
    if (!ligne.trim() || /^---+$/.test(ligne)) { i++; continue; }

    if (ligne.startsWith("```")) { html.push(blocCode()); continue; }
    const titre = ligne.match(/^(#{1,4})\s+(.*)$/);
    if (titre) {
      const niveau = Math.max(2, titre[1].length - decalage);
      const id = ancre(sansMarkdown(titre[2]));
      html.push(`<h${niveau} id="${id}">${enLigne(titre[2])}<a class="lien-ancre" href="#${id}" aria-hidden="true" tabindex="-1">#</a></h${niveau}>`);
      i++;
      continue;
    }
    if (ligne.startsWith(">")) {
      const bloc = [];
      while (i < lignes.length && lignes[i].startsWith(">")) bloc.push(lignes[i++].replace(/^>\s?/, ""));
      const texte = bloc.join(" ");
      const sorte = motsAttention.test(texte) ? "attention" : "info";
      const icone = sorte === "attention" ? '<path d="M12 3 2 20h20zM12 10v4M12 17h.01"/>' : '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>';
      html.push(`<aside class="encadre ${sorte}"><svg viewBox="0 0 24 24" aria-hidden="true">${icone}</svg><p>${enLigne(texte)}</p></aside>`);
      continue;
    }
    // « **Résultat attendu** : … », et le bloc de code qui suit quand la phrase s'arrête sur « : »
    if (motResultat.test(ligne)) {
      const reste = ligne.replace(motResultat, "").replace(/^\s*:?\s*/, "");
      i++;
      let code = "";
      if (!reste) {
        while (i < lignes.length && !lignes[i].trim()) i++;
        if (lignes[i]?.startsWith("```")) code = blocCode();
      }
      html.push(`<div class="attendu"><p class="attendu-titre"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>${T.resultatAttendu}</p>`
        + (reste ? `<p>${enLigne(reste)}</p>` : "") + code + "</div>");
      continue;
    }
    if (ligne.startsWith("|")) {
      const rangees = [];
      while (i < lignes.length && lignes[i].startsWith("|")) rangees.push(lignes[i++]);
      const cellules = (r) => r.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const [entete, , ...corps] = rangees;
      html.push('<div class="tableau"><table><thead><tr>' + cellules(entete).map((c) => `<th scope="col">${enLigne(c)}</th>`).join("")
        + "</tr></thead><tbody>" + corps.map((r) => "<tr>" + cellules(r).map((c) => `<td>${enLigne(c)}</td>`).join("") + "</tr>").join("")
        + "</tbody></table></div>");
      continue;
    }
    if (/^-\s+/.test(ligne)) { liste(false); continue; }
    if (/^\d+\.\s+/.test(ligne)) { liste(true); continue; }

    const paragraphe = [];
    while (i < lignes.length && lignes[i].trim() && !/^(#|```|>|\||-\s|\d+\.\s|---)/.test(lignes[i])) paragraphe.push(lignes[i++]);
    const contenu = enLigne(paragraphe.join(" "));
    html.push(contenu.startsWith("<figure>") ? contenu : `<p>${contenu}</p>`);
  }
  return html.join("\n");
}

// Le sommaire « Sur cette page », tiré des <h2> d'une page : à droite sur ordinateur, replié en haut sur téléphone
function sommairePage(html) {
  const titres = [...html.matchAll(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g)]
    .map(([, id, t]) => ({ id, texte: t.replace(/<a class="lien-ancre"[\s\S]*?<\/a>/, "").replace(/<[^>]+>/g, "") }));
  if (titres.length < 2) return null;
  const liste = `<ol>${titres.map((t) => `<li><a href="#${t.id}">${t.texte}</a></li>`).join("")}</ol>`;
  return {
    cote: `<aside class="cote"><nav class="sommaire-page" aria-label="${T.surCettePage}"><p>${T.surCettePage}</p>${liste}</nav></aside>`,
    haut: `<details class="sommaire-mobile"><summary>${T.surCettePage}</summary>${liste}</details>`,
  };
}

// Le fil d'Ariane : [texte, adresse], la dernière sans adresse
const fil = (...liens) => `<nav class="fil" aria-label="${T.filAriane}"><ol><li><a href="index.html">${T.accueil}</a></li>`
  + liens.map(([texte, href]) => `<li>${href ? `<a href="${href}">${texte}</a>` : `<span aria-current="page">${texte}</span>`}</li>`).join("")
  + "</ol></nav>";

const majuscule = (t) => t.replace(/^\p{Ll}/u, (c) => c.toUpperCase());

// Le tableau du dépannage devient une fiche par symptôme, qu'on peut filtrer
function fichesPannes(markdown) {
  const rangees = markdown.split("\n").filter((l) => l.startsWith("|")).slice(2);
  const fiches = rangees.map((r) => {
    const [symptome, cause, solution] = r.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
    return `<article class="panne"><h2>${enLigne(majuscule(symptome))}</h2><dl>`
      + `<div><dt>${T.causeProbable}</dt><dd>${enLigne(majuscule(cause))}</dd></div>`
      + `<div class="solution"><dt>${T.solution}</dt><dd>${enLigne(majuscule(solution))}</dd></div></dl></article>`;
  });
  return `<div class="filtre-pannes"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>`
    + `<input type="search" aria-label="${T.filtrer}" placeholder="${T.filtrePlaceholder}" data-filtre-pannes></div>`
    + `<div class="pannes">${fiches.join("")}</div>`
    + `<p class="aucune-panne" hidden>${T.aucunePanne(T.lienJournaux)}</p>`;
}

// La FAQ : une question par volet, qu'on ouvre d'un clic
function voletsFaq(markdown) {
  return `<div class="questions">` + markdown.split(/\n(?=## )/).filter((s) => s.startsWith("## ")).map((bloc) => {
    const [premiere, ...reste] = bloc.split("\n");
    const question = premiere.replace(/^##\s+/, "");
    return `<details class="question" id="${ancre(sansMarkdown(question))}"><summary><h2>${enLigne(question)}</h2></summary>`
      + `<div class="reponse">${convertir(reste.join("\n"))}</div></details>`;
  }).join("") + "</div>";
}

// ------------------------------------------------------------------ Le guide, découpé en sections

function lireGuide(fichier) {
  const article = lire(join(dossier, fichier)).replace(/^---\n[\s\S]*?\n---\n/, "");
  const sections = new Map(); // titre du « ## » → son contenu, sans la ligne de titre
  for (const morceau of article.split(/\n(?=## )/).slice(1)) {
    const [premiere, ...reste] = morceau.split("\n");
    sections.set(sansMarkdown(premiere.replace(/^##\s+/, "")), reste.join("\n"));
  }
  const section = (titre) => {
    if (!sections.has(titre)) throw new Error(`Section absente de ${fichier} : « ${titre} »`);
    return sections.get(titre);
  };
  const etapes = [...sections.keys()].filter((t) => /^\d+\.\s/.test(t)).map((t) => {
    const [, numero, nom] = t.match(/^(\d+)\.\s+(.*)$/);
    return { numero: Number(numero), nom, titre: t };
  });
  return { section, etapes };
}

// La description de chaque étape pour les moteurs de recherche (155 caractères au plus) :
// ce que l'on y fait, avec les mots que l'on cherche
const DESCRIPTIONS_ETAPES = {
  fr: {
    1: "Créer les dossiers partagés du Synology, activer NFS, autoriser la VM et installer Download Station.",
    2: "Créer une VM Ubuntu dans Virtual Machine Manager du Synology, lui donner une adresse fixe, ses mises à jour et un pare-feu.",
    3: "Monter en NFS les dossiers partagés du NAS Synology dans la VM Ubuntu, au démarrage, et vérifier les droits d'écriture.",
    4: "Installer Prowlarr, Radarr et Sonarr sur Ubuntu en services systemd, depuis leurs versions officielles.",
    5: "Installer Docker et Docker Compose sur Ubuntu depuis le dépôt officiel, pour Chaptarr et DebridStation.",
    6: "Installer Chaptarr dans Docker pour gérer livres et livres audio, à côté de Radarr et Sonarr.",
    7: "Installer DebridStation avec Docker Compose : la clé API AllDebrid, le fichier .env, les clés des *arr et la page d'état.",
    8: "Configurer Prowlarr : ajouter des indexeurs, vérifier qu'ils répondent et les synchroniser avec Radarr, Sonarr et Chaptarr.",
    9: "Configurer Radarr, Sonarr et Chaptarr : dossiers racine, client Torrent Blackhole, profils de qualité, versions françaises, Plex.",
    10: "Brancher Download Station sur le flux RSS de DebridStation pour télécharger automatiquement les fichiers d'AllDebrid sur le NAS.",
    11: "Le premier test complet : de la recherche dans Radarr, Sonarr ou Chaptarr jusqu'à l'import dans la médiathèque Plex.",
  },
  en: {
    1: "Create the Synology shared folders, enable NFS, allow the VM and install Download Station.",
    2: "Create an Ubuntu VM in Synology Virtual Machine Manager, give it a fixed address, its updates and a firewall.",
    3: "Mount the Synology NAS shared folders in the Ubuntu VM over NFS at boot, and check write permissions.",
    4: "Install Prowlarr, Radarr and Sonarr on Ubuntu as systemd services, from their official releases.",
    5: "Install Docker and Docker Compose on Ubuntu from the official repository, for Chaptarr and DebridStation.",
    6: "Install Chaptarr in Docker to manage ebooks and audiobooks, alongside Radarr and Sonarr.",
    7: "Install DebridStation with Docker Compose: the AllDebrid API key, the .env file, the *arr keys and the status page.",
    8: "Set up Prowlarr: add indexers, check they respond and sync them with Radarr, Sonarr and Chaptarr.",
    9: "Set up Radarr, Sonarr and Chaptarr: root folders, Torrent Blackhole client, quality profiles, languages and Plex.",
    10: "Point Download Station at the DebridStation RSS feed to download AllDebrid files to the NAS automatically.",
    11: "The first full test: from a search in Radarr, Sonarr or Chaptarr to the import into your Plex library.",
  },
};

// ------------------------------------------------------------------ Les pages de texte, dans chaque langue
// cle : la même page dans les deux langues (versions alternatives, drapeau). sections : les titres « ## » du guide.

const PAGES = [
  {
    cle: "comment", menu: "comment",
    fr: {
      fichier: "comment-ca-marche.html", titre: "Comment ça marche", surtitre: "Le principe",
      description: "Les *arr, AllDebrid et Download Station : le rôle de chacun, l'architecture, le parcours d'un téléchargement et les limites de DebridStation.",
      chapeau: "Chez moi, tout tourne sur un NAS Synology : Download Station, Plex, et une machine virtuelle Ubuntu qui héberge les *arr et DebridStation. Ce n'est pas une obligation : les *arr et DebridStation tournent sur n'importe quelle machine Linux de la maison. Seul Download Station demande un Synology.",
      sections: ["La famille *arr en deux minutes", "Pourquoi passer par AllDebrid", "Comment ça marche", "Limites et alternatives", "Sous le capot"],
    },
    en: {
      fichier: "how-it-works.html", titre: "How it works", surtitre: "The idea",
      description: "The *arr apps, AllDebrid and Download Station: what each one does, the architecture, the path of a download and the limits of DebridStation.",
      chapeau: "At home, everything runs on a Synology NAS: Download Station, Plex, and an Ubuntu virtual machine hosting the *arr apps and DebridStation. You don't have to do the same: the *arr apps and DebridStation run on any Linux machine in the house. Only Download Station needs a Synology.",
      sections: ["The *arr family in two minutes", "Why go through AllDebrid", "How it works", "Limits and alternatives", "Under the hood"],
    },
    contenu: (g, s) => [
      convertir("## " + s[0].replace("*", "\\*") + "\n" + g.section(s[0])),
      convertir("## " + s[1] + "\n" + g.section(s[1])),
      convertir(g.section(s[2]), 1),
      convertir("## " + s[3] + "\n" + g.section(s[3])),
      convertir("## " + s[4] + "\n" + g.section(s[4]).replace(/\n\*(Les logos|Logos)[\s\S]*$/, "")),
    ].join("\n"),
  },
  {
    cle: "legalite", menu: "",
    fr: {
      fichier: "legalite.html", titre: "Et la légalité ?", surtitre: "À lire avant d'installer",
      description: "BitTorrent, AllDebrid et les *arr sont légaux ; ce que vous téléchargez peut ne pas l'être. Ce que vous pouvez télécharger en toute légalité.",
      sections: ["Et la légalité ?"],
    },
    en: {
      fichier: "is-it-legal.html", titre: "Is it legal?", surtitre: "Read before installing",
      description: "BitTorrent, AllDebrid and the *arr apps are legal; what you download may not be. What you can download perfectly legally.",
      sections: ["Is it legal?"],
    },
    contenu: (g, s) => convertir(g.section(s[0]), 1),
  },
  {
    cle: "quotidien", menu: "quotidien",
    fr: {
      fichier: "au-quotidien.html", titre: "Au quotidien", surtitre: "Une fois installé",
      description: "La page d'état, nzb360 sur le téléphone, la base de données, les journaux, les mises à jour, les réglages et les sauvegardes de DebridStation.",
      sections: ["Au quotidien"],
    },
    en: {
      fichier: "day-to-day.html", titre: "Day to day", surtitre: "Once installed",
      description: "The status page, nzb360 on your phone, the database, the logs, updates, settings and backups of DebridStation.",
      sections: ["Day to day"],
    },
    contenu: (g, s) => convertir(g.section(s[0]), 1),
  },
  {
    cle: "depannage", menu: "depannage",
    fr: {
      fichier: "depannage.html", titre: "Dépannage", surtitre: "Quand ça coince",
      description: "Les problèmes les plus courants avec DebridStation, les *arr, AllDebrid et Download Station, leur cause probable et leur solution.",
      chapeau: "Un symptôme, sa cause probable, et ce qu'il faut faire. Le journal de DebridStation dit presque toujours ce qui ne va pas : <code>docker compose logs debridstation</code>, dans <code>/opt/debridstation</code>.",
      sections: ["Dépannage"],
    },
    en: {
      fichier: "troubleshooting.html", titre: "Troubleshooting", surtitre: "When things get stuck",
      description: "The most common problems with DebridStation, the *arr apps, AllDebrid and Download Station, their likely cause and how to fix them.",
      chapeau: "A symptom, its likely cause, and what to do. The DebridStation log almost always says what is wrong: <code>docker compose logs debridstation</code>, in <code>/opt/debridstation</code>.",
      sections: ["Troubleshooting"],
    },
    contenu: (g, s) => fichesPannes(g.section(s[0])),
  },
];

// Fichiers de chaque page dans chaque langue, pour le drapeau et les versions alternatives (hreflang)
const FICHIERS = {
  accueil: { fr: "index.html", en: "index.html" },
  installation: { fr: "installation.html", en: "installation.html" },
  faq: { fr: "faq.html", en: "faq.html" },
  ...Object.fromEntries(PAGES.map((p) => [p.cle, { fr: p.fr.fichier, en: p.en.fichier }])),
  ...Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`etape-${i + 1}`, { fr: `etape-${i + 1}.html`, en: `step-${i + 1}.html` }])),
};
const SEULEMENT_FR = ["mentions-legales.html", "confidentialite.html"];
const chemin = (langue, fichier) => (langue === "en" ? "en/" : "") + fichier;

// ------------------------------------------------------------------ Le gabarit

const SYMBOLES = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs>
    <linearGradient id="g-orange" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fdba74"/><stop offset="1" stop-color="#ea580c"/></linearGradient>
    <linearGradient id="g-ambre" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset="1" stop-color="#d97706"/></linearGradient>
    <symbol id="i-debridstation" viewBox="0 0 44 44">
      <rect width="44" height="44" rx="11" fill="url(#g-ambre)"/>
      <path d="M15 11v8a7 7 0 0 0 14 0v-8" fill="none" stroke="#1c1917" stroke-width="3" stroke-linecap="round"/>
      <path d="M12.5 11h5M26.5 11h5" stroke="#fff" stroke-width="3" stroke-linecap="round"/>
      <path d="M22 26v9m-4-4 4 4 4-4" fill="none" stroke="#1c1917" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    </symbol>
    <symbol id="i-alldebrid" viewBox="0 0 44 44">
      <rect width="44" height="44" rx="11" fill="url(#g-orange)"/>
      <path d="M14.5 29.5a6 6 0 0 1 .4-11.9A8.2 8.2 0 0 1 30.6 16a6.6 6.6 0 0 1 .4 13.4" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M22 20.5v13m-4.6-4.6L22 33.5l4.6-4.6" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    </symbol>
    <symbol id="i-github" viewBox="0 0 16 16"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></symbol>
  </defs>
</svg>`;

// Les drapeaux, dessinés : Windows n'affiche pas les émojis de drapeau
const DRAPEAUX = {
  en: `<svg viewBox="0 0 60 30" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><clipPath id="d-uk"><path d="M30 15h30v15zv15H0zH0V0zV0h30z"/></clipPath><path d="M0 0v30h60V0z" fill="#012169"/><path d="M0 0l60 30m0-30L0 30" stroke="#fff" stroke-width="6"/><path d="M0 0l60 30m0-30L0 30" clip-path="url(#d-uk)" stroke="#C8102E" stroke-width="4"/><path d="M30 0v30M0 15h60" stroke="#fff" stroke-width="10"/><path d="M30 0v30M0 15h60" stroke="#C8102E" stroke-width="6"/></svg>`,
  fr: `<svg viewBox="0 0 3 2" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path fill="#002654" d="M0 0h1v2H0z"/><path fill="#fff" d="M1 0h1v2H1z"/><path fill="#CE1126" d="M2 0h1v2H2z"/></svg>`,
};
const ICONE_THEME = `<svg viewBox="0 0 24 24" aria-hidden="true"><g class="soleil"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></g><path class="lune" d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>`;

// Données structurées (schema.org), dans une balise JSON-LD
const jsonLd = (donnees) => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", ...donnees }).replace(/</g, "\\u003c")}</script>`;

function donneesStructurees(fichier, description, corps) {
  const accueil = T.lang === "fr" ? `${SITE}/` : adresse(chemin(T.lang, "index.html"));
  const blocs = [{ "@type": "WebSite", name: NOM, url: accueil, description: T.description, inLanguage: T.inLanguage }];
  if (/(^|\/)index\.html$/.test(fichier)) {
    blocs.push({
      "@type": "SoftwareApplication", name: NOM, description, url: accueil, inLanguage: T.inLanguage,
      applicationCategory: "UtilitiesApplication", operatingSystem: "Linux (Docker)",
      downloadUrl: GITHUB, isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
      author: { "@type": "Person", name: "DataAIrplane" },
    });
  }
  // Le fil d'Ariane de la page, s'il y en a un
  const filPage = corps.match(/<nav class="fil"[\s\S]*?<\/nav>/)?.[0];
  if (filPage) {
    const elements = [...filPage.matchAll(/<li>(?:<a href="([^"]+)">|<span[^>]*>)([\s\S]*?)<\/(?:a|span)><\/li>/g)];
    blocs.push({
      "@type": "BreadcrumbList",
      itemListElement: elements.map(([, href, texte], i) => ({
        "@type": "ListItem", position: i + 1, name: texte.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&"),
        item: adresse(href ? chemin(T.lang, href) : fichier),
      })),
    });
  }
  return blocs.map(jsonLd).join("\n  ");
}

// fichier : le chemin de sortie (« en/how-it-works.html »). cle : la page dans l'autre langue (FICHIERS)
function gabarit({ fichier, cle, titre, description, menu = "", corps, adapter = false, indexable = true }) {
  const titrePage = titre ? `${titre} · DebridStation` : T.titreAccueil;
  const url = adresse(fichier);
  const autre = T.lang === "fr" ? "en" : "fr";
  const versions = cle && FICHIERS[cle] ? { fr: adresse(chemin("fr", FICHIERS[cle].fr)), en: adresse(chemin("en", FICHIERS[cle].en)) } : null;
  // Le drapeau mène à la même page dans l'autre langue ; une page légale mène à l'accueil anglais.
  // Adresse déjà définitive (« /en/how-it-works ») : les réécritures de liens ne la touchent pas
  const lienAutre = versions ? versions[autre].slice(SITE.length) || "/" : (autre === "en" ? "/en" : "/");
  const alternatives = indexable && versions
    ? `<link rel="alternate" hreflang="fr" href="${versions.fr}">\n  <link rel="alternate" hreflang="en" href="${versions.en}">\n  <link rel="alternate" hreflang="x-default" href="${versions.fr}">`
    : "";
  return `<!doctype html>
<html lang="${T.lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${echapper(titrePage)}</title>
  <meta name="description" content="${echapper(description)}">
  ${indexable ? `<link rel="canonical" href="${url}">` : '<meta name="robots" content="noindex">'}
  ${alternatives}
  <meta name="google-site-verification" content="k-k_NhIn2D2X0RGjRYRgeUNdsvxiJjtof-_IETWcWyE">
  <meta name="theme-color" content="#4f7489">
  <script src="theme.js"></script>
  <link rel="preload" href="${POLICE}" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="style.css">
  <link rel="icon" href="images/icone.svg" type="image/svg+xml">
  <link rel="icon" href="/icone-96.png" sizes="96x96" type="image/png">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${NOM}">
  <meta property="og:locale" content="${T.locale}">
  <meta property="og:locale:alternate" content="${TEXTES[autre].locale}">
  <meta property="og:title" content="${echapper(titrePage)}">
  <meta property="og:description" content="${echapper(description)}">
  ${indexable ? `<meta property="og:url" content="${url}">` : ""}
  <meta property="og:image" content="${SITE}/${T.partage}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${T.altPartage}">
  <meta name="twitter:card" content="summary_large_image">
  ${indexable ? donneesStructurees(fichier, description, corps) : ""}
  <script defer src="/_vercel/insights/script.js"></script>
</head>
<body${adapter ? ' data-adapter=""' : ""}>
${SYMBOLES}

<header class="barre">
  <div class="conteneur">
    <a class="marque" href="index.html"><svg aria-hidden="true"><use href="#i-debridstation"/></svg>DebridStation</a>
    <nav class="menu" id="menu" aria-label="${T.menuPrincipal}">
${Object.entries(T.menu).map(([c, nom]) => `      <a href="${{ accueil: "index.html", comment: PAGES[0][T.lang].fichier, installation: "installation.html", quotidien: PAGES[2][T.lang].fichier, depannage: PAGES[3][T.lang].fichier, faq: "faq.html" }[c]}"${c === menu ? ' aria-current="page"' : ""}>${nom}</a>`).join("\n")}
      <a class="github" href="${GITHUB}"><svg aria-hidden="true"><use href="#i-github"/></svg><span>GitHub</span></a>
    </nav>
    <div class="actions">
      <a class="rond drapeau" href="${lienAutre}" hreflang="${autre}" lang="${autre}" aria-label="${T.autreLangue.label}" title="${T.autreLangue.label}">${DRAPEAUX[autre]}</a>
      <button class="rond theme" type="button" aria-label="${T.theme}" title="${T.theme}" data-theme-bouton>${ICONE_THEME}</button>
    </div>
    <button class="bouton-menu" type="button" aria-expanded="false" aria-controls="menu" aria-label="${T.ouvrirMenu}" data-ouvrir="${T.ouvrirMenu}" data-fermer="${T.fermerMenu}">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
    </button>
  </div>
  ${titre ? '<div class="lecture" aria-hidden="true"><div data-lecture></div></div>' : ""}
</header>

<main>
${corps}
</main>

<button class="haut" type="button" aria-label="${T.revenirHaut}" data-haut>
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/></svg>
</button>

<dialog class="visionneuse" aria-label="${T.schemaAgrandi}">
  <form method="dialog"><button class="fermer" aria-label="${T.fermer}">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
  </button></form>
  <figure><img alt=""><figcaption></figcaption></figure>
  <a class="ouvrir" href="" target="_blank" rel="noopener">${T.ouvrirImage}</a>
</dialog>

<footer class="pied">
  <div class="conteneur">
    <div>
      <p>${T.pied}</p>
      ${T.piedLegal ? `<p>${T.piedLegal}</p>` : ""}
    </div>
    <nav aria-label="${T.piedPage}">
      <a href="faq.html">FAQ</a>
      <a href="${PAGES[1][T.lang].fichier}">${T.legalite}</a>
      <a href="mentions-legales.html"${T.lang === "fr" ? "" : ' hreflang="fr"'}>${T.mentions}</a>
      <a href="confidentialite.html"${T.lang === "fr" ? "" : ' hreflang="fr"'}>${T.confidentialite}</a>
      <a href="${GITHUB}">GitHub</a>
    </nav>
  </div>
</footer>

<script src="site.js"></script>
</body>
</html>
`;
}

// Une page de texte : fil d'Ariane, titre, chapeau, contenu, et son sommaire s'il a au moins deux parties
function pageTexte({ titre, surtitre = "", chapeau = "", contenu }) {
  const sommaire = sommairePage(contenu);
  return `<div class="conteneur doc${sommaire ? " avec-sommaire" : ""}">
  <article class="contenu">
    <header class="tete-page">
      ${fil([echapper(titre)])}
      ${surtitre ? `<p class="surtitre">${surtitre}</p>` : ""}
      <h1>${echapper(titre)}</h1>
      ${chapeau ? `<p class="chapeau">${chapeau}</p>` : ""}
    </header>
    ${sommaire ? sommaire.haut : ""}
${contenu}
  </article>
  ${sommaire ? sommaire.cote : ""}
</div>`;
}

// ------------------------------------------------------------------ L'installation

const fichierEtape = (n) => FICHIERS[`etape-${n}`][T.lang];

function sommaireEtapes(etapes, actuelle) {
  return `<aside class="etapes-menu" aria-label="${T.etapesInstallation}">
    <details open>
      <summary>${T.menu.installation} <span class="compte-fait" data-compte></span></summary>
      <div class="progression" aria-hidden="true"><div data-barre></div></div>
      <ol>
        <li${actuelle === 0 ? ' class="actuelle"' : ""}><a href="installation.html"${actuelle === 0 ? ' aria-current="page"' : ""}><span class="numero">·</span>${T.avantDeCommencer}</a></li>
${etapes.map((e) => `        <li data-etape="${e.numero}"${e.numero === actuelle ? ' class="actuelle"' : ""}><a href="${fichierEtape(e.numero)}"${e.numero === actuelle ? ' aria-current="page"' : ""}><span class="numero">${e.numero}</span>${echapper(sansMarkdown(e.nom))}</a></li>`).join("\n")}
      </ol>
    </details>
    ${formulaireValeurs(true)}
  </aside>`;
}

function formulaireValeurs(compact) {
  return `<form class="valeurs${compact ? " compact" : ""}" data-valeurs autocomplete="off">
      <p class="valeurs-titre">${T.vosAdresses}</p>
      ${compact ? "" : `<p class="valeurs-aide">${T.aideAdresses}</p>`}
      <label>NAS <input name="nas" inputmode="decimal" placeholder="192.168.1.10" pattern="\\d{1,3}(\\.\\d{1,3}){3}"></label>
      <label>VM <input name="vm" inputmode="decimal" placeholder="192.168.1.20" pattern="\\d{1,3}(\\.\\d{1,3}){3}"></label>
      <p class="valeurs-etat" data-valeurs-etat aria-live="polite"></p>
    </form>`;
}

function pageEtape(g, etape) {
  const precedente = g.etapes.find((e) => e.numero === etape.numero - 1);
  const suivante = g.etapes.find((e) => e.numero === etape.numero + 1);
  const contenu = convertir(g.section(etape.titre), 1);
  const sommaire = sommairePage(contenu);
  return `<div class="conteneur doc avec-menu${sommaire ? " avec-sommaire" : ""}">
  ${sommaireEtapes(g.etapes, etape.numero)}
  <article class="contenu">
    <header class="tete-page tete-etape">
      ${fil([T.menu.installation, "installation.html"], [T.etape(etape.numero)])}
      <div class="etape-titre">
        <span class="grand-numero" aria-hidden="true">${etape.numero}</span>
        <div>
          <p class="surtitre">${T.etapeSur(etape.numero, g.etapes.length)}</p>
          <h1 id="${ancre(etape.titre)}">${enLigne(etape.nom)}</h1>
        </div>
      </div>
      <ol class="segments" aria-hidden="true">${g.etapes.map((e) => `<li data-etape="${e.numero}"${e.numero === etape.numero ? ' class="actuelle"' : ""}></li>`).join("")}</ol>
    </header>
    ${sommaire ? sommaire.haut : ""}
${contenu}
    <div class="fin-etape">
      <button class="bouton secondaire" type="button" data-terminer="${etape.numero}">${T.marquerTerminee}</button>
    </div>
    <nav class="suite-precedent" aria-label="${T.etapesVoisines}">
      ${precedente ? `<a class="precedente" href="${fichierEtape(precedente.numero)}"><span>← ${T.etape(precedente.numero)}</span>${echapper(sansMarkdown(precedente.nom))}</a>` : `<a class="precedente" href="installation.html"><span>←</span>${T.avantDeCommencer}</a>`}
      ${suivante ? `<a class="suivante" href="${fichierEtape(suivante.numero)}"><span>${T.etape(suivante.numero)} →</span>${echapper(sansMarkdown(suivante.nom))}</a>` : `<a class="suivante" href="${PAGES[2][T.lang].fichier}"><span>${T.ensuite}</span>${T.menu.quotidien}</a>`}
    </nav>
  </article>
  ${sommaire ? sommaire.cote : ""}
</div>`;
}

function pageInstallation(g, besoins) {
  const cartes = g.etapes.map((e) => `<li data-etape="${e.numero}"><a href="${fichierEtape(e.numero)}"><span class="numero">${e.numero}</span><span class="nom">${echapper(sansMarkdown(e.nom))}</span></a></li>`).join("\n");
  return `<div class="conteneur doc avec-menu">
  ${sommaireEtapes(g.etapes, 0)}
  <article class="contenu">
    <header class="tete-page">
      ${fil([T.menu.installation])}
      <p class="surtitre">${T.menu.installation}</p>
      <h1>${T.avantDeCommencer}</h1>
      <p class="chapeau">${T.chapeauInstallation}</p>
    </header>
    <aside class="encadre attention"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 20h20zM12 10v4M12 17h.01"/></svg><p>${T.avantLegalite(PAGES[1][T.lang].fichier)}</p></aside>
${convertir(`## ${T.sectionBesoins}\n` + g.section(besoins))}
    ${formulaireValeurs(false)}
    <h2 id="${ancre(T.lesOnzeEtapes)}">${T.lesOnzeEtapes}</h2>
    <ol class="liste-etapes">
${cartes}
    </ol>
    <div class="boutons"><a class="bouton principal" href="${fichierEtape(1)}">${T.commencerEtape1}</a></div>
  </article>
</div>`;
}

// ------------------------------------------------------------------ Construction

if (existsSync(sortie)) rmSync(sortie, { recursive: true });
mkdirSync(join(sortie, "images", "logos"), { recursive: true });
mkdirSync(join(sortie, "en"), { recursive: true });
mkdirSync(join(sortie, "polices"), { recursive: true });

const pages = []; // { fichier, langue, cle, html }, pour réécrire ensuite les liens entre pages

function lirePageMd(fichier) {
  const md = lire(fichier);
  const [, titre] = md.match(/^#\s+(.*)$/m);
  const [, description] = md.match(/^<!--\s*description:\s*(.*?)\s*-->$/m);
  const reste = md.replace(/^#\s+.*$/m, "").replace(/^<!--.*-->$/gm, "");
  const [chapeau, ...corps] = reste.trim().split(/\n\n/);
  return { titre, description, chapeau, corps: corps.join("\n\n") };
}

// LANGUES=fr node construire-site.mjs : le français seul, pour essayer vite
const LANGUES = process.env.LANGUES ? process.env.LANGUES.split(",") : ["fr", "en"];
for (const langue of LANGUES) {
  T = TEXTES[langue];
  const g = lireGuide(langue === "fr" ? "guide.md" : "guide.en.md");
  const dossierSource = langue === "fr" ? sources : join(sources, "en");
  const ajouter = (fichier, cle, options) => pages.push({ fichier: chemin(langue, fichier), langue, cle, html: gabarit({ fichier: chemin(langue, fichier), cle, ...options }) });

  ajouter("index.html", "accueil", { titre: "", menu: "accueil", description: T.descriptionAccueil, corps: lire(join(dossierSource, "accueil.html")) });

  for (const p of PAGES) {
    const t = p[langue];
    ajouter(t.fichier, p.cle, { ...t, menu: p.menu, adapter: true, corps: pageTexte({ ...t, contenu: p.contenu(g, t.sections) }) });
  }

  for (const nom of langue === "fr" ? ["faq", "mentions-legales", "confidentialite"] : ["faq"]) {
    const { titre, description, chapeau, corps } = lirePageMd(join(dossierSource, `${nom}.md`));
    ajouter(`${nom}.html`, nom === "faq" ? "faq" : null, {
      titre, description, menu: nom === "faq" ? "faq" : "", adapter: true,
      corps: pageTexte({ titre, surtitre: nom === "faq" ? T.aide : T.informations, chapeau: enLigne(chapeau),
        contenu: nom === "faq" ? voletsFaq(corps) : convertir(corps) }),
    });
  }

  ajouter("installation.html", "installation", { titre: T.menu.installation, menu: "installation", description: T.descriptionInstallation,
    corps: pageInstallation(g, langue === "fr" ? "Ce qu'il vous faut" : "What you need") });
  for (const e of g.etapes) {
    const nom = sansMarkdown(e.nom);
    ajouter(fichierEtape(e.numero), `etape-${e.numero}`, {
      titre: `${T.etape(e.numero)} · ${nom}`, menu: "installation", adapter: true, corps: pageEtape(g, e),
      description: DESCRIPTIONS_ETAPES[langue][e.numero] ?? T.descriptionEtape(e.numero, g.etapes.length, nom),
    });
  }
}

// Toute adresse inconnue : Vercel sert 404.html (hors du plan du site, non indexée), en français et en anglais
T = TEXTES.fr;
pages.push({
  fichier: "404.html", langue: "fr",
  html: gabarit({ fichier: "404.html", titre: "Page introuvable", indexable: false,
    description: "Cette page n'existe pas, ou plus.",
    corps: `<div class="conteneur doc"><article class="contenu">
    <header class="tete-page">
      <p class="erreur-bd" aria-hidden="true">Oups !</p>
      <p class="surtitre">Erreur 404</p>
      <h1>Cette page n'existe pas</h1>
      <p class="chapeau">Le lien est peut-être ancien, ou l'adresse mal tapée. Le guide reprend depuis l'accueil, ou directement à l'installation.</p>
      <p lang="en">This page does not exist. <a href="en/index.html">Go to the English home page</a>.</p>
    </header>
    <div class="boutons"><a class="bouton principal" href="index.html">Retour à l'accueil</a><a class="bouton secondaire" href="installation.html">L'installation</a></div>
  </article></div>` }),
});

// Les liens d'une page anglaise mènent aux pages anglaises, sauf les pages légales, en français seulement
for (const page of pages.filter((p) => p.langue === "en")) {
  page.html = page.html.replace(/href="([a-z0-9-]+\.html)(#[^"]*)?"/g, (tout, f, a = "") => (SEULEMENT_FR.includes(f) ? tout : `href="en/${f}${a}"`));
}

// Les liens « #ancre » du guide pointent vers la page qui porte cette ancre, dans la même langue
let liensCasses = 0;
for (const langue of ["fr", "en"]) {
  const ancres = new Map();
  const dansLangue = pages.filter((p) => p.langue === langue);
  for (const { fichier, html } of dansLangue) for (const [, id] of html.matchAll(/\sid="([^"]+)"/g)) if (!ancres.has(id)) ancres.set(id, fichier);
  for (const page of dansLangue) {
    const ici = new Set([...page.html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
    page.html = page.html.replace(/href="#([^"]+)"/g, (tout, id) => {
      if (ici.has(id)) return tout;
      if (ancres.has(id)) return `href="${ancres.get(id)}#${id}"`;
      console.warn(`  lien cassé dans ${page.fichier} : #${id}`);
      liensCasses++;
      return tout;
    });
    // Une ancre visée dans une autre page doit exister
    for (const [, f, id] of page.html.matchAll(/href="((?:en\/)?[a-z0-9-]+\.html)#([^"]+)"/g)) {
      const cible = dansLangue.find((p) => p.fichier === f) ?? pages.find((p) => p.fichier === f);
      if (cible && !cible.html.includes(` id="${id}"`)) { console.warn(`  ancre absente dans ${page.fichier} : ${f}#${id}`); liensCasses++; }
    }
  }
}

// Le style, les scripts, la police, les images
for (const f of ["style.css", "site.js", "theme.js"]) copyFileSync(join(sources, f), join(sortie, f));
for (const f of readdirSync(join(sources, "polices"))) copyFileSync(join(sources, "polices", f), join(sortie, "polices", f));
copyFileSync(join(sources, "icone.svg"), join(sortie, "images", "icone.svg"));
for (const f of readdirSync(join(dossier, "images"))) if (f.endsWith(".svg")) copyFileSync(join(dossier, "images", f), join(sortie, "images", f));
if (existsSync(join(dossier, "images", "en"))) {
  mkdirSync(join(sortie, "images", "en"), { recursive: true });
  for (const f of readdirSync(join(dossier, "images", "en"))) copyFileSync(join(dossier, "images", "en", f), join(sortie, "images", "en", f));
}
for (const f of readdirSync(join(dossier, "images", "logos"))) if (/\.(svg|png)$/.test(f)) copyFileSync(join(dossier, "images", "logos", f), join(sortie, "images", "logos", f));
// À la racine, sous une adresse fixe : les images de partage et les icônes, que d'autres sites viennent chercher
for (const f of ["partage.png", "partage-en.png", "icone-96.png", "apple-touch-icon.png", "favicon.ico"]) {
  if (existsSync(join(sources, f))) copyFileSync(join(sources, f), join(sortie, f));
  else console.warn(`  absent de source/ : ${f}`);
}

// Adresses absolues depuis la racine : la page 404 est servie sous n'importe quelle adresse.
// Les pages perdent « .html » ; le style, les scripts et les images prennent une empreinte de leur
// contenu (?v=…), pour que les navigateurs les gardent un an sans jamais servir une vieille version.
const empreintes = new Map();
const empreinte = (fichier) => {
  if (!empreintes.has(fichier)) {
    const f = join(sortie, fichier);
    empreintes.set(fichier, existsSync(f) ? createHash("sha256").update(readFileSync(f)).digest("hex").slice(0, 10) : null);
  }
  return empreintes.get(fichier);
};
for (const page of pages) {
  page.html = page.html
    .replace(/(href|src)="(style\.css|site\.js|theme\.js|images\/[^"?#]+)"/g, (tout, attribut, f) => {
      const v = empreinte(f);
      if (!v) { console.warn(`  fichier absent dans ${page.fichier} : ${f}`); liensCasses++; return tout; }
      return `${attribut}="/${f}?v=${v}"`;
    })
    .replace(/href="(en\/)?index\.html(#[^"]*)?"/g, (_, en = "", a = "") => `href="/${en ? "en" : ""}${a}"`)
    .replace(/href="((?:en\/)?[a-z0-9-]+)\.html(#[^"]*)?"/g, (_, nom, a = "") => `href="/${nom}${a}"`);
  writeFileSync(join(sortie, page.fichier), page.html);
}

// Le plan du site, avec les versions dans l'autre langue, et robots.txt
const indexables = pages.filter((p) => p.fichier !== "404.html");
const versionsDe = (p) => (p.cle && FICHIERS[p.cle] ? FICHIERS[p.cle] : null);
writeFileSync(join(sortie, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${indexables.map((p) => {
  const v = versionsDe(p);
  const alt = v ? ["fr", "en"].map((l) => `\n    <xhtml:link rel="alternate" hreflang="${l}" href="${adresse(chemin(l, v[l]))}"/>`).join("")
    + `\n    <xhtml:link rel="alternate" hreflang="x-default" href="${adresse(v.fr)}"/>` : "";
  return `  <url>\n    <loc>${adresse(p.fichier)}</loc>${alt}\n  </url>`;
}).join("\n")}
</urlset>
`);
writeFileSync(join(sortie, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);

// Les limites des moteurs de recherche : titres de 65 caractères, descriptions de 155
for (const p of indexables) {
  const titre = p.html.match(/<title>([^<]*)<\/title>/)[1].replace(/&amp;/g, "&").replace(/&quot;/g, '"');
  const description = p.html.match(/<meta name="description" content="([^"]*)"/)[1].replace(/&amp;/g, "&").replace(/&quot;/g, '"');
  if (titre.length > 65) console.warn(`  titre trop long (${titre.length}) : ${p.fichier}`);
  if (description.length > 155) console.warn(`  description trop longue (${description.length}) : ${p.fichier}`);
}

console.log(`${pages.length} pages construites dans public/${liensCasses ? ` (${liensCasses} problème(s))` : ""}`);
