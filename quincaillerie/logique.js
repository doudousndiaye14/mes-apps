/* Calculs de l'application, sans affichage ni stockage.
   L'argent est en francs CFA entiers. Les quantités sont gardées dans l'unité de base du produit. */
(function (root) {
  'use strict';
  const L = {};

  L.id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  L.arrondiQte = (n) => Math.round((n + Number.EPSILON) * 1000) / 1000;

  // Accepte « 1 500 », « 2,5 » ou « 2.5 ». Renvoie NaN si ce n'est pas un nombre.
  L.nombre = (v) => {
    if (typeof v === 'number') return v;
    const s = String(v == null ? '' : v).replace(/[\s\u00a0\u202f]/g, '').replace(',', '.');
    return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
  };

  L.argent = (n) => Math.round(n).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, '\u00a0') + '\u00a0F';
  L.qte = (n) => L.arrondiQte(n).toLocaleString('fr-FR', { maximumFractionDigits: 3 }).replace(/[\u202f]/g, '\u00a0');

  L.pluriel = (mot, n) => {
    if (Math.abs(n) < 2) return mot;
    const [un, ...reste] = mot.split(' ');
    if (un.length <= 2 || /[sxz]$/.test(un)) return mot;
    return [un + (/(eau|eu)$/.test(un) ? 'x' : 's'), ...reste].join(' ');
  };
  L.qteUnite = (n, unite) => L.qte(n) + '\u00a0' + L.pluriel(unite, n);

  // « 79 kg » donne « 3 cartons + 4 kg » si le carton contient 25 kg.
  L.detailStock = (p) => {
    const grande = p.unites.filter((u) => u.facteur > 1).sort((a, b) => b.facteur - a.facteur)[0];
    if (!grande || p.stock < grande.facteur) return '';
    const n = Math.floor(L.arrondiQte(p.stock / grande.facteur));
    const reste = L.arrondiQte(p.stock - n * grande.facteur);
    return L.qteUnite(n, grande.nom) + (reste ? ' + ' + L.qteUnite(reste, p.unites[0].nom) : '');
  };

  L.etat = (p) => (p.stock <= 0 ? 'rupture' : p.stock <= p.seuil ? 'bas' : 'ok');

  // Coût moyen pondéré après une livraison.
  L.coutMoyen = (stock, cout, qte, coutAchat) =>
    stock <= 0 || !(cout > 0) ? coutAchat : (stock * cout + qte * coutAchat) / (stock + qte);

  // Prix payé au dernier achat, par unité de base. Les produits créés avant cette fonction n'ont que le coût moyen.
  L.dernierCout = (p) => (Number.isFinite(p.dernierCout) ? p.dernierCout : p.cout);
  // Nouveau prix de vente qui garde la même marge en pourcentage, arrondi au-dessus (5 F, ou 50 F à partir de 500 F).
  L.prixConseille = (prix, ancienCout, nouveauCout) => {
    if (!(prix > 0) || !(ancienCout > 0) || !(nouveauCout > 0)) return prix;
    const brut = L.arrondiQte((prix * nouveauCout) / ancienCout), pas = brut < 500 ? 5 : 50;
    return Math.ceil(brut / pas) * pas;
  };

  L.prixUnite = (u, tarif) => (tarif === 'gros' && u.gros > 0 ? u.gros : u.prix);
  L.totalLigne = (l) => Math.round(l.qte * l.prix);
  L.sousTotal = (lignes) => lignes.reduce((s, l) => s + L.totalLigne(l), 0);

  // Sommes qu'un client donne souvent en espèces : 12 000 F se paie avec 15 000 ou 20 000.
  L.billets = (total) => (total > 0
    ? [...new Set([500, 1000, 2000, 5000, 10000].map((b) => Math.ceil(total / b) * b))].filter((x) => x > total).sort((a, b) => a - b).slice(0, 3)
    : []);

  // Quantité demandée par produit, toutes unités confondues.
  L.besoins = (lignes) => {
    const m = new Map();
    for (const l of lignes) m.set(l.produitId, L.arrondiQte((m.get(l.produitId) || 0) + l.qte * l.facteur));
    return m;
  };

  L.benefice = (v) => v.total - Math.round(v.lignes.reduce((s, l) => s + l.qte * l.facteur * l.cout, 0));

  L.solde = (clientId, ventes, paiements) =>
    ventes.reduce((s, v) => s + (v.clientId === clientId && !v.annulee ? v.total : 0), 0) -
    paiements.reduce((s, p) => s + (p.clientId === clientId && !p.annule ? p.montant : 0), 0);

  L.jour = (ts) => {
    const d = new Date(ts);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  L.debutJour = (ts, decalage = 0) => {
    const d = new Date(ts);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + decalage).getTime();
  };
  L.debutPeriode = (periode, maintenant) => {
    if (periode === 'mois') { const d = new Date(maintenant); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); }
    return L.debutJour(maintenant, periode === 'semaine' ? -6 : 0);
  };

  L.bilan = (ventes, paiements, debut) => {
    const vs = ventes.filter((v) => !v.annulee && v.ts >= debut);
    const ps = paiements.filter((p) => !p.annule && p.ts >= debut);
    const encaisse = {};
    for (const p of ps) encaisse[p.mode] = (encaisse[p.mode] || 0) + p.montant;
    const articles = new Map();
    for (const v of vs) {
      const brut = L.sousTotal(v.lignes);
      for (const l of v.lignes) {
        const a = articles.get(l.produitId) || { nom: l.nom, montant: 0, qte: 0, unite: l.base };
        a.montant += brut ? L.totalLigne(l) * (v.total / brut) : 0;
        a.qte += l.qte * l.facteur;
        articles.set(l.produitId, a);
      }
    }
    return {
      nombre: vs.length,
      ventes: vs.reduce((s, v) => s + v.total, 0),
      benefice: vs.reduce((s, v) => s + L.benefice(v), 0),
      encaisse,
      totalEncaisse: ps.reduce((s, p) => s + p.montant, 0),
      articles: [...articles.values()].sort((a, b) => b.montant - a.montant),
    };
  };

  // Numéro au format international pour WhatsApp (9 chiffres = numéro sénégalais).
  L.telephone = (t) => {
    const s = String(t || '').trim();
    const c = s.replace(/\D/g, '').replace(/^00/, '');
    return c.length === 9 ? '221' + c : c;
  };

  L.normal = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  L.cherche = (texte, ...champs) => {
    const cible = L.normal(champs.join(' '));
    return L.normal(texte).split(/\s+/).every((m) => cible.includes(m));
  };

  L.csv = (lignes) => '\ufeff' + lignes.map((r) => r.map((c) => {
    if (typeof c === 'number') return String(c).replace('.', ',');
    let s = String(c == null ? '' : c);
    if (/^[=+\-@\t]/.test(s)) s = "'" + s;
    return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }).join(';')).join('\r\n');

  // Vérifie une sauvegarde avant de remplacer les données. Renvoie un message d'erreur, ou ''.
  L.verifieSauvegarde = (d) => {
    if (!d || d.application !== 'gestion-quincaillerie' || !d.donnees) return "Ce fichier n'est pas une sauvegarde de cette application.";
    if (d.version !== 1) return "Cette sauvegarde vient d'une autre version de l'application.";
    const o = d.donnees, num = Number.isFinite;
    for (const k of ['produits', 'mouvements', 'ventes', 'paiements', 'clients', 'reglages'])
      if (!Array.isArray(o[k]) || !o[k].every((x) => x && typeof x.id === 'string')) return 'Sauvegarde incomplète : ' + k + '.';
    const ok = o.produits.every((p) => typeof p.nom === 'string' && num(p.stock) && num(p.cout) && num(p.seuil) && Array.isArray(p.unites) && p.unites.length &&
        p.unites.every((u) => typeof u.nom === 'string' && num(u.facteur) && num(u.prix)))
      && o.ventes.every((v) => num(v.ts) && num(v.total) && Array.isArray(v.lignes))
      && o.paiements.every((p) => num(p.montant) && num(p.ts))
      && o.mouvements.every((m) => num(m.qte) && num(m.ts))
      && o.clients.every((c) => typeof c.nom === 'string');
    return ok ? '' : 'Sauvegarde abîmée : des valeurs manquent.';
  };

  if (typeof module !== 'undefined') module.exports = L; else root.L = L;
})(typeof self !== 'undefined' ? self : this);
