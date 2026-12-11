// Le script du site : menu sur téléphone, thème, boutons « Copier », adresses du lecteur et progression.
// Tout ce qui est retenu reste dans le navigateur (localStorage) : rien n'est envoyé.

// Les textes, dans la langue de la page
const TEXTES = {
  fr: {
    copie: "Copié", selectionner: "Sélectionnez le texte", copier: "Copier",
    vosAdresses: "Les commandes utilisent vos adresses.", exemples: "Les commandes utilisent les adresses d'exemple.",
    terminee: "✓ Étape terminée (annuler)", marquer: "Marquer cette étape comme terminée",
  },
  en: {
    copie: "Copied", selectionner: "Select the text", copier: "Copy",
    vosAdresses: "The commands use your addresses.", exemples: "The commands use the example addresses.",
    terminee: "✓ Step done (undo)", marquer: "Mark this step as done",
  },
};
const T = TEXTES[document.documentElement.lang] || TEXTES.fr;

const memoire = {
  lire(cle, defaut) {
    try { return JSON.parse(localStorage.getItem(cle)) ?? defaut; } catch { return defaut; }
  },
  ecrire(cle, valeur) {
    try { localStorage.setItem(cle, JSON.stringify(valeur)); } catch { /* navigation privée : tant pis */ }
  },
};

// ---------------------------------------------------------------- Menu sur téléphone
const boutonMenu = document.querySelector(".bouton-menu");
const menu = document.getElementById("menu");
boutonMenu?.addEventListener("click", () => {
  const ouvert = menu.classList.toggle("ouvert");
  boutonMenu.setAttribute("aria-expanded", ouvert);
  boutonMenu.setAttribute("aria-label", ouvert ? boutonMenu.dataset.fermer : boutonMenu.dataset.ouvrir);
});

// ---------------------------------------------------------------- Thème clair ou sombre
// Par défaut, celui du système ; un clic l'inverse et le retient (theme.js l'applique avant l'affichage)
document.querySelector("[data-theme-bouton]")?.addEventListener("click", () => {
  const racine = document.documentElement;
  const actuel = racine.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  const nouveau = actuel === "dark" ? "light" : "dark";
  racine.dataset.theme = nouveau;
  try { localStorage.setItem("debridstation-theme", nouveau); } catch { /* navigation privée */ }
});

// ---------------------------------------------------------------- Copier une commande
document.querySelectorAll(".copier").forEach((bouton) => bouton.addEventListener("click", async () => {
  const texte = bouton.closest(".code").querySelector("pre").textContent;
  try {
    await navigator.clipboard.writeText(texte);
    bouton.textContent = T.copie;
  } catch {
    bouton.textContent = T.selectionner;
  }
  setTimeout(() => (bouton.textContent = T.copier), 1600);
}));

// ---------------------------------------------------------------- Vos adresses
// Le guide utilise 192.168.1.10 (NAS), 192.168.1.20 (VM) et le réseau 192.168.1.0/24.
const EXEMPLES = { nas: "192.168.1.10", vm: "192.168.1.20" };
const ipValide = (t) => /^(\d{1,3})(\.\d{1,3}){3}$/.test(t) && t.split(".").every((n) => Number(n) <= 255);

function adapter() {
  if (!document.body.hasAttribute("data-adapter")) return;
  const v = memoire.lire("debridstation-adresses", {});
  const nas = ipValide(v.nas || "") ? v.nas : EXEMPLES.nas;
  const vm = ipValide(v.vm || "") ? v.vm : EXEMPLES.vm;
  const reseau = vm.split(".").slice(0, 3).join(".") + ".0/24";
  document.querySelectorAll(".contenu code").forEach((code) => {
    if (code.children.length) return;
    if (code.dataset.original === undefined) code.dataset.original = code.textContent;
    const original = code.dataset.original;
    const adapte = original
      .replace(/192\.168\.1\.0\/24/g, reseau)
      .replace(/192\.168\.1\.10(?!\d)/g, nas)
      .replace(/192\.168\.1\.20(?!\d)/g, vm);
    code.textContent = adapte;
    code.classList.toggle("adapte", adapte !== original);
  });
}

document.querySelectorAll("[data-valeurs]").forEach((formulaire) => {
  const etat = formulaire.querySelector("[data-valeurs-etat]");
  const afficher = () => {
    const v = memoire.lire("debridstation-adresses", {});
    for (const champ of ["nas", "vm"]) {
      const entree = formulaire.elements[champ];
      if (document.activeElement !== entree) entree.value = v[champ] || "";
    }
    const perso = ipValide(v.nas || "") || ipValide(v.vm || "");
    etat.textContent = perso ? T.vosAdresses : T.exemples;
  };
  formulaire.addEventListener("input", () => {
    const v = { nas: formulaire.elements.nas.value.trim(), vm: formulaire.elements.vm.value.trim() };
    memoire.ecrire("debridstation-adresses", v);
    document.querySelectorAll("[data-valeurs]").forEach((f) => f !== formulaire && f.dispatchEvent(new Event("rafraichir")));
    afficher();
    adapter();
  });
  formulaire.addEventListener("rafraichir", afficher);
  formulaire.addEventListener("submit", (e) => e.preventDefault());
  afficher();
});
adapter();

