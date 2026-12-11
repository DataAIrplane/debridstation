// Construit les schémas du site, en français (images/) et en anglais (images/en/) : node construire-schemas.mjs
//
// Les sources sont dans schemas/*.svg. Elles utilisent quatre raccourcis, remplacés ici :
//   <!--COMMUN-->                          les définitions communes (schemas/_commun.svg)
//   /*POLICE*/                             la police des titres (source/polices), intégrée au fichier
//   <carte x y w h icone titre sous sous2 port classe/>   une carte avec son logo
//   <tuile nom x y taille/>                un logo seul, sur une tuile claire
// Les logos et la police sont intégrés dans le fichier : un SVG affiché comme image
// dans une page ne peut pas aller chercher d'autres fichiers.
// Les textes anglais sont dans schemas/_anglais.mjs.

import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { MOTIFS, COMMUN, PAR_SCHEMA } from "./schemas/_anglais.mjs";

const dossier = dirname(fileURLToPath(import.meta.url));
const logos = join(dossier, "images", "logos");
const police = readFileSync(join(dossier, "source", "polices", "bangers-v5.woff2")).toString("base64");
const commun = readFileSync(join(dossier, "schemas", "_commun.svg"), "utf8")
  .replace("/*POLICE*/", `@font-face { font-family: Bangers; src: url(data:font/woff2;base64,${police}) format("woff2"); }`);
const cache = {};

function donneesLogo(nom) {
  if (cache[nom]) return cache[nom];
  for (const [ext, type] of [["svg", "image/svg+xml"], ["png", "image/png"]]) {
    const fichier = join(logos, `${nom}.${ext}`);
    if (existsSync(fichier)) return (cache[nom] = `data:${type};base64,${readFileSync(fichier).toString("base64")}`);
  }
  throw new Error(`logo introuvable : ${nom}`);
}

const attributs = (texte) => Object.fromEntries([...texte.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));

function tuile(nom, x, y, taille) {
  if (nom.startsWith("#")) return `<use href="${nom}" x="${x}" y="${y}" width="${taille}" height="${taille}"/>`;
  const marge = Math.round(taille * 0.14);
  return `<rect x="${x}" y="${y}" width="${taille}" height="${taille}" rx="${Math.round(taille / 4)}" fill="#f8fafc" stroke="#0b0a08" stroke-width="2"/>`
    + `<image href="${donneesLogo(nom)}" x="${x + marge}" y="${y + marge}" width="${taille - 2 * marge}" height="${taille - 2 * marge}" preserveAspectRatio="xMidYMid meet"/>`;
}

function carte(a) {
  const x = +a.x, y = +a.y, w = +a.w, h = +a.h, cy = y + h / 2;
  const taille = h >= 64 ? 44 : 36;
  const tx = x + 16 + taille + 14;
  const lignes = [];
  const sous = a.port ? `<tspan class="port">${a.port}</tspan>${a.sous ? `<tspan> · ${a.sous}</tspan>` : ""}` : a.sous;
  if (a.sous2) {
    lignes.push(`<text x="${tx}" y="${cy - 12}" class="n">${a.titre}</text>`, `<text x="${tx}" y="${cy + 7}" class="s">${sous}</text>`, `<text x="${tx}" y="${cy + 24}" class="s">${a.sous2}</text>`);
  } else if (sous) {
    lignes.push(`<text x="${tx}" y="${cy - 3}" class="n">${a.titre}</text>`, `<text x="${tx}" y="${cy + 16}" class="s">${sous}</text>`);
  } else {
    lignes.push(`<text x="${tx}" y="${cy + 6}" class="n">${a.titre}</text>`);
  }
  const accent = a.classe ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" class="accent ${a.classe}"/>` : "";
  return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" class="carte" filter="url(#ombre)"/>${accent}`
    + tuile(a.icone, x + 16, Math.round(cy - taille / 2), taille) + lignes.join("") + "</g>";
}

const echapperMotif = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Remplace chaque texte entier (contenu d'une balise, valeur d'un attribut) par sa traduction
function traduire(svg, nom) {
  let t = svg;
  const paires = [...(PAR_SCHEMA[nom] ?? []), ...(nom === "page-etat.svg" ? [] : COMMUN)];
  if (nom !== "page-etat.svg") for (const [motif, remplacement] of MOTIFS) t = t.replace(motif, remplacement);
  for (const [fr, en] of paires) {
    const m = echapperMotif(fr);
    t = t.replace(new RegExp(`>(\\s*)${m}(\\s*)<`, "g"), `>$1${en}$2<`).replace(new RegExp(`="${m}"`, "g"), `="${en}"`);
  }
  // Ce qui reste avec un accent n'a sans doute pas été traduit
  const restes = [...t.replace(/<style[\s\S]*?<\/style>/g, "").matchAll(/>([^<>]*[àâçéèêëîïôûùœ][^<>]*)</gi)].map((r) => r[1].trim());
  if (restes.length && nom !== "page-etat.svg") console.warn(`  ${nom} (en), peut-être pas traduit : ${restes.join(" | ")}`);
  return t;
}

const construire = (source) => source
  .replace("<!--COMMUN-->", commun)
  .replace(/<carte\s+([^>]*?)\/>/g, (_, t) => carte(attributs(t)))
  .replace(/<tuile\s+([^>]*?)\/>/g, (_, t) => { const a = attributs(t); return tuile(a.nom, +a.x, +a.y, +a.taille); });

mkdirSync(join(dossier, "images", "en"), { recursive: true });
for (const nom of readdirSync(join(dossier, "schemas")).filter((f) => f.endsWith(".svg") && !f.startsWith("_"))) {
  const source = readFileSync(join(dossier, "schemas", nom), "utf8");
  const fr = construire(source);
  const en = construire(traduire(source, nom));
  writeFileSync(join(dossier, "images", nom), fr);
  writeFileSync(join(dossier, "images", "en", nom), en);
  console.log(`images/${nom} : ${Math.round(Buffer.byteLength(fr) / 1024)} Ko`);
}
