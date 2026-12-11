// Chargé avant la page : applique le thème choisi par le lecteur, sans éclair de l'autre thème.
try { const t = localStorage.getItem("debridstation-theme"); if (t === "dark" || t === "light") document.documentElement.dataset.theme = t; } catch { /* rien */ }