// ---------------------------------------------------------------- Progression de l'installation
function progression() {
  const faites = new Set(memoire.lire("debridstation-etapes", []));
  const total = document.querySelectorAll(".etapes-menu li[data-etape]").length;
  document.querySelectorAll("li[data-etape]").forEach((li) => li.classList.toggle("faite", faites.has(Number(li.dataset.etape))));
  document.querySelectorAll("[data-barre]").forEach((barre) => (barre.style.width = total ? `${(faites.size / total) * 100}%` : "0"));
  document.querySelectorAll("[data-compte]").forEach((c) => (c.textContent = faites.size ? `${faites.size} / ${total}` : ""));
  document.querySelectorAll("[data-terminer]").forEach((bouton) => {
    const fait = faites.has(Number(bouton.dataset.terminer));
    bouton.textContent = fait ? T.terminee : T.marquer;
    bouton.classList.toggle("faite", fait);
  });
}
document.querySelectorAll("[data-terminer]").forEach((bouton) => bouton.addEventListener("click", () => {
  const numero = Number(bouton.dataset.terminer);
  const faites = new Set(memoire.lire("debridstation-etapes", []));
  faites.has(numero) ? faites.delete(numero) : faites.add(numero);
  memoire.ecrire("debridstation-etapes", [...faites]);
  progression();
}));
progression();

// Sur téléphone, la liste des étapes est repliée au départ
if (matchMedia("(max-width: 960px)").matches) document.querySelectorAll(".etapes-menu details").forEach((d) => d.removeAttribute("open"));

// ---------------------------------------------------------------- Agrandir un schéma
const visionneuse = document.querySelector(".visionneuse");
document.querySelectorAll(".agrandir").forEach((lien) => lien.addEventListener("click", (e) => {
  if (!visionneuse?.showModal) return; // navigateur trop ancien : le lien ouvre l'image
  e.preventDefault();
  const image = lien.querySelector("img");
  visionneuse.querySelector("img").src = lien.href;
  visionneuse.querySelector("img").alt = image?.alt || "";
  visionneuse.querySelector("figcaption").textContent = lien.closest("figure")?.querySelector("figcaption")?.textContent || "";
  visionneuse.querySelector(".ouvrir").href = lien.href;
  visionneuse.showModal();
}));
// Un clic à côté du schéma ferme la fenêtre
visionneuse?.addEventListener("click", (e) => { if (e.target === visionneuse) visionneuse.close(); });

// ---------------------------------------------------------------- Lecture, retour en haut
const barreLecture = document.querySelector("[data-lecture]");
const boutonHaut = document.querySelector("[data-haut]");
function defilement() {
  const max = document.documentElement.scrollHeight - innerHeight;
  if (barreLecture) barreLecture.style.width = max > 0 ? `${Math.min(100, (scrollY / max) * 100)}%` : "0";
  boutonHaut?.classList.toggle("visible", scrollY > 700);
}
addEventListener("scroll", defilement, { passive: true });
defilement();
boutonHaut?.addEventListener("click", () => scrollTo({ top: 0 }));

// ---------------------------------------------------------------- Sommaire : la partie en cours de lecture
const liensSommaire = [...document.querySelectorAll(".sommaire-page a")];
if (liensSommaire.length) {
  const titres = liensSommaire.map((a) => document.getElementById(decodeURIComponent(a.hash.slice(1)))).filter(Boolean);
  const marquer = () => {
    // La dernière partie dont le titre est dans le premier tiers de l'écran
    let actuel = titres[0];
    for (const t of titres) if (t.getBoundingClientRect().top < Math.max(160, innerHeight * .33)) actuel = t;
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) actuel = titres[titres.length - 1];
    liensSommaire.forEach((a) => a.classList.toggle("active", a.hash === `#${actuel.id}`));
  };
  addEventListener("scroll", marquer, { passive: true });
  marquer();
}
// Sur téléphone, choisir une partie referme le sommaire
document.querySelectorAll(".sommaire-mobile a").forEach((a) => a.addEventListener("click", () => a.closest("details").removeAttribute("open")));

// ---------------------------------------------------------------- FAQ : ouvrir la question visée par l'adresse
function ouvrirQuestion() {
  const cible = location.hash ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
  if (cible?.matches("details.question")) { cible.open = true; cible.scrollIntoView(); }
}
addEventListener("hashchange", ouvrirQuestion);
ouvrirQuestion();

// ---------------------------------------------------------------- Dépannage : filtrer les symptômes
const sansAccents = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
document.querySelectorAll("[data-filtre-pannes]").forEach((champ) => champ.addEventListener("input", () => {
  const mots = sansAccents(champ.value).split(/\s+/).filter(Boolean);
  let visibles = 0;
  document.querySelectorAll(".panne").forEach((panne) => {
    const texte = sansAccents(panne.textContent);
    const garde = mots.every((m) => texte.includes(m));
    panne.hidden = !garde;
    visibles += garde;
  });
  document.querySelector(".aucune-panne").hidden = visibles > 0;
}));
