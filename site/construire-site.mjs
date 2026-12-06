// Construit le site de DebridStation dans public/, à partir de guide.md et de source/.
// Usage : node construire-site.mjs   (dans ce dossier, sans aucune dépendance)
//
// guide.md est la source unique du guide : chaque section y devient une page (voir PAGES).
// source/ contient le reste : l'accueil (accueil.html), la FAQ et les mentions légales (Markdown), le style.
// Avant : node construire-schemas.mjs, si un schéma a changé.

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
const DESCRIPTION_SITE = "Le guide pour relier Radarr, Sonarr et Chaptarr à AllDebrid et Download Station : une médiathèque Plex qui se remplit toute seule, sans client BitTorrent.";

// L'adresse publique d'une page : sans « .html » (cleanUrls dans vercel.json), l'accueil en « / »
const adresse = (fichier) => `${SITE}/${fichier === "index.html" ? "" : fichier.replace(/\.html$/, "")}`;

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
      '<figure><a class="agrandir" href="$2" title="Agrandir"><img src="$2" alt="$1" loading="lazy"></a><figcaption>$1</figcaption></figure>')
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
    const etiquette = { bash: "Terminal", yaml: "docker-compose.yml" }[langue] ?? "Texte";
    const icone = langue === "bash" ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 8 4 4-4 4M12 16h7"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13H7zM14 3v5h5"/></svg>';
    return `<div class="code"><div class="code-tete"><span>${icone}${etiquette}</span><button class="copier" type="button">Copier</button></div>`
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
      const sorte = /^\*\*(Avant de commencer|Attention)/.test(texte) ? "attention" : "info";
      const icone = sorte === "attention" ? '<path d="M12 3 2 20h20zM12 10v4M12 17h.01"/>' : '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>';
      html.push(`<aside class="encadre ${sorte}"><svg viewBox="0 0 24 24" aria-hidden="true">${icone}</svg><p>${enLigne(texte)}</p></aside>`);
      continue;
    }
    // « **Résultat attendu** : … », et le bloc de code qui suit quand la phrase s'arrête sur « : »
    if (ligne.startsWith("**Résultat attendu**")) {
      const reste = ligne.replace(/^\*\*Résultat attendu\*\*\s*:?\s*/, "");
      i++;
      let code = "";
      if (!reste) {
        while (i < lignes.length && !lignes[i].trim()) i++;
        if (lignes[i]?.startsWith("```")) code = blocCode();
      }
      html.push(`<div class="attendu"><p class="attendu-titre"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>Résultat attendu</p>`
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
    cote: `<aside class="cote"><nav class="sommaire-page" aria-label="Sur cette page"><p>Sur cette page</p>${liste}</nav></aside>`,
    haut: `<details class="sommaire-mobile"><summary>Sur cette page</summary>${liste}</details>`,
  };
}

// Le fil d'Ariane : [texte, adresse], la dernière sans adresse
const fil = (...liens) => `<nav class="fil" aria-label="Fil d'Ariane"><ol><li><a href="index.html">Accueil</a></li>`
  + liens.map(([texte, href]) => `<li>${href ? `<a href="${href}">${texte}</a>` : `<span aria-current="page">${texte}</span>`}</li>`).join("")
  + "</ol></nav>";

const majuscule = (t) => t.replace(/^\p{Ll}/u, (c) => c.toUpperCase());

