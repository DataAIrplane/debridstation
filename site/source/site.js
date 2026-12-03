// Le seul script du site : menu sur téléphone, boutons « Copier », adresses du lecteur et progression.
// Tout ce qui est retenu reste dans le navigateur (localStorage) : rien n'est envoyé.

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
  boutonMenu.setAttribute("aria-label", ouvert ? "Fermer le menu" : "Ouvrir le menu");
});

// ---------------------------------------------------------------- Copier une commande
document.querySelectorAll(".copier").forEach((bouton) => bouton.addEventListener("click", async () => {
  const texte = bouton.closest(".code").querySelector("pre").textContent;
  try {
    await navigator.clipboard.writeText(texte);
    bouton.textContent = "Copié";
  } catch {
    bouton.textContent = "Sélectionnez le texte";
  }
  setTimeout(() => (bouton.textContent = "Copier"), 1600);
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
    etat.textContent = perso ? "Les commandes utilisent vos adresses." : "Les commandes utilisent les adresses d'exemple.";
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
    bouton.textContent = fait ? "✓ Étape terminée (annuler)" : "Marquer cette étape comme terminée";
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
