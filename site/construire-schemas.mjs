// Construit les schémas du site : node construire-schemas.mjs
//
// Les sources sont dans schemas/*.svg. Elles utilisent trois raccourcis, remplacés ici :
//   <!--COMMUN-->                          les définitions communes (schemas/_commun.svg)
//   <carte x y w h icone titre sous sous2 port classe/>   une carte avec son logo
//   <tuile nom x y taille/>                un logo seul, sur une tuile claire
// Les logos (images/logos) sont intégrés dans le fichier : un SVG affiché comme image
// dans une page ne peut pas aller chercher d'autres fichiers.

import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dossier = dirname(fileURLToPath(import.meta.url));
const logos = join(dossier, "images", "logos");
const commun = readFileSync(join(dossier, "schemas", "_commun.svg"), "utf8");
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
  return `<rect x="${x}" y="${y}" width="${taille}" height="${taille}" rx="${Math.round(taille / 4)}" fill="#f8fafc"/>`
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

for (const nom of readdirSync(join(dossier, "schemas")).filter((f) => f.endsWith(".svg") && !f.startsWith("_"))) {
  let svg = readFileSync(join(dossier, "schemas", nom), "utf8")
    .replace("<!--COMMUN-->", commun)
    .replace(/<carte\s+([^>]*?)\/>/g, (_, t) => carte(attributs(t)))
    .replace(/<tuile\s+([^>]*?)\/>/g, (_, t) => { const a = attributs(t); return tuile(a.nom, +a.x, +a.y, +a.taille); });
  writeFileSync(join(dossier, "images", nom), svg);
  console.log(`images/${nom} : ${Math.round(Buffer.byteLength(svg) / 1024)} Ko`);
}