// Le tableau du dépannage devient une fiche par symptôme, qu'on peut filtrer
function fichesPannes(markdown) {
  const rangees = markdown.split("\n").filter((l) => l.startsWith("|")).slice(2);
  const fiches = rangees.map((r) => {
    const [symptome, cause, solution] = r.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
    return `<article class="panne"><h2>${enLigne(majuscule(symptome))}</h2><dl>`
      + `<div><dt>Cause probable</dt><dd>${enLigne(majuscule(cause))}</dd></div>`
      + `<div class="solution"><dt>Solution</dt><dd>${enLigne(majuscule(solution))}</dd></div></dl></article>`;
  });
  return `<div class="filtre-pannes"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>`
    + `<input type="search" aria-label="Filtrer les symptômes" placeholder="Un mot du symptôme ou du message : AllDebrid, NFS, 404…" data-filtre-pannes></div>`
    + `<div class="pannes">${fiches.join("")}</div>`
    + `<p class="aucune-panne" hidden>Aucun symptôme ne correspond. Le journal dit presque toujours ce qui ne va pas : voir <a href="au-quotidien.html#les-journaux">Les journaux</a>.</p>`;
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

const article = lire(join(dossier, "guide.md")).replace(/^---\n[\s\S]*?\n---\n/, "");
const sections = new Map(); // titre du « ## » → son contenu, sans la ligne de titre
for (const morceau of article.split(/\n(?=## )/).slice(1)) {
  const [premiere, ...reste] = morceau.split("\n");
  sections.set(sansMarkdown(premiere.replace(/^##\s+/, "")), reste.join("\n"));
}
const section = (titre) => {
  if (!sections.has(titre)) throw new Error(`Section absente de guide.md : « ${titre} »`);
  return sections.get(titre);
};

const ETAPES = [...sections.keys()].filter((t) => /^\d+\.\s/.test(t)).map((t) => {
  const [, numero, nom] = t.match(/^(\d+)\.\s+(.*)$/);
  return { numero: Number(numero), nom, titre: t, fichier: `etape-${numero}.html` };
});

// La description de chaque étape pour les moteurs de recherche (155 caractères au plus) :
// ce que l'on y fait, avec les mots que l'on cherche
const DESCRIPTIONS_ETAPES = {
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
};

// ------------------------------------------------------------------ Les pages

const PAGES = [
  {
    fichier: "comment-ca-marche.html", menu: "comment", titre: "Comment ça marche", surtitre: "Le principe",
    description: "Les *arr, AllDebrid et Download Station : le rôle de chacun, l'architecture, le parcours d'un téléchargement et les limites de DebridStation.",
    chapeau: "Chez moi, tout tourne sur un NAS Synology : Download Station, Plex, et une machine virtuelle Ubuntu qui héberge les *arr et DebridStation. Ce n'est pas une obligation : les *arr et DebridStation tournent sur n'importe quelle machine Linux de la maison. Seul Download Station demande un Synology.",
    contenu: () => [
      convertir("## " + "La famille \\*arr en deux minutes\n" + section("La famille *arr en deux minutes")),
      convertir("## Pourquoi passer par AllDebrid\n" + section("Pourquoi passer par AllDebrid")),
      convertir(section("Comment ça marche"), 1),
      convertir("## Limites et alternatives\n" + section("Limites et alternatives")),
      convertir("## Sous le capot\n" + section("Sous le capot").replace(/\n\*Les logos[\s\S]*$/, "")),
    ].join("\n"),
  },
  {
    fichier: "legalite.html", menu: "", titre: "Et la légalité ?", surtitre: "À lire avant d'installer",
    description: "BitTorrent, AllDebrid et les *arr sont légaux ; ce que vous téléchargez peut ne pas l'être. Ce que vous pouvez télécharger en toute légalité.",
    contenu: () => convertir(section("Et la légalité ?"), 1),
  },
  {
    fichier: "au-quotidien.html", menu: "quotidien", titre: "Au quotidien", surtitre: "Une fois installé",
    description: "La page d'état, nzb360 sur le téléphone, la base de données, les journaux, les mises à jour, les réglages et les sauvegardes de DebridStation.",
    contenu: () => convertir(section("Au quotidien"), 1),
  },
  {
    fichier: "depannage.html", menu: "depannage", titre: "Dépannage", surtitre: "Quand ça coince",
    description: "Les problèmes les plus courants avec DebridStation, les *arr, AllDebrid et Download Station, leur cause probable et leur solution.",
    chapeau: "Un symptôme, sa cause probable, et ce qu'il faut faire. Le journal de DebridStation dit presque toujours ce qui ne va pas : <code>docker compose logs debridstation</code>, dans <code>/opt/debridstation</code>.",
    contenu: () => fichesPannes(section("Dépannage")),
  },
];

// ------------------------------------------------------------------ Le gabarit

const SYMBOLES = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs>
    <linearGradient id="g-vert" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6ee7b7"/><stop offset="1" stop-color="#059669"/></linearGradient>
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

const MENU = [
  ["comment", "comment-ca-marche.html", "Comment ça marche"],
  ["installation", "installation.html", "Installation"],
  ["quotidien", "au-quotidien.html", "Au quotidien"],
  ["depannage", "depannage.html", "Dépannage"],
  ["faq", "faq.html", "FAQ"],
];

// Données structurées (schema.org), dans une balise JSON-LD
const jsonLd = (donnees) => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", ...donnees }).replace(/</g, "\\u003c")}</script>`;

function donneesStructurees(fichier, description, corps) {
  const blocs = [{ "@type": "WebSite", name: NOM, url: `${SITE}/`, description: DESCRIPTION_SITE, inLanguage: "fr-FR" }];
  if (fichier === "index.html") {
    blocs.push({
      "@type": "SoftwareApplication", name: NOM, description, url: `${SITE}/`,
      applicationCategory: "UtilitiesApplication", operatingSystem: "Linux (Docker)",
      downloadUrl: GITHUB, isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
      author: { "@type": "Person", name: "DataAIrplane" },
    });
  }
  // Le fil d'Ariane de la page, s'il y en a un
  const fil = corps.match(/<nav class="fil"[\s\S]*?<\/nav>/)?.[0];
  if (fil) {
    const elements = [...fil.matchAll(/<li>(?:<a href="([^"]+)">|<span[^>]*>)([\s\S]*?)<\/(?:a|span)><\/li>/g)];
    blocs.push({
      "@type": "BreadcrumbList",
      itemListElement: elements.map(([, href, texte], i) => ({
        "@type": "ListItem", position: i + 1, name: texte.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&"),
        item: adresse(href ?? fichier),
      })),
    });
  }
  return blocs.map(jsonLd).join("\n  ");
}

function gabarit({ fichier, titre, description, menu = "", corps, adapter = false, indexable = true }) {
  const titrePage = titre ? `${titre} · DebridStation` : "DebridStation : les *arr avec AllDebrid et Download Station";
  const url = adresse(fichier);
  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${echapper(titrePage)}</title>
  <meta name="description" content="${echapper(description)}">
  ${indexable ? `<link rel="canonical" href="${url}">` : '<meta name="robots" content="noindex">'}
  <meta name="google-site-verification" content="k-k_NhIn2D2X0RGjRYRgeUNdsvxiJjtof-_IETWcWyE">
  <meta name="theme-color" content="#080d1a">
  <link rel="icon" href="images/icone.svg" type="image/svg+xml">
  <link rel="icon" href="/icone-96.png" sizes="96x96" type="image/png">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="stylesheet" href="style.css">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${NOM}">
  <meta property="og:locale" content="fr_FR">
  <meta property="og:title" content="${echapper(titrePage)}">
  <meta property="og:description" content="${echapper(description)}">
  ${indexable ? `<meta property="og:url" content="${url}">` : ""}
  <meta property="og:image" content="${SITE}/partage.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${NOM} : les *arr, AllDebrid, Download Station et Plex">
  <meta name="twitter:card" content="summary_large_image">
  ${indexable ? donneesStructurees(fichier, description, corps) : ""}
</head>
<body${adapter ? ' data-adapter=""' : ""}>
${SYMBOLES}

<header class="barre">
  <div class="conteneur">
    <a class="marque" href="index.html"><svg aria-hidden="true"><use href="#i-debridstation"/></svg>DebridStation</a>
    <button class="bouton-menu" type="button" aria-expanded="false" aria-controls="menu" aria-label="Ouvrir le menu">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
    </button>
    <nav class="menu" id="menu" aria-label="Menu principal">
${MENU.map(([cle, href, nom]) => `      <a href="${href}"${cle === menu ? ' aria-current="page"' : ""}>${nom}</a>`).join("\n")}
      <a class="github" href="${GITHUB}"><svg aria-hidden="true"><use href="#i-github"/></svg>GitHub</a>
    </nav>
  </div>
  ${titre ? '<div class="lecture" aria-hidden="true"><div data-lecture></div></div>' : ""}
</header>

<main>
${corps}
</main>

<button class="haut" type="button" aria-label="Revenir en haut de la page" data-haut>
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/></svg>
</button>

<dialog class="visionneuse" aria-label="Schéma agrandi">
  <form method="dialog"><button class="fermer" aria-label="Fermer">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
  </button></form>
  <figure><img alt=""><figcaption></figcaption></figure>
  <a class="ouvrir" href="" target="_blank" rel="noopener">Ouvrir l'image seule ↗</a>
</dialog>

<footer class="pied">
  <div class="conteneur">
    <p>DebridStation est un projet gratuit et indépendant, sans lien avec AllDebrid, Synology, Plex ni les projets *arr. Les logos restent la propriété de leurs détenteurs.</p>
    <nav aria-label="Pied de page">
      <a href="faq.html">FAQ</a>
      <a href="legalite.html">Légalité</a>
      <a href="mentions-legales.html">Mentions légales</a>
      <a href="confidentialite.html">Confidentialité</a>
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

function sommaireEtapes(actuelle) {
  return `<aside class="etapes-menu" aria-label="Les étapes de l'installation">
    <details open>
      <summary>Installation <span class="compte-fait" data-compte></span></summary>
      <div class="progression" aria-hidden="true"><div data-barre></div></div>
      <ol>
        <li${actuelle === 0 ? ' class="actuelle"' : ""}><a href="installation.html"${actuelle === 0 ? ' aria-current="page"' : ""}><span class="numero">·</span>Avant de commencer</a></li>
${ETAPES.map((e) => `        <li data-etape="${e.numero}"${e.numero === actuelle ? ' class="actuelle"' : ""}><a href="${e.fichier}"${e.numero === actuelle ? ' aria-current="page"' : ""}><span class="numero">${e.numero}</span>${echapper(sansMarkdown(e.nom))}</a></li>`).join("\n")}
      </ol>
    </details>
    ${formulaireValeurs(true)}
  </aside>`;
}

function formulaireValeurs(compact) {
  return `<form class="valeurs${compact ? " compact" : ""}" data-valeurs autocomplete="off">
      <p class="valeurs-titre">Vos adresses</p>
      ${compact ? "" : `<p class="valeurs-aide">Les commandes du guide utilisent des adresses d'exemple. Indiquez les vôtres : toutes les commandes s'y adaptent, sur toutes les pages. Elles restent dans votre navigateur, rien n'est envoyé.</p>`}
      <label>NAS <input name="nas" inputmode="decimal" placeholder="192.168.1.10" pattern="\\d{1,3}(\\.\\d{1,3}){3}"></label>
      <label>VM <input name="vm" inputmode="decimal" placeholder="192.168.1.20" pattern="\\d{1,3}(\\.\\d{1,3}){3}"></label>
      <p class="valeurs-etat" data-valeurs-etat aria-live="polite"></p>
    </form>`;
}

function pageEtape(etape) {
  const precedente = ETAPES.find((e) => e.numero === etape.numero - 1);
  const suivante = ETAPES.find((e) => e.numero === etape.numero + 1);
  const contenu = convertir(section(etape.titre), 1);
  const sommaire = sommairePage(contenu);
  return `<div class="conteneur doc avec-menu${sommaire ? " avec-sommaire" : ""}">
  ${sommaireEtapes(etape.numero)}
  <article class="contenu">
    <header class="tete-page tete-etape">
      ${fil(["Installation", "installation.html"], [`Étape ${etape.numero}`])}
      <div class="etape-titre">
        <span class="grand-numero" aria-hidden="true">${etape.numero}</span>
        <div>
          <p class="surtitre">Étape ${etape.numero} sur ${ETAPES.length}</p>
          <h1 id="${ancre(etape.titre)}">${enLigne(etape.nom)}</h1>
        </div>
      </div>
      <ol class="segments" aria-hidden="true">${ETAPES.map((e) => `<li data-etape="${e.numero}"${e.numero === etape.numero ? ' class="actuelle"' : ""}></li>`).join("")}</ol>
    </header>
    ${sommaire ? sommaire.haut : ""}
${contenu}
    <div class="fin-etape">
      <button class="bouton secondaire" type="button" data-terminer="${etape.numero}">Marquer cette étape comme terminée</button>
    </div>
    <nav class="suite-precedent" aria-label="Étapes voisines">
      ${precedente ? `<a class="precedente" href="${precedente.fichier}"><span>← Étape ${precedente.numero}</span>${echapper(sansMarkdown(precedente.nom))}</a>` : `<a class="precedente" href="installation.html"><span>←</span>Avant de commencer</a>`}
      ${suivante ? `<a class="suivante" href="${suivante.fichier}"><span>Étape ${suivante.numero} →</span>${echapper(sansMarkdown(suivante.nom))}</a>` : `<a class="suivante" href="au-quotidien.html"><span>Ensuite →</span>Au quotidien</a>`}
    </nav>
  </article>
  ${sommaire ? sommaire.cote : ""}
</div>`;
}

function pageInstallation() {
  const cartes = ETAPES.map((e) => `<li data-etape="${e.numero}"><a href="${e.fichier}"><span class="numero">${e.numero}</span><span class="nom">${echapper(sansMarkdown(e.nom))}</span></a></li>`).join("\n");
  return `<div class="conteneur doc avec-menu">
  ${sommaireEtapes(0)}
  <article class="contenu">
    <header class="tete-page">
      ${fil(["Installation"])}
      <p class="surtitre">Installation</p>
      <h1>Avant de commencer</h1>
      <p class="chapeau">Onze étapes, de la machine virtuelle vide au premier téléchargement importé dans la médiathèque, avec chaque commande, chaque réglage et ce qu'il doit afficher. Comptez une après-midi. Votre progression est retenue par votre navigateur : vous pouvez reprendre plus tard.</p>
    </header>
    <aside class="encadre attention"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 20h20zM12 10v4M12 17h.01"/></svg><p><strong>Avant d'aller plus loin</strong>, lisez la page <a href="legalite.html">Et la légalité ?</a> : cet outil sert à automatiser des téléchargements légaux.</p></aside>
${convertir("## Ce qu'il vous faut\n" + section("Ce qu'il vous faut"))}
    ${formulaireValeurs(false)}
    <h2 id="les-etapes">Les onze étapes</h2>
    <ol class="liste-etapes">
${cartes}
    </ol>
    <div class="boutons"><a class="bouton principal" href="${ETAPES[0].fichier}">Commencer par l'étape 1 →</a></div>
  </article>
</div>`;
}

// ------------------------------------------------------------------ Construction

if (existsSync(sortie)) rmSync(sortie, { recursive: true });
mkdirSync(join(sortie, "images", "logos"), { recursive: true });

const pages = []; // { fichier, html }, pour réécrire ensuite les liens entre pages

pages.push({
  fichier: "index.html",
  html: gabarit({
    fichier: "index.html",
    titre: "",
    description: "Radarr, Sonarr et Chaptarr cherchent, AllDebrid télécharge, Download Station rapatrie sur le NAS : votre médiathèque Plex se remplit toute seule.",
    corps: lire(join(sources, "accueil.html")),
  }),
});

for (const p of PAGES) {
  pages.push({ fichier: p.fichier, html: gabarit({ ...p, corps: pageTexte({ ...p, contenu: p.contenu() }), adapter: true }) });
}

for (const p of ["faq", "mentions-legales", "confidentialite"]) {
  const md = lire(join(sources, `${p}.md`));
  const [, titre] = md.match(/^#\s+(.*)$/m);
  const [, description] = md.match(/^<!--\s*description:\s*(.*?)\s*-->$/m);
  const reste = md.replace(/^#\s+.*$/m, "").replace(/^<!--.*-->$/gm, "");
  const [chapeau, ...corps] = reste.trim().split(/\n\n/);
  pages.push({
    fichier: `${p}.html`,
    html: gabarit({ fichier: `${p}.html`, titre, description, menu: p === "faq" ? "faq" : "", adapter: true,
      corps: pageTexte({ titre, surtitre: p === "faq" ? "Aide" : "Informations", chapeau: enLigne(chapeau),
        contenu: p === "faq" ? voletsFaq(corps.join("\n\n")) : convertir(corps.join("\n\n")) }) }),
  });
}

pages.push({
  fichier: "installation.html",
  html: gabarit({ fichier: "installation.html", titre: "Installation", menu: "installation", corps: pageInstallation(),
    description: "Installer DebridStation, les *arr et Download Station en onze étapes : ce qu'il vous faut avant de commencer." }),
});
for (const e of ETAPES) {
  pages.push({
    fichier: e.fichier,
    html: gabarit({ fichier: e.fichier, titre: `Étape ${e.numero} · ${sansMarkdown(e.nom)}`, menu: "installation", corps: pageEtape(e), adapter: true,
      description: DESCRIPTIONS_ETAPES[e.numero] ?? `Installation de DebridStation, étape ${e.numero} sur ${ETAPES.length} : ${sansMarkdown(e.nom)}.` }),
  });
}

// Toute adresse inconnue : Vercel sert 404.html (hors du plan du site, non indexée)
pages.push({
  fichier: "404.html",
  html: gabarit({ fichier: "404.html", titre: "Page introuvable", indexable: false,
    description: "Cette page n'existe pas, ou plus.",
    corps: `<div class="conteneur doc"><article class="contenu">
    <header class="tete-page">
      <p class="surtitre">Erreur 404</p>
      <h1>Cette page n'existe pas</h1>
      <p class="chapeau">Le lien est peut-être ancien, ou l'adresse mal tapée. Le guide reprend depuis l'accueil, ou directement à l'installation.</p>
    </header>
    <div class="boutons"><a class="bouton principal" href="index.html">Retour à l'accueil</a><a class="bouton secondaire" href="installation.html">L'installation</a></div>
  </article></div>` }),
});

// Les liens « #ancre » du guide pointent maintenant vers la page qui porte cette ancre
const ancres = new Map();
for (const { fichier, html } of pages) {
  for (const [, id] of html.matchAll(/\sid="([^"]+)"/g)) if (!ancres.has(id)) ancres.set(id, fichier);
}
let liensCasses = 0;
for (const page of pages) {
  const ici = new Set([...page.html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  page.html = page.html.replace(/href="#([^"]+)"/g, (tout, id) => {
    if (ici.has(id)) return tout;
    if (ancres.has(id)) return `href="${ancres.get(id)}#${id}"`;
    console.warn(`  lien cassé dans ${page.fichier} : #${id}`);
    liensCasses++;
    return tout;
  });
}

// Le style, le script, les images
copyFileSync(join(sources, "style.css"), join(sortie, "style.css"));
copyFileSync(join(sources, "site.js"), join(sortie, "site.js"));
copyFileSync(join(sources, "icone.svg"), join(sortie, "images", "icone.svg"));
for (const f of readdirSync(join(dossier, "images"))) if (f.endsWith(".svg")) copyFileSync(join(dossier, "images", f), join(sortie, "images", f));
for (const f of readdirSync(join(dossier, "images", "logos"))) if (/\.(svg|png)$/.test(f)) copyFileSync(join(dossier, "images", "logos", f), join(sortie, "images", "logos", f));
// À la racine, sous une adresse fixe : l'image de partage et les icônes, que d'autres sites viennent chercher
for (const f of ["partage.png", "icone-96.png", "apple-touch-icon.png", "favicon.ico"]) {
  if (existsSync(join(sources, f))) copyFileSync(join(sources, f), join(sortie, f));
  else console.warn(`  absent de source/ : ${f}`);
}

// Adresses absolues depuis la racine : la page 404 est servie sous n'importe quelle adresse.
// Les pages perdent « .html » ; le style, le script et les images prennent une empreinte de leur
// contenu (?v=…), pour que les navigateurs les gardent un an sans jamais servir une vieille version.
const empreintes = new Map();
const empreinte = (chemin) => {
  if (!empreintes.has(chemin)) {
    const f = join(sortie, chemin);
    empreintes.set(chemin, existsSync(f) ? createHash("sha256").update(readFileSync(f)).digest("hex").slice(0, 10) : null);
  }
  return empreintes.get(chemin);
};
for (const page of pages) {
  page.html = page.html
    .replace(/(href|src)="(style\.css|site\.js|images\/[^"?#]+)"/g, (tout, attribut, chemin) => {
      const v = empreinte(chemin);
      if (!v) { console.warn(`  fichier absent dans ${page.fichier} : ${chemin}`); return tout; }
      return `${attribut}="/${chemin}?v=${v}"`;
    })
    .replace(/href="index\.html(#[^"]*)?"/g, (_, a = "") => `href="/${a}"`)
    .replace(/href="([a-z0-9-]+)\.html(#[^"]*)?"/g, (_, nom, a = "") => `href="/${nom}${a}"`);
  writeFileSync(join(sortie, page.fichier), page.html);
}

// Le plan du site et robots.txt
const indexables = pages.filter((p) => p.fichier !== "404.html");
writeFileSync(join(sortie, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${indexables.map((p) => `  <url><loc>${adresse(p.fichier)}</loc></url>`).join("\n")}
</urlset>
`);
writeFileSync(join(sortie, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);

console.log(`${pages.length} pages construites dans public/${liensCasses ? ` (${liensCasses} lien(s) cassé(s))` : ""}`);
