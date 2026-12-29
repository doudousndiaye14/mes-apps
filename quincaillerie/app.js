/* Écrans et actions. Les calculs sont dans logique.js, l'enregistrement dans stockage.js. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MODES = ['Espèces', 'Wave', 'Orange Money'];
  const UNITES = ['pièce', 'kg', 'm', 'barre', 'sac', 'litre', 'boîte', 'rouleau', 'm²'];

  let D = { produits: [], mouvements: [], ventes: [], paiements: [], clients: [], reglages: [] };
  const E = { vue: 'vendre', cherche: '', categorie: '', filtre: '', periode: 'jour', panier: [], tarif: 'detail', panierOuvert: false, vendeur: false };

  const reglages = () => D.reglages.find((r) => r.id === 'boutique') || { id: 'boutique', nom: '', adresse: '', tel: '', tel2: '', pied: 'Merci de votre visite', code: '', sauvegarde: 0 };
  const produit = (id) => D.produits.find((p) => p.id === id);
  const client = (id) => D.clients.find((c) => c.id === id);
  const actifs = () => D.produits.filter((p) => !p.archive).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  const solde = (id) => L.solde(id, D.ventes, D.paiements);
  const dateLongue = (ts) => new Date(ts).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const heure = (ts) => new Date(ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const dateCourte = (ts) => new Date(ts).toLocaleDateString('fr-FR') + ' ' + heure(ts);
  const option = (v, t, choisi) => `<option value="${esc(v)}"${v === choisi ? ' selected' : ''}>${esc(t)}</option>`;

  const ICONES = {
    vendre: '<path d="M3 4h2l2.4 11h10.2L20 7H6"/><circle cx="9" cy="19.5" r="1.4"/><circle cx="16" cy="19.5" r="1.4"/>',
    stock: '<path d="M3 5v15M21 5v15M3 10h18M3 18h18"/><path d="M6 6h5v4H6zM14 13h4v5h-4zM6 14h5v4H6z"/>',
    clients: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c.8-4 3.700-6 7.500-6s6.700 2 7.500 6"/>',
    ventes: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
    bilan: '<path d="M4 20V11M10 20V5M16 20v-6M3 20h18"/>',
  };
  const icone = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONES[n]}</svg>`;

  /* ---------- Messages et fenêtres ---------- */
  let minuteur;
  const dire = (t, erreur) => {
    const m = $('#message');
    m.textContent = t; m.className = 'visible' + (erreur ? ' erreur' : '');
    // Un message placé derrière une fenêtre ouverte serait invisible.
    const f = $('dialog[open]:last-of-type'); (f || document.body).append(m);
    clearTimeout(minuteur); minuteur = setTimeout(() => { m.className = ''; }, erreur ? 5000 : 2800);
  };
  const rangerMessage = () => document.body.append($('#message'));
  const ouvrir = (titre, corps, classe = '') => {
    const f = $('#fenetre'); rangerMessage();
    f.className = classe;
    f.innerHTML = `<div class="fen-tete"><h2>${esc(titre)}</h2><button type="button" class="fermer" data-a="fermer" aria-label="Fermer">×</button></div><div class="fen-corps">${corps}</div>`;
    if (!f.open) f.showModal();
    f.scrollTop = 0;
  };
  const fermer = () => { rangerMessage(); $('#fenetre').close(); };
  const demander = (titre, texte, bouton, danger) => new Promise((ok) => {
    const q = $('#question');
    q.innerHTML = `<h2>${esc(titre)}</h2><p>${esc(texte)}</p><div class="boutons"><button type="button" class="secondaire" value="non">Annuler</button><button type="button" class="${danger ? 'danger' : 'principal'}" value="oui">${esc(bouton)}</button></div>`;
    let r = false;
    q.onclick = (e) => { const b = e.target.closest('button'); if (b) { r = b.value === 'oui'; q.close(); } };
    q.onclose = () => ok(r);
    q.showModal();
  });

  /* ---------- Enregistrement ---------- */
  let occupe = false;
  // Écrit sur l'appareil, puis relit : l'écran montre toujours ce qui est vraiment enregistré.
  const enregistrer = async (ajouts, options) => {
    if (occupe) return false;
    occupe = true;
    try { await Stockage.ecrire(ajouts, options); D = await Stockage.lire(); return true; }
    catch (e) { console.error(e); dire("Rien n'a été enregistré. Vérifiez l'espace libre de l'appareil et réessayez.", true); return false; }
    finally { occupe = false; }
  };
  const mouvement = (p, qte, type, note = '', venteId = null) => ({ id: L.id(), ts: Date.now(), produitId: p.id, qte: L.arrondiQte(qte), type, note, venteId });

  /* ---------- Cadre ---------- */
  const VUES = { vendre: 'Vendre', stock: 'Stock', clients: 'Clients', ventes: 'Ventes', bilan: 'Bilan' };
  const cadre = () => {
    const r = reglages();
    $('#tete').innerHTML = `<div class="enseigne">${esc(r.nom || 'Ma quincaillerie')}</div>
      ${E.vendeur ? '<button data-a="deverrouiller">Mode vendeur : déverrouiller</button>' : `${r.code ? '<button data-a="verrouiller">Passer en mode vendeur</button>' : ''}<button data-a="reglages">Réglages</button>`}`;
    const vues = Object.keys(VUES).filter((v) => !(E.vendeur && v === 'bilan'));
    $('#menu').innerHTML = vues.map((v) => `<button data-a="vue" data-v="${v}"${v === E.vue ? ' aria-current="page"' : ''}><span class="icone">${icone(v)}</span><span>${VUES[v]}</span></button>`).join('');
    marquer();
  };
  const rendre = () => {
    cadre();
    document.body.dataset.vue = E.vue;
    $('#vue').innerHTML = { vendre: vueVendre, stock: vueStock, clients: vueClients, ventes: vueVentes, bilan: vueBilan }[E.vue]();
    listes();
  };
  // Ne redessine que la liste, pour garder le curseur dans la recherche.
  const listes = () => {
    const l = $('#liste');
    if (l) l.innerHTML = { vendre: listeVendre, stock: listeStock, clients: listeClients, ventes: listeVentes }[E.vue]();
    if (E.vue === 'vendre') panier();
  };
  const recherche = (texte) => `<input type="search" id="recherche" placeholder="${texte}" aria-label="${texte}" value="${esc(E.cherche)}" autocomplete="off">`;
  const categories = () => [...new Set(actifs().map((p) => p.categorie).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
  const choixCategorie = () => `<select id="categorie" aria-label="Catégorie">${option('', 'Toutes les catégories', E.categorie)}${categories().map((c) => option(c, c, E.categorie)).join('')}</select>`;
  const filtrer = () => actifs().filter((p) => (!E.categorie || p.categorie === E.categorie) && L.cherche(E.cherche, p.nom, p.ref, p.marque, p.categorie));

  // Le stock dessiné comme un mètre ruban : le trait marque le seuil d'alerte.
  const ruban = (p) => {
    const max = p.seuil > 0 ? p.seuil * 4 : 0;
    if (!max) return '';
    const l = Math.max(0, Math.min(100, (p.stock / max) * 100));
    return `<div class="ruban ${L.etat(p)}" aria-hidden="true"><i style="width:${l}%"></i><b></b></div>`;
  };

  const accueil = () => `<div class="vide"><h2>Votre stock est vide</h2><p>Ajoutez votre premier produit, ou chargez l'exemple pour découvrir l'application. Vous pourrez l'effacer dans les réglages.</p>
    ${E.vendeur ? '' : '<div class="boutons"><button class="principal" data-a="produit">Ajouter un produit</button><button class="secondaire" data-a="importer">Importer un fichier Excel</button><button class="secondaire" data-a="exemple">Charger l\'exemple</button></div>'}</div>`;

  /* ---------- Vendre ---------- */
  const vueVendre = () => (!actifs().length ? accueil() : `<div class="vente${E.panierOuvert ? ' panier-ouvert' : ''}">
    <section class="rayon"><h1>Vendre</h1><div class="outils">${recherche('Chercher un produit')}${choixCategorie()}</div><div id="liste"></div></section>
    <section class="panier" id="panier" aria-label="Panier"></section></div><button class="barre-panier" data-a="panier" id="barre"></button>`);
  const listeVendre = () => {
    const ps = filtrer();
    if (!ps.length) return '<p class="vide">Aucun produit ne correspond.</p>';
    return `<ul class="lignes">${ps.map((p) => `<li><button class="ligne" data-a="ajouter" data-id="${p.id}">
      <span class="grand"><span class="nom-choix"><strong>${esc(p.nom)}</strong></span><small class="${L.etat(p)}">${p.stock <= 0 ? 'Rupture' : 'Reste ' + L.qteUnite(p.stock, esc(p.unites[0].nom))}</small></span>
      <span class="prix">${L.argent(L.prixUnite(p.unites[0], E.tarif))}<small>par ${esc(p.unites[0].nom)}</small></span></button></li>`).join('')}</ul>`;
  };
  // Pastilles : quantité choisie sur chaque produit, nombre d'articles sur l'icône « Vendre ».
  // On modifie seulement ce qui change, sans redessiner la liste, pour garder la position et le focus.
  const poserPastille = (zone, texte, lu) => {
    let b = $('.pastille', zone);
    if (!texte) { b?.remove(); return; }
    if (b && b.dataset.n === texte) return;
    b?.remove();
    b = document.createElement('span'); b.className = 'pastille'; b.dataset.n = texte;
    b.innerHTML = `<span aria-hidden="true">${esc(texte)}</span><span class="lu">, ${esc(lu)}</span>`;
    zone.append(b);
  };
  const nombreCourt = (n) => (n > 999 ? '999+' : L.qte(n));
  const marquer = () => {
    const choix = new Map();
    for (const l of E.panier) choix.set(l.produitId, [...(choix.get(l.produitId) || []), l]);
    for (const b of $$('#liste [data-a=ajouter]')) {
      const ls = choix.get(b.dataset.id), li = b.parentElement;
      li.classList.toggle('choisi', !!ls);
      // Plusieurs unités pour un même produit (2 cartons et 3 kg) : la pastille donne le total en unité de base.
      const meme = ls && ls.every((l) => l.uniteId === ls[0].uniteId);
      const n = ls && (meme ? ls.reduce((s, l) => s + l.qte, 0) : ls.reduce((s, l) => s + l.qte * l.facteur, 0));
      const detail = ls ? ls.map((l) => L.qteUnite(l.qte, l.unite)).join(' + ') : '';
      poserPastille($('.nom-choix', b), ls ? nombreCourt(n) : '', detail + ' au panier');
      // L'unité est précisée quand ce n'est pas celle du prix affiché.
      let d = $('.detail-choix', b);
      if (ls && ls.some((l) => l.unite !== l.base)) {
        if (!d) { d = document.createElement('small'); d.className = 'detail-choix'; d.setAttribute('aria-hidden', 'true'); $('.grand', b).append(d); }
        d.textContent = 'Au panier : ' + detail;
      } else d?.remove();
    }
    const menu = $('#menu [data-v=vendre] .icone'), n = E.panier.length;
    if (menu) poserPastille(menu, n ? nombreCourt(n) : '', n + ' ' + L.pluriel('article', n) + ' au panier');
  };
  const manques = () => [...L.besoins(E.panier)].map(([id, q]) => [produit(id), q]).filter(([p, q]) => p && q > p.stock);
  const panier = () => {
    const z = $('#panier'); if (!z) return;
    E.panier = E.panier.filter((l) => produit(l.produitId));
    marquer();
    const total = L.sousTotal(E.panier), n = E.panier.length;
    $('#barre').hidden = !n || E.panierOuvert;
    $('#barre').innerHTML = `<span>${n} ${L.pluriel('article', n)}</span><span>Voir le panier</span><strong>${L.argent(total)}</strong>`;
    const m = manques();
    z.innerHTML = `<div class="panier-tete"><h2>Panier</h2><button class="lien retour" data-a="panier">Retour aux produits</button>${n ? '<button class="lien" data-a="vider-panier">Vider</button>' : ''}</div>
      <div class="bascule" role="group" aria-label="Tarif"><button data-a="tarif" data-v="detail" aria-pressed="${E.tarif === 'detail'}">Prix de détail</button><button data-a="tarif" data-v="gros" aria-pressed="${E.tarif === 'gros'}">Prix de gros</button></div>
      ${n ? `<ul class="articles">${E.panier.map((l, i) => {
        const p = produit(l.produitId);
        return `<li><div class="art-tete"><strong>${esc(l.nom)}</strong><button class="lien" data-a="retirer" data-i="${i}" aria-label="Retirer ${esc(l.nom)}">Retirer</button></div>
          <div class="art-champs"><label>Quantité<input inputmode="decimal" data-l="qte" data-i="${i}" value="${L.qte(l.qte)}"></label>
          <label>Unité<select data-l="unite" data-i="${i}">${p.unites.map((u) => option(u.id, u.nom, l.uniteId)).join('')}</select></label>
          <label>Prix<input inputmode="numeric" data-l="prix" data-i="${i}" value="${l.prix}"></label></div>
          <div class="art-total">${!E.vendeur && l.prix < l.facteur * p.cout ? '<span class="alerte">Vendu à perte</span>' : '<span></span>'}<strong>${L.argent(L.totalLigne(l))}</strong></div></li>`;
      }).join('')}</ul>
      ${m.map(([p]) => `<p class="alerte">${esc(p.nom)} : il reste ${L.qteUnite(p.stock, esc(p.unites[0].nom))}.</p>`).join('')}
      <div class="total"><span>Total</span><strong>${L.argent(total)}</strong></div>
      <button class="principal large" data-a="encaisser">Encaisser</button>` : '<p class="vide">Touchez un produit pour l\'ajouter.</p>'}`;
  };
  const poserUnite = (l, u) => { l.uniteId = u.id; l.unite = u.nom; l.facteur = u.facteur; l.prix = L.prixUnite(u, E.tarif); };
  const ajouter = (id) => {
    const p = produit(id), u = p.unites[0];
    const l = E.panier.find((x) => x.produitId === id && x.uniteId === u.id);
    if (l) l.qte = L.arrondiQte(l.qte + 1);
    else { const n = { produitId: id, nom: p.nom, base: u.nom, qte: 1 }; poserUnite(n, u); E.panier.push(n); }
    panier();
  };

  const encaisser = async () => {
    const m = manques();
    if (m.length && !(await demander('Stock insuffisant', m.map(([p, q]) => `${p.nom} : ${L.qteUnite(q, p.unites[0].nom)} demandés, ${L.qteUnite(p.stock, p.unites[0].nom)} en stock.`).join(' ') + ' Si vous continuez, le stock deviendra négatif.', 'Vendre quand même'))) return;
    const st = L.sousTotal(E.panier);
    ouvrir('Encaisser', `<form data-f="vente" data-st="${st}">
      <div class="total"><span>À payer</span><strong id="apayer">${L.argent(st)}</strong></div>
      <label>Client<select name="client">${option('', 'Client de passage', '')}${D.clients.slice().sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).map((c) => option(c.id, c.nom, '')).join('')}${option('+', 'Nouveau client…', '')}</select></label>
      <div id="nouveau" class="deux" hidden><label>Nom du client<input name="nom" autocomplete="off"></label><label>Téléphone<input name="tel" inputmode="tel" autocomplete="off"></label></div>
      <fieldset><legend>Mode de paiement</legend><div class="modes">${MODES.map((x, i) => `<label><input type="radio" name="mode" value="${x}"${i ? '' : ' checked'}><span>${x}</span></label>`).join('')}</div></fieldset>
      <label><span id="titre-recu">Le client donne (F)</span><input name="recu" inputmode="numeric" autocomplete="off" value="${st}"></label>
      <div id="billets" class="billets"></div>
      <div id="reste" class="rendu" aria-live="polite"></div>
      <details class="reduction"><summary>Faire une réduction sur le prix</summary><label>Réduction (F)<input name="remise" inputmode="numeric" autocomplete="off" value="0"></label></details>
      <button class="principal large">Valider la vente</button></form>`);
    calculVente();
  };
  const lireVente = () => {
    const f = $('form[data-f=vente]'), v = Object.fromEntries(new FormData(f)), st = Number(f.dataset.st);
    const remise = Math.round(L.nombre(v.remise || '0')), recu = Math.round(L.nombre(v.recu || '0'));
    return { ...v, st, remise, recu, total: st - remise };
  };
  const calculVente = (e) => {
    const f = $('form[data-f=vente]');
    if (e && e.target.name === 'recu') f.dataset.touche = '1';
    let v = lireVente();
    const especes = v.mode === 'Espèces';
    // Tant que le montant reçu n'a pas été modifié, il suit le total. Wave et Orange Money ne rendent pas la monnaie.
    if (v.total >= 0 && (!f.dataset.touche || (e && e.target.name === 'mode' && !especes && v.recu > v.total))) { f.recu.value = v.total; v = lireVente(); }
    $('#nouveau').hidden = v.client !== '+';
    $('#apayer').textContent = Number.isFinite(v.total) ? L.argent(v.total) : '…';
    const d = v.recu - v.total;
    $('#titre-recu').textContent = especes ? 'Le client donne (F)' : 'Montant payé (F)';
    const z = $('#reste'), [etat, mot, somme] = !Number.isFinite(d) ? ['', 'Écrivez le montant en chiffres', '']
      : d > 0 ? (especes ? ['monnaie', 'À rendre au client', L.argent(d)] : ['credit', 'Trop payé', L.argent(d)])
      : d < 0 ? ['credit', 'Reste à crédit', L.argent(-d)] : ['', especes ? 'Compte juste, rien à rendre' : 'Payé en entier', ''];
    z.className = 'rendu ' + etat; z.innerHTML = `<span>${mot}</span><strong>${somme}</strong>`;
    $('#billets').innerHTML = especes && v.total > 0 ? [v.total, ...L.billets(v.total)].map((x, i) => `<button type="button" data-a="billet" data-v="${x}" aria-pressed="${x === v.recu}">${i ? L.argent(x) : 'Compte juste'}</button>`).join('') : '';
  };
  const validerVente = async () => {
    const v = lireVente();
    if (!(v.remise >= 0) || v.remise > v.st) return dire('La réduction doit être comprise entre 0 et ' + L.argent(v.st) + '.', true);
    if (!(v.recu >= 0)) return dire('Indiquez le montant reçu, 0 si le client ne paie rien.', true);
    if (v.recu > v.total && v.mode !== 'Espèces') return dire(`Le montant ${v.mode} ne peut pas dépasser ${L.argent(v.total)}.`, true);
    if (v.recu < v.total && !v.client) return dire('Choisissez un client pour vendre à crédit.', true);
    if (v.client === '+' && !v.nom.trim()) return dire('Indiquez le nom du client.', true);
    const ajouts = { produits: [], mouvements: [], ventes: [], paiements: [], clients: [] };
    let clientId = v.client || null;
    if (v.client === '+') { clientId = L.id(); ajouts.clients.push({ id: clientId, nom: v.nom.trim(), tel: v.tel.trim(), metier: '' }); }
    const no = D.ventes.reduce((m, x) => Math.max(m, x.no), 0) + 1, montant = Math.min(v.recu, v.total);
    const vente = {
      id: L.id(), no, ts: Date.now(), clientId, remise: v.remise, total: v.total, recu: montant, donne: v.recu, annulee: false,
      lignes: E.panier.map((l) => ({ produitId: l.produitId, nom: l.nom, base: l.base, unite: l.unite, facteur: l.facteur, qte: l.qte, prix: l.prix, cout: produit(l.produitId).cout })),
    };
    ajouts.ventes.push(vente);
    if (montant) ajouts.paiements.push({ id: L.id(), ts: vente.ts, clientId, venteId: vente.id, montant, mode: v.mode, annule: false });
    for (const [id, q] of L.besoins(E.panier)) {
      const p = produit(id);
      ajouts.produits.push({ ...p, stock: L.arrondiQte(p.stock - q) });
      ajouts.mouvements.push(mouvement(p, -q, 'Vente', 'Reçu n° ' + no, vente.id));
    }
    if (!(await enregistrer(ajouts))) return;
    E.panier = []; E.tarif = 'detail'; E.panierOuvert = false; E.cherche = '';
    rendre(); recu(vente.id, v.recu - v.total); dire('Vente enregistrée');
  };

  /* ---------- Reçu ---------- */
  const recuHTML = (v) => {
    const r = reglages(), c = client(v.clientId), p = D.paiements.find((x) => x.venteId === v.id), st = L.sousTotal(v.lignes);
    return `<div class="recu"><h3>${esc(r.nom || 'Ma quincaillerie')}</h3>${r.adresse ? `<p>${esc(r.adresse)}</p>` : ''}${r.tel || r.tel2 ? `<p>Tél. ${[r.tel, r.tel2].filter(Boolean).map((t) => `<span class="numero">${esc(t)}</span>`).join(' / ')}</p>` : ''}
      <p class="recu-no">Reçu n° ${v.no}, le ${dateCourte(v.ts)}${c ? `<br>Client : ${esc(c.nom)}` : ''}</p>
      <table>${v.lignes.map((l) => `<tr><td>${esc(l.nom)}<br><small>${L.qteUnite(l.qte, esc(l.unite))} à ${L.argent(l.prix)}</small></td><td>${L.argent(L.totalLigne(l))}</td></tr>`).join('')}
      ${v.remise ? `<tr class="trait"><td>Sous-total</td><td>${L.argent(st)}</td></tr><tr><td>Réduction</td><td>−${L.argent(v.remise)}</td></tr>` : ''}
      <tr class="trait fort"><td>Total</td><td>${L.argent(v.total)}</td></tr>
      <tr><td>Payé${p ? ' (' + esc(p.mode) + ')' : ''}</td><td>${L.argent(v.recu)}</td></tr>
      ${v.donne > v.recu ? `<tr><td>Donné par le client</td><td>${L.argent(v.donne)}</td></tr><tr><td>Rendu</td><td>${L.argent(v.donne - v.recu)}</td></tr>` : ''}
      ${v.total > v.recu ? `<tr class="fort"><td>Reste à payer</td><td>${L.argent(v.total - v.recu)}</td></tr>` : ''}</table>
      ${v.annulee ? '<p class="alerte">Vente annulée</p>' : ''}<p>${esc(r.pied)}</p></div>`;
  };
  const recuTexte = (v) => {
    const r = reglages();
    return [r.nom || 'Ma quincaillerie', `Reçu n° ${v.no}, le ${dateCourte(v.ts)}`, '',
      ...v.lignes.map((l) => `${l.nom} : ${L.qteUnite(l.qte, l.unite)} x ${L.argent(l.prix)} = ${L.argent(L.totalLigne(l))}`), '',
      v.remise ? 'Réduction : ' + L.argent(v.remise) : null, 'Total : ' + L.argent(v.total), 'Payé : ' + L.argent(v.recu),
      v.donne > v.recu ? `Donné : ${L.argent(v.donne)}, rendu : ${L.argent(v.donne - v.recu)}` : null,
      v.total > v.recu ? 'Reste à payer : ' + L.argent(v.total - v.recu) : null, r.pied].filter((x) => x !== null).join('\n').replace(/\u00a0/g, ' ');
  };
  const recu = (id, monnaie = 0) => {
    const v = D.ventes.find((x) => x.id === id);
    ouvrir('Reçu n° ' + v.no, `${monnaie > 0 ? `<div class="rendu monnaie"><span>À rendre au client</span><strong>${L.argent(monnaie)}</strong></div>` : ''}${recuHTML(v)}
      <div class="boutons"><button class="principal" data-a="imprimer" data-id="${id}">Imprimer</button><button class="secondaire" data-a="whatsapp" data-id="${id}">Envoyer par WhatsApp</button></div>
      ${!E.vendeur && !v.annulee ? `<button class="lien rouge" data-a="annuler-vente" data-id="${id}">Annuler cette vente</button>` : ''}`);
  };
  const whatsapp = (tel, texte) => window.open('https://wa.me/' + L.telephone(tel) + '?text=' + encodeURIComponent(texte), '_blank', 'noopener');
  const annulerVente = async (id) => {
    const v = D.ventes.find((x) => x.id === id);
    if (!(await demander('Annuler le reçu n° ' + v.no + ' ?', `Les articles reviennent en stock et la vente sort du bilan.${v.recu ? ` Rendez ${L.argent(v.recu)} au client.` : ''}`, 'Annuler la vente', true))) return;
    const produits = [], mouvements = [];
    for (const [pid, q] of L.besoins(v.lignes)) {
      const p = produit(pid); if (!p) continue;
      produits.push({ ...p, stock: L.arrondiQte(p.stock + q) });
      mouvements.push(mouvement(p, q, 'Vente annulée', 'Reçu n° ' + v.no, id));
    }
    if (await enregistrer({ produits, mouvements, ventes: [{ ...v, annulee: true }], paiements: D.paiements.filter((p) => p.venteId === id).map((p) => ({ ...p, annule: true })) })) { rendre(); recu(id); dire('Vente annulée'); }
  };

  /* ---------- Stock ---------- */
  const vueStock = () => (!D.produits.length ? accueil() : `<h1>Stock</h1><div class="outils">${recherche('Chercher un produit')}${choixCategorie()}
      <select id="filtre" aria-label="État du stock">${[['', 'Tout le stock'], ['bas', 'À commander'], ['archive', 'Produits retirés']].map(([v, t]) => option(v, t, E.filtre)).join('')}</select></div>
    ${E.vendeur ? '' : '<div class="boutons serre"><button class="principal" data-a="produit">Ajouter un produit</button><button class="secondaire" data-a="importer">Importer Excel</button><button class="secondaire" data-a="inventaire">Faire l\'inventaire</button></div>'}<div id="liste"></div>`);
  const listeStock = () => {
    const ps = E.filtre === 'archive' ? D.produits.filter((p) => p.archive && L.cherche(E.cherche, p.nom, p.ref)) : filtrer().filter((p) => E.filtre !== 'bas' || L.etat(p) !== 'ok');
    if (!ps.length) return `<p class="vide">${E.filtre === 'bas' ? 'Rien à commander pour le moment.' : 'Aucun produit ne correspond.'}</p>`;
    return `<ul class="lignes">${ps.map((p) => `<li><button class="ligne stock" data-a="fiche" data-id="${p.id}">
      <span class="grand"><strong>${esc(p.nom)}</strong><small>${esc([p.ref, p.categorie, p.marque].filter(Boolean).join(', '))}</small></span>
      <span class="jauge">${ruban(p)}<small>${p.seuil > 0 ? 'Seuil ' + L.qte(p.seuil) : ''}</small></span>
      <span class="prix ${L.etat(p)}">${p.stock === 0 ? 'Rupture' : L.qteUnite(p.stock, esc(p.unites[0].nom))}<small>${esc(L.detailStock(p))}</small></span></button></li>`).join('')}</ul>`;
  };
  const pourcent = (avant, apres) => { const x = ((apres - avant) / avant) * 100; return (x > 0 ? '+' : '−') + Math.abs(x).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + '\u00a0%'; };
  // ms : mouvements du produit, du plus récent au plus ancien.
  const historiqueAchats = (p, ms) => {
    const as = ms.filter((m) => Number.isFinite(m.achat));
    if (!as.length) return '';
    return `<h3>Prix d'achat à chaque livraison</h3><ul class="histo">${as.slice(0, 12).map((m) => `<li><span>${new Date(m.ts).toLocaleDateString('fr-FR')}<small>${L.qteUnite(m.qte, esc(p.unites[0].nom))}${m.note ? ', ' + esc(m.note) : ''}</small></span><strong>${L.argent(m.achat)}${m.achatAvant > 0 && Math.abs(m.achat - m.achatAvant) >= 0.5 ? `<small class="${m.achat > m.achatAvant ? 'moins' : 'plus'}">${pourcent(m.achatAvant, m.achat)}</small>` : ''}</strong></li>`).join('')}</ul>`;
  };
  const fiche = (id) => {
    const p = produit(id), ms = D.mouvements.filter((m) => m.produitId === id).sort((a, b) => b.ts - a.ts);
    ouvrir(p.nom, `<div class="fiche-stock ${L.etat(p)}"><strong>${L.qteUnite(p.stock, esc(p.unites[0].nom))}</strong><span>${esc(L.detailStock(p))}</span>${ruban(p)}<small>${p.seuil > 0 ? 'Alerte à partir de ' + L.qteUnite(p.seuil, esc(p.unites[0].nom)) : "Pas de seuil d'alerte"}</small></div>
      ${E.vendeur ? '' : `<div class="boutons">${p.archive ? `<button class="principal" data-a="archiver" data-id="${id}">Remettre en vente</button>` : `<button class="principal" data-a="entree" data-id="${id}">Entrée de stock</button><button class="secondaire" data-a="sortie" data-id="${id}">Casse ou perte</button><button class="secondaire" data-a="produit" data-id="${id}">Modifier</button>`}</div>`}
      <table class="tab"><tr><th>Unité</th><th>Détail</th><th>Gros</th></tr>${p.unites.map((u) => `<tr><td>${esc(u.nom)}${u.facteur !== 1 ? `<br><small>${L.qteUnite(u.facteur, esc(p.unites[0].nom))}</small>` : ''}</td><td>${L.argent(u.prix)}</td><td>${u.gros ? L.argent(u.gros) : 'Non fixé'}</td></tr>`).join('')}</table>
      ${E.vendeur ? '' : `<p>Dernier prix d'achat : <strong>${L.argent(L.dernierCout(p))}</strong> par ${esc(p.unites[0].nom)}${Math.abs(L.dernierCout(p) - p.cout) >= 1 ? `<br><small>Coût moyen du stock : ${L.argent(p.cout)}. Il sert à calculer le bénéfice.</small>` : ''}</p>${historiqueAchats(p, ms)}`}
      <h3>Mouvements</h3>${ms.length ? `<ul class="histo">${ms.slice(0, 60).map((m) => `<li><span>${esc(m.type)}<small>${dateCourte(m.ts)}${m.note ? ', ' + esc(m.note) : ''}${m.prixVente && !E.vendeur ? `<br>Prix de vente : ${L.argent(m.prixVente[0])}, puis ${L.argent(m.prixVente[1])}` : ''}</small></span><strong class="${m.qte < 0 ? 'moins' : 'plus'}">${m.qte > 0 ? '+' : '−'}${L.qteUnite(Math.abs(m.qte), esc(p.unites[0].nom))}</strong></li>`).join('')}</ul>${ms.length > 60 ? '<p><small>Les 60 derniers mouvements sont affichés.</small></p>' : ''}` : '<p>Aucun mouvement.</p>'}
      ${E.vendeur || p.archive ? '' : `<button class="lien rouge" data-a="archiver" data-id="${id}">Retirer ce produit de la vente</button>`}`);
  };
  const ligneUnite = (u = {}) => `<div class="unite" data-id="${esc(u.id || '')}"><label>Unité<input data-u="nom" value="${esc(u.nom || '')}" placeholder="carton"></label><label>Contient<input data-u="facteur" inputmode="decimal" value="${u.facteur ? L.qte(u.facteur) : ''}" placeholder="25"></label>
    <label>Prix détail<input data-u="prix" inputmode="numeric" value="${u.prix || ''}"></label><label>Prix gros<input data-u="gros" inputmode="numeric" value="${u.gros || ''}"></label><button type="button" class="lien rouge" data-a="retirer-unite">Retirer</button></div>`;
  const formProduit = (id) => {
    const p = id ? produit(id) : null, b = p ? p.unites[0] : {};
    ouvrir(p ? 'Modifier le produit' : 'Nouveau produit', `<form data-f="produit" data-id="${id || ''}">
      <label>Nom<input name="nom" required value="${esc(p?.nom)}" placeholder="Pointes 70 mm" autocomplete="off"></label>
      <div class="deux"><label>Catégorie<input name="categorie" list="dl-cat" value="${esc(p?.categorie)}" autocomplete="off"></label><label>Référence<input name="ref" value="${esc(p?.ref)}" autocomplete="off"></label></div>
      <div class="deux"><label>Marque<input name="marque" value="${esc(p?.marque)}" autocomplete="off"></label><label>Plus petite unité vendue<input name="unite" required list="dl-unite" value="${esc(b.nom)}" placeholder="kg" autocomplete="off"></label></div>
      <datalist id="dl-cat">${categories().map((c) => `<option value="${esc(c)}">`).join('')}</datalist><datalist id="dl-unite">${UNITES.map((c) => `<option value="${c}">`).join('')}</datalist>
      <div class="deux"><label>Prix de détail (F)<input name="prix" required inputmode="numeric" value="${b.prix ?? ''}"></label><label>Prix de gros (F)<input name="gros" inputmode="numeric" value="${b.gros || ''}"></label></div>
      <div class="deux"><label>Prix d'achat (F)<input name="cout" required inputmode="decimal" value="${p ? L.arrondiQte(p.cout) : ''}"></label><label>Seuil d'alerte<input name="seuil" inputmode="decimal" value="${p ? L.qte(p.seuil) : ''}" placeholder="0"></label></div>
      ${p ? '' : '<label>Quantité en stock aujourd\'hui<input name="stock" inputmode="decimal" placeholder="0"></label>'}
      <p class="aide">Les prix, le seuil et la quantité sont donnés pour la plus petite unité.</p>
      <h3>Autres unités de vente</h3><p class="aide">Exemple : un carton qui contient 25 kg.</p><div id="unites">${p ? p.unites.slice(1).map(ligneUnite).join('') : ''}</div>
      <button type="button" class="secondaire" data-a="ajouter-unite">Ajouter une unité</button>
      <button class="principal large">${p ? 'Enregistrer' : 'Ajouter le produit'}</button></form>`);
  };
  const sauverProduit = async (f) => {
    const v = Object.fromEntries(new FormData(f)), ancien = f.dataset.id ? produit(f.dataset.id) : null;
    const n = (x) => (String(x || '').trim() ? L.nombre(x) : 0);
    const prix = n(v.prix), gros = n(v.gros), cout = n(v.cout), seuil = n(v.seuil), stock = ancien ? ancien.stock : n(v.stock);
    if (!v.nom.trim() || !v.unite.trim()) return dire("Indiquez le nom et l'unité.", true);
    if (![prix, gros, cout, seuil, stock].every((x) => x >= 0)) return dire('Vérifiez les prix et les quantités : utilisez seulement des chiffres.', true);
    const unites = [{ id: ancien?.unites[0].id || L.id(), nom: v.unite.trim(), facteur: 1, prix: Math.round(prix), gros: Math.round(gros) }];
    for (const r of $$('.unite', f)) {
      const g = (k) => $(`[data-u=${k}]`, r).value.trim();
      if (!g('nom') && !g('facteur') && !g('prix')) continue;
      const u = { id: r.dataset.id || L.id(), nom: g('nom'), facteur: L.nombre(g('facteur')), prix: Math.round(n(g('prix'))), gros: Math.round(n(g('gros'))) };
      if (!u.nom || !(u.facteur > 0) || !(u.prix > 0) || !(u.gros >= 0)) return dire('Complétez le nom, la contenance et le prix de chaque unité.', true);
      unites.push(u);
    }
    if (new Set(unites.map((u) => L.normal(u.nom))).size !== unites.length) return dire('Deux unités portent le même nom.', true);
    if (ancien && L.normal(ancien.unites[0].nom) !== L.normal(unites[0].nom) && !(await demander("Changer l'unité ?", `Le stock restera à ${L.qte(ancien.stock)}, mais compté en ${unites[0].nom} au lieu de ${ancien.unites[0].nom}. À faire seulement pour corriger un nom.`, "Changer l'unité"))) return;
    const p = { id: ancien?.id || L.id(), archive: false, ...(ancien || {}), nom: v.nom.trim(), ref: v.ref.trim(), categorie: v.categorie.trim(), marque: v.marque.trim(), cout, dernierCout: ancien && Math.abs(ancien.cout - cout) < 0.01 ? L.dernierCout(ancien) : cout, seuil: L.arrondiQte(seuil), stock: L.arrondiQte(stock), unites };
    if (!(await enregistrer({ produits: [p], mouvements: !ancien && p.stock ? [mouvement(p, p.stock, 'Stock de départ')] : [] }))) return;
    // Une ligne du panier garde l'ancien prix ou l'ancienne unité : on la retire.
    E.panier = E.panier.filter((l) => l.produitId !== p.id);
    rendre(); ancien ? fiche(p.id) : fermer(); dire(ancien ? 'Produit enregistré' : 'Produit ajouté');
  };
  const formMouvement = (id, sens) => {
    const p = produit(id), entree = sens === 'entree';
    ouvrir(entree ? 'Entrée de stock' : 'Casse ou perte', `<form data-f="${sens}" data-id="${id}"><p><strong>${esc(p.nom)}</strong><br>En stock : ${L.qteUnite(p.stock, esc(p.unites[0].nom))}</p>
      <div class="deux"><label>Quantité<input name="qte" required inputmode="decimal" autocomplete="off"></label><label>Unité<select name="unite">${p.unites.map((u) => option(u.id, u.nom, '')).join('')}</select></label></div>
      ${entree ? `<label><span id="titre-cout"></span><input name="cout" inputmode="numeric" autocomplete="off"></label><div id="hausse" class="hausse" aria-live="polite"></div>
        <details id="prix-vente"><summary>Changer les prix de vente</summary><div class="deux">${p.unites.map((u) => `<label>Détail, par ${esc(u.nom)} (F)<input data-prix="prix" data-u="${u.id}" inputmode="numeric" autocomplete="off" value="${u.prix}"></label><label>Gros, par ${esc(u.nom)} (F)<input data-prix="gros" data-u="${u.id}" inputmode="numeric" autocomplete="off" value="${u.gros || ''}" placeholder="Non fixé"></label>`).join('')}</div></details>
        <label>Fournisseur<input name="note"></label>` : `<label>Raison<select name="type">${['Casse', 'Perte ou vol', 'Retour au fournisseur', 'Usage de la boutique'].map((x) => option(x, x, '')).join('')}</select></label><label>Note<input name="note"></label>`}
      <button class="principal large">${entree ? 'Ajouter au stock' : 'Retirer du stock'}</button></form>`);
    if (entree) calculEntree();
  };
  const calculEntree = () => {
    const f = $('form[data-f=entree]'), p = produit(f.dataset.id), u = p.unites.find((x) => x.id === f.unite.value), base = p.unites[0];
    const avant = L.dernierCout(p) * u.facteur, q = L.nombre(f.qte.value), saisi = f.cout.value.trim(), achat = saisi ? L.nombre(saisi) : avant;
    $('#titre-cout').textContent = `Prix d'achat par ${u.nom} (F)`;
    f.cout.placeholder = avant > 0 ? `${L.argent(avant)} au dernier achat` : 'Prix payé au fournisseur';
    const z = $('#hausse');
    if (!(achat > 0) || !saisi) { z.innerHTML = ''; return; }
    const change = avant > 0 && Math.abs(achat - avant) >= 0.5;
    if (change && !f.dataset.vu) { f.dataset.vu = '1'; $('#prix-vente').open = true; }
    const vente = L.nombre($(`[data-prix=prix][data-u="${u.id}"]`, f).value), gain = vente - achat;
    const conseil = change ? L.prixConseille(u.prix, avant, achat) : u.prix;
    const moyen = L.coutMoyen(p.stock, p.cout, q > 0 ? q * u.facteur : 0, achat / u.facteur);
    z.innerHTML = `${change ? `<p><strong>${achat > avant ? 'Le prix a augmenté' : 'Le prix a baissé'} : ${pourcent(avant, achat)}</strong><br>${L.argent(avant)} avant, ${L.argent(achat)} maintenant.</p>` : ''}
      ${vente > 0 ? (gain > 0 ? `<p>En vendant à ${L.argent(vente)}, vous gagnez ${L.argent(gain)} par ${esc(u.nom)}${change && vente === u.prix ? `, contre ${L.argent(u.prix - avant)} avant` : ''}.</p>` : `<p class="alerte">En vendant à ${L.argent(vente)}, vous ${gain < 0 ? `perdez ${L.argent(-gain)} par ${esc(u.nom)}` : 'ne gagnez rien'}.</p>`) : ''}
      ${change && conseil !== vente ? `<button type="button" class="secondaire" data-a="prix-conseille">Garder la même marge : vendre à ${L.argent(conseil)}</button>` : ''}
      ${q > 0 && p.stock > 0 && change ? `<p class="aide">Il reste ${L.qteUnite(p.stock, esc(base.nom))} de l'ancien achat. Coût moyen du stock : ${L.argent(moyen)} par ${esc(base.nom)}.</p>` : ''}`;
  };
  // Applique la même hausse ou baisse à toutes les unités et aux deux tarifs.
  const prixConseille = () => {
    const f = $('form[data-f=entree]'), p = produit(f.dataset.id), u = p.unites.find((x) => x.id === f.unite.value), avant = L.dernierCout(p), apres = L.nombre(f.cout.value) / u.facteur;
    for (const i of $$('[data-prix]', f)) { const x = p.unites.find((y) => y.id === i.dataset.u)[i.dataset.prix]; i.value = x > 0 ? L.prixConseille(x, avant, apres) : ''; }
    $('#prix-vente').open = true; calculEntree();
  };
  const sauverMouvement = async (f, entree) => {
    const v = Object.fromEntries(new FormData(f)), p = produit(f.dataset.id), u = p.unites.find((x) => x.id === v.unite), q = L.nombre(v.qte);
    if (!(q > 0)) return dire('Indiquez une quantité supérieure à 0.', true);
    const qb = L.arrondiQte(q * u.facteur), n = { ...p };
    let infos = {};
    if (entree) {
      const avant = L.dernierCout(p), achat = v.cout.trim() ? L.nombre(v.cout) / u.facteur : avant;
      if (!(achat >= 0)) return dire("Vérifiez le prix d'achat.", true);
      const lire = (k, x) => { const t = $(`[data-prix=${k}][data-u="${x.id}"]`, f).value.trim(); return t ? Math.round(L.nombre(t)) : 0; };
      n.unites = p.unites.map((x) => ({ ...x, prix: lire('prix', x), gros: lire('gros', x) }));
      if (n.unites.some((x) => !(x.prix > 0) || !(x.gros >= 0))) return dire('Vérifiez les prix de vente.', true);
      const perte = n.unites.find((x) => x.prix < achat * x.facteur);
      if (perte && !(await demander('Vendre à perte ?', `${perte.nom} : acheté ${L.argent(achat * perte.facteur)}, vendu ${L.argent(perte.prix)}. Vous perdrez de l'argent à chaque vente.`, 'Garder ce prix'))) return;
      n.cout = L.coutMoyen(p.stock, p.cout, qb, achat); n.dernierCout = achat; n.stock = L.arrondiQte(p.stock + qb);
      infos = { achat, achatAvant: avant, ...(n.unites[0].prix !== p.unites[0].prix ? { prixVente: [p.unites[0].prix, n.unites[0].prix] } : {}) };
    } else {
      if (qb > p.stock) return dire(`Il ne reste que ${L.qteUnite(p.stock, p.unites[0].nom)}.`, true);
      n.stock = L.arrondiQte(p.stock - qb);
    }
    if (await enregistrer({ produits: [n], mouvements: [{ ...mouvement(p, entree ? qb : -qb, entree ? 'Entrée' : v.type, v.note.trim()), ...infos }] })) {
      // Un panier en cours reprend les nouveaux prix, sauf ceux que le vendeur a négociés.
      if (entree) for (const l of E.panier.filter((x) => x.produitId === p.id)) { const a = p.unites.find((x) => x.id === l.uniteId), b = n.unites.find((x) => x.id === l.uniteId); if (l.prix === L.prixUnite(a, E.tarif)) l.prix = L.prixUnite(b, E.tarif); }
      rendre(); fiche(p.id); dire('Stock mis à jour'); }
  };
  const inventaire = () => {
    const ps = filtrer();
    if (!ps.length) return dire('Aucun produit à compter avec ces filtres.', true);
    ouvrir('Inventaire', `<form data-f="inventaire"><p class="aide">Comptez et notez la quantité réelle. Laissez vide ce que vous n'avez pas compté.${E.categorie || E.cherche ? ' Seuls les produits filtrés sont affichés.' : ''}</p>
      <ul class="compte">${ps.map((p) => `<li><label><span><strong>${esc(p.nom)}</strong><small>Prévu : ${L.qteUnite(p.stock, esc(p.unites[0].nom))}</small></span><input data-p="${p.id}" inputmode="decimal" autocomplete="off" aria-label="Quantité comptée pour ${esc(p.nom)}, en ${esc(p.unites[0].nom)}"></label><small class="ecart"></small></li>`).join('')}</ul>
      <button class="principal large">Valider l'inventaire</button></form>`, 'large');
  };
  const ecartInventaire = (i) => {
    const p = produit(i.dataset.p), z = i.closest('li').querySelector('.ecart'), n = L.nombre(i.value);
    if (!i.value.trim()) { z.textContent = ''; return; }
    const d = L.arrondiQte(n - p.stock);
    z.textContent = !(n >= 0) ? 'Nombre non valable' : d === 0 ? 'Juste' : (d > 0 ? 'En plus : ' : 'Il manque ') + L.qteUnite(Math.abs(d), p.unites[0].nom);
    z.className = 'ecart ' + (d === 0 ? 'ok' : 'bas');
  };
  const sauverInventaire = async (f) => {
    const lus = $$('[data-p]', f).filter((i) => i.value.trim()).map((i) => [produit(i.dataset.p), L.nombre(i.value)]);
    if (!lus.length) return dire("Vous n'avez encore rien compté.", true);
    if (lus.some(([, n]) => !(n >= 0))) return dire('Corrigez les quantités non valables.', true);
    const ec = lus.map(([p, n]) => [p, L.arrondiQte(n), L.arrondiQte(n - p.stock)]).filter(([, , d]) => d);
    const valeur = ec.reduce((s, [p, , d]) => s + d * p.cout, 0);
    if (!(await demander("Valider l'inventaire ?", `${lus.length} ${L.pluriel('produit', lus.length)} ${lus.length > 1 ? 'comptés' : 'compté'}, ${ec.length} ${L.pluriel('écart', ec.length)}, soit ${L.argent(valeur)} au prix d'achat.`, 'Valider'))) return;
    if (await enregistrer({ produits: ec.map(([p, n]) => ({ ...p, stock: n })), mouvements: ec.map(([p, , d]) => mouvement(p, d, 'Inventaire')) })) { fermer(); rendre(); dire('Inventaire enregistré'); }
  };

  /* ---------- Import Excel ---------- */
  let imp = null;
  const formImport = () => {
    imp = null;
    ouvrir('Importer des produits', `<p>Choisissez un fichier Excel (.xlsx) ou CSV, avec un produit par ligne et les titres des colonnes en haut.</p>
      <div class="boutons"><button class="principal" data-a="choisir-import">Choisir un fichier</button><button class="secondaire" data-a="modele">Télécharger le modèle Excel</button></div>
      <p class="aide">Colonnes obligatoires : le nom et le prix de détail. Vous vérifierez la liste avant d'enregistrer.</p>`);
  };
  const choisirImport = () => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = '.xlsx,.xls,.csv,.txt,.tsv'; i.id = 'fichier-import'; i.hidden = true;
    $('#fichier-import')?.remove(); document.body.append(i);
    i.onchange = async () => {
      const f = i.files[0]; i.remove(); if (!f) return;
      try {
        const feuilles = await Importation.lire(f);
        const n = feuilles.findIndex((x) => Importation.colonnes(x.lignes[Importation.ligneTitres(x.lignes)]).nom >= 0);
        imp = { fichier: f.name, feuilles, modifier: false };
        choisirFeuille(Math.max(0, n)); ecranImport();
      } catch (e) { console.warn(e); dire(e.lisible ? e.message : "Impossible de lire ce fichier. Enregistrez-le de nouveau au format .xlsx ou CSV.", true); }
    };
    i.click();
  };
  const choisirFeuille = (n) => {
    imp.n = n; imp.lignes = imp.feuilles[n].lignes; imp.titres = Importation.ligneTitres(imp.lignes);
    imp.entete = Array.from(imp.lignes[imp.titres], (x) => String(x ?? '').trim());
    imp.col = Importation.colonnes(imp.entete);
  };
  const ecranImport = () => {
    const c = imp.col, titreCol = (i) => imp.entete[i] || 'Colonne ' + (i + 1), ouvert = $('#colonnes')?.open || c.nom < 0 || c.prix < 0;
    const pret = c.nom >= 0, r = imp.r = pret ? Importation.preparer(imp.lignes, imp.titres + 1, c, D.produits, imp.modifier) : null;
    const pl = (n, mot) => n + ' ' + L.pluriel(mot, n), n = r ? r.ajouts.length + r.modifs.length : 0;
    const liste = r ? [...r.ajouts.map((p) => [p, 'nouveau']), ...r.modifs.map((p) => [p, 'modifié'])] : [];
    ouvrir('Vérifier avant d\'importer', `<p class="aide">Fichier : ${esc(imp.fichier)}</p>
      ${imp.feuilles.length > 1 ? `<label>Feuille<select data-imp="feuille">${imp.feuilles.map((f, i) => `<option value="${i}"${i === imp.n ? ' selected' : ''}>${esc(f.nom)}</option>`).join('')}</select></label>` : ''}
      <details id="colonnes"${ouvert ? ' open' : ''}><summary>Colonnes reconnues : ${Object.values(c).filter((x) => x >= 0).length} sur ${Importation.CHAMPS.length}</summary><p class="aide">Corrigez si une colonne est mal choisie.</p><div class="deux">
        ${Importation.CHAMPS.map((x) => `<label>${esc(x.titre)}${x.cle === 'nom' || x.cle === 'prix' ? ' (obligatoire)' : ''}<select data-imp="${x.cle}"><option value="-1">Aucune</option>${imp.entete.map((_, i) => `<option value="${i}"${i === c[x.cle] ? ' selected' : ''}>${esc(titreCol(i))}</option>`).join('')}</select></label>`).join('')}</div></details>
      ${!pret ? '<p class="alerte">Choisissez la colonne qui contient le nom des produits.</p>' : `
      ${r.laisses.length || r.modifs.length || imp.modifier ? `<label>Produits déjà enregistrés<select data-imp="modifier"><option value="">Ne pas les modifier</option><option value="1"${imp.modifier ? ' selected' : ''}>Mettre à jour leurs prix et informations</option></select></label><p class="aide">Leur quantité en stock ne change jamais avec un import. Pour une livraison, utilisez « Entrée de stock ».</p>` : ''}
      <ul class="resume"><li><strong>${r.ajouts.length}</strong> à ajouter</li>${r.modifs.length ? `<li><strong>${r.modifs.length}</strong> à mettre à jour</li>` : ''}${r.laisses.length ? `<li><strong>${r.laisses.length}</strong> déjà là, non ${L.pluriel('modifié', r.laisses.length)}</li>` : ''}${r.refus.length ? `<li class="alerte"><strong>${r.refus.length}</strong> à corriger</li>` : ''}</ul>
      ${r.sansCout ? `<p class="alerte">${pl(r.sansCout, 'produit')} sans prix d'achat : le bénéfice affiché sera faux tant que ce prix manque.</p>` : ''}
      ${r.sansUnite ? `<p class="aide">${pl(r.sansUnite, 'produit')} sans unité : « pièce » sera utilisé.</p>` : ''}
      ${r.refus.length ? `<h3>Lignes qui ne seront pas importées</h3><ul class="histo">${r.refus.slice(0, 50).map((x) => `<li><span>${esc(x.nom)}<small>Ligne ${x.no} : ${esc(x.raison)}</small></span></li>`).join('')}</ul>${r.refus.length > 50 ? `<p class="aide">Et ${r.refus.length - 50} autres.</p>` : ''}` : ''}
      ${n ? `<h3>Aperçu</h3><ul class="histo">${liste.slice(0, 50).map(([p, t]) => `<li><span>${esc(p.nom)}<small>${t === 'nouveau' ? 'Stock : ' + L.qteUnite(p.stock, esc(p.unites[0].nom)) : 'Mise à jour'}${p.unites[1] ? `, ${esc(p.unites.at(-1).nom)} de ${L.qteUnite(p.unites.at(-1).facteur, esc(p.unites[0].nom))}` : ''}</small></span><strong>${L.argent(p.unites[0].prix)}</strong></li>`).join('')}</ul>${n > 50 ? `<p class="aide">Et ${n - 50} autres.</p>` : ''}
        <button class="principal large" data-a="valider-import">Importer ${pl(n, 'produit')}</button>` : '<p class="alerte">Aucun produit à importer.</p>'}`}
      <button class="lien" data-a="choisir-import">Choisir un autre fichier</button>`);
  };
  const validerImport = async () => {
    const { ajouts, modifs } = imp.r, n = ajouts.length + modifs.length;
    if (!(await enregistrer({ produits: [...ajouts, ...modifs], mouvements: ajouts.filter((p) => p.stock).map((p) => mouvement(p, p.stock, 'Stock de départ', 'Import Excel')) }))) return;
    const m = new Set(modifs.map((p) => p.id)); E.panier = E.panier.filter((l) => !m.has(l.produitId));
    imp = null; fermer(); E.vue = 'stock'; E.cherche = E.categorie = E.filtre = ''; rendre(); scrollTo(0, 0);
    dire(n + (n > 1 ? ' produits importés' : ' produit importé'));
  };
  const modele = async () => {
    const nom = 'modele-produits.xlsx';
    // Page ouverte par double-clic : la lecture directe est bloquée, le lien simple fonctionne.
    if (!location.protocol.startsWith('http')) { const a = document.createElement('a'); a.href = nom; a.download = nom; a.click(); return; }
    try { const r = await fetch(nom); if (!r.ok) throw new Error(r.status); await telecharger(nom, await r.blob(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); }
    catch (e) { console.warn(e); dire('Le modèle ne peut pas être téléchargé. Vérifiez la connexion et réessayez.', true); }
  };

  /* ---------- Clients ---------- */
  const vueClients = () => `<h1>Clients</h1><div class="outils">${recherche('Chercher un client')}<button class="principal" data-a="client">Ajouter un client</button></div><div id="liste"></div>`;
  const listeClients = () => {
    if (!D.clients.length) return '<p class="vide">Aucun client. Ajoutez ceux qui achètent à crédit pour suivre leurs dettes.</p>';
    const cs = D.clients.filter((c) => L.cherche(E.cherche, c.nom, c.tel, c.metier)).map((c) => [c, solde(c.id)]).sort((a, b) => b[1] - a[1] || a[0].nom.localeCompare(b[0].nom, 'fr'));
    if (!cs.length) return '<p class="vide">Aucun client ne correspond.</p>';
    return `<ul class="lignes">${cs.map(([c, s]) => `<li><button class="ligne" data-a="fiche-client" data-id="${c.id}"><span class="grand"><strong>${esc(c.nom)}</strong><small>${esc([c.metier, c.tel].filter(Boolean).join(', '))}</small></span><span class="prix ${s > 0 ? 'bas' : ''}">${s ? L.argent(Math.abs(s)) : 'À jour'}<small>${s > 0 ? 'à payer' : s < 0 ? 'avoir' : ''}</small></span></button></li>`).join('')}</ul>`;
  };
  const ficheClient = (id) => {
    const c = client(id), s = solde(id);
    const h = [...D.ventes.filter((v) => v.clientId === id).map((v) => ({ ts: v.ts, v })), ...D.paiements.filter((p) => p.clientId === id && !p.annule).map((p) => ({ ts: p.ts + 1, p }))].sort((a, b) => b.ts - a.ts);
    ouvrir(c.nom, `<p>${esc([c.metier, c.tel].filter(Boolean).join(', '))}</p><div class="total"><span>${s > 0 ? 'Doit' : s < 0 ? 'Avoir du client' : 'Compte à jour'}</span><strong>${s ? L.argent(Math.abs(s)) : ''}</strong></div>
      <div class="boutons">${s > 0 ? `<button class="principal" data-a="payer" data-id="${id}">Encaisser un paiement</button>${c.tel ? `<button class="secondaire" data-a="relance" data-id="${id}">Rappel WhatsApp</button>` : ''}` : ''}<button class="secondaire" data-a="client" data-id="${id}">Modifier</button></div>
      <h3>Historique</h3>${h.length ? `<ul class="histo">${h.map(({ v, p }) => (v
        ? `<li><button class="lien" data-a="recu" data-id="${v.id}">Reçu n° ${v.no}</button><span><small>${dateCourte(v.ts)}${v.annulee ? ', annulée' : ''}</small></span><strong class="${v.annulee ? 'barre' : ''}">${L.argent(v.total)}</strong></li>`
        : `<li><span>Paiement ${esc(p.mode)}<small>${dateCourte(p.ts)}</small></span><strong class="plus">−${L.argent(p.montant)}</strong></li>`)).join('')}</ul>` : '<p>Aucun achat pour le moment.</p>'}`);
  };
  const formClient = (id) => {
    const c = id ? client(id) : {};
    ouvrir(id ? 'Modifier le client' : 'Nouveau client', `<form data-f="client" data-id="${id || ''}"><label>Nom<input name="nom" required value="${esc(c.nom)}" autocomplete="off"></label><label>Téléphone<input name="tel" inputmode="tel" value="${esc(c.tel)}" autocomplete="off"></label><label>Métier<input name="metier" value="${esc(c.metier)}" placeholder="Maçon" autocomplete="off"></label><button class="principal large">${id ? 'Enregistrer' : 'Ajouter le client'}</button></form>`);
  };
  const sauverClient = async (f) => {
    const v = Object.fromEntries(new FormData(f)), id = f.dataset.id || L.id();
    if (!v.nom.trim()) return dire('Indiquez le nom du client.', true);
    if (await enregistrer({ clients: [{ id, nom: v.nom.trim(), tel: v.tel.trim(), metier: v.metier.trim() }] })) { rendre(); ficheClient(id); dire('Client enregistré'); }
  };
  const formPaiement = (id) => {
    const s = solde(id);
    ouvrir('Paiement de ' + client(id).nom, `<form data-f="paiement" data-id="${id}"><div class="total"><span>Doit</span><strong>${L.argent(s)}</strong></div><label>Montant reçu (F)<input name="montant" required inputmode="numeric" autocomplete="off"></label>
      <fieldset><legend>Mode de paiement</legend><div class="modes">${MODES.map((x, i) => `<label><input type="radio" name="mode" value="${x}"${i ? '' : ' checked'}><span>${x}</span></label>`).join('')}</div></fieldset><button class="principal large">Encaisser</button></form>`);
  };
  const sauverPaiement = async (f) => {
    const v = Object.fromEntries(new FormData(f)), id = f.dataset.id, m = Math.round(L.nombre(v.montant)), s = solde(id);
    if (!(m > 0) || m > s) return dire('Le montant doit être compris entre 1 F et ' + L.argent(s) + '.', true);
    if (await enregistrer({ paiements: [{ id: L.id(), ts: Date.now(), clientId: id, venteId: null, montant: m, mode: v.mode, annule: false }] })) { rendre(); ficheClient(id); dire('Paiement enregistré'); }
  };

  /* ---------- Ventes ---------- */
  const vueVentes = () => `<h1>Ventes</h1><div class="outils">${recherche('Chercher un client, un produit, un n° de reçu')}</div><div id="liste"></div>`;
  const listeVentes = () => {
    if (!D.ventes.length) return '<p class="vide">Aucune vente pour le moment. Elles apparaîtront ici dès la première.</p>';
    const vs = D.ventes.filter((v) => L.cherche(E.cherche, v.no, client(v.clientId)?.nom || '', ...v.lignes.map((l) => l.nom))).sort((a, b) => b.ts - a.ts);
    if (!vs.length) return '<p class="vide">Aucune vente ne correspond.</p>';
    let j = '', h = '';
    for (const v of vs.slice(0, 300)) {
      if (L.jour(v.ts) !== j) {
        j = L.jour(v.ts);
        const t = vs.filter((x) => L.jour(x.ts) === j && !x.annulee).reduce((s, x) => s + x.total, 0);
        h += `${h ? '</ul>' : ''}<h2 class="jour"><span>${dateLongue(v.ts)}</span><span>${L.argent(t)}</span></h2><ul class="lignes">`;
      }
      h += `<li><button class="ligne" data-a="recu" data-id="${v.id}"><span class="grand"><strong>${esc(client(v.clientId)?.nom || 'Client de passage')}</strong><small>N° ${v.no} à ${heure(v.ts)} : ${esc(v.lignes.map((l) => l.nom).join(', '))}</small></span><span class="prix ${v.annulee ? 'barre' : ''}">${L.argent(v.total)}<small>${v.annulee ? 'annulée' : v.recu < v.total ? L.argent(v.total - v.recu) + ' à crédit' : ''}</small></span></button></li>`;
    }
    return h + '</ul>' + (vs.length > 300 ? '<p class="aide">Les 300 ventes les plus récentes sont affichées. Utilisez la recherche pour les autres.</p>' : '');
  };

  /* ---------- Bilan ---------- */
  const vueBilan = () => {
    const t = Date.now(), b = L.bilan(D.ventes, D.paiements, L.debutPeriode(E.periode, t));
    const dettes = D.clients.map((c) => solde(c.id)).filter((s) => s > 0), bas = actifs().filter((p) => L.etat(p) !== 'ok');
    const valeur = D.produits.reduce((s, p) => s + Math.max(0, p.stock) * p.cout, 0);
    const jours = [...Array(7)].map((_, i) => { const d = L.debutJour(t, i - 6), f = L.debutJour(t, i - 5); return { d, m: D.ventes.filter((v) => !v.annulee && v.ts >= d && v.ts < f).reduce((s, v) => s + v.total, 0) }; });
    const max = Math.max(1, ...jours.map((x) => x.m)), s = reglages().sauvegarde || 0;
    const rappel = D.ventes.length && t - s > 7 * 86400000;
    return `<div class="bilan-tete"><h1>Bilan</h1><div class="bascule" role="group" aria-label="Période">${[['jour', "Aujourd'hui"], ['semaine', '7 jours'], ['mois', 'Ce mois']].map(([v, x]) => `<button data-a="periode" data-v="${v}" aria-pressed="${E.periode === v}">${x}</button>`).join('')}</div></div>
      ${rappel ? `<div class="avis"><p>${s ? 'Dernière sauvegarde le ' + new Date(s).toLocaleDateString('fr-FR') + '.' : "Aucune sauvegarde n'a encore été faite."} Si cet appareil est perdu, les données le sont aussi.</p><button class="secondaire" data-a="sauvegarder">Sauvegarder</button></div>` : ''}
      <div class="grille"><section><h2>Activité</h2><dl><div><dt>Ventes (${b.nombre})</dt><dd>${L.argent(b.ventes)}</dd></div><div><dt>Bénéfice sur ces ventes</dt><dd>${L.argent(b.benefice)}</dd></div><div class="fort"><dt>Argent encaissé</dt><dd>${L.argent(b.totalEncaisse)}</dd></div>${Object.entries(b.encaisse).map(([m, x]) => `<div class="sous"><dt>${esc(m)}</dt><dd>${L.argent(x)}</dd></div>`).join('')}</dl></section>
      <section><h2>Situation actuelle</h2><dl><div><dt>Dettes des clients (${dettes.length})</dt><dd>${L.argent(dettes.reduce((x, y) => x + y, 0))}</dd></div><div><dt>Valeur du stock au prix d'achat</dt><dd>${L.argent(valeur)}</dd></div></dl></section>
      <section><h2>Ventes des 7 derniers jours</h2><ol class="barres">${jours.map((x) => `<li><span>${new Date(x.d).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' })}</span><i><b style="width:${(x.m / max) * 100}%"></b></i><span>${L.argent(x.m)}</span></li>`).join('')}</ol></section>
      <section><h2>Produits les plus vendus</h2>${b.articles.length ? `<ol class="rang">${b.articles.slice(0, 6).map((a) => `<li><span>${esc(a.nom)}<small>${L.qteUnite(a.qte, esc(a.unite))}</small></span><strong>${L.argent(a.montant)}</strong></li>`).join('')}</ol>` : '<p>Aucune vente sur cette période.</p>'}</section>
      <section class="pleine"><h2>À commander</h2>${bas.length ? `<ul class="lignes">${bas.map((p) => `<li><button class="ligne stock" data-a="fiche" data-id="${p.id}"><span class="grand"><strong>${esc(p.nom)}</strong><small>Seuil ${L.qteUnite(p.seuil, esc(p.unites[0].nom))}</small></span><span class="jauge">${ruban(p)}</span><span class="prix ${L.etat(p)}">${p.stock === 0 ? 'Rupture' : L.qteUnite(p.stock, esc(p.unites[0].nom))}</span></button></li>`).join('')}</ul>` : "<p>Tous les produits sont au-dessus de leur seuil d'alerte.</p>"}</section></div>`;
  };

  /* ---------- Réglages ---------- */
  const formReglages = () => {
    const r = reglages();
    ouvrir('Réglages', `<form data-f="reglages"><h3>Boutique</h3><label>Nom<input name="nom" value="${esc(r.nom)}"></label><label>Adresse<input name="adresse" value="${esc(r.adresse)}"></label><div class="deux"><label>Téléphone<input name="tel" inputmode="tel" value="${esc(r.tel)}"></label><label>Deuxième téléphone<input name="tel2" inputmode="tel" value="${esc(r.tel2)}" placeholder="Facultatif"></label></div><label>Message en bas du reçu<input name="pied" value="${esc(r.pied)}"></label><button class="principal">Enregistrer</button></form>
      <section><h3>Sauvegarde</h3><p>Les données sont seulement sur cet appareil. Gardez une copie ailleurs, par exemple sur Google Drive.${r.sauvegarde ? ' Dernière sauvegarde : ' + dateCourte(r.sauvegarde) + '.' : ''}</p><div class="boutons"><button class="principal" data-a="sauvegarder">Sauvegarder</button><button class="secondaire" data-a="restaurer">Restaurer une sauvegarde</button><button class="secondaire" data-a="excel">Exporter le stock pour Excel</button></div></section>
      <section><h3>Mode vendeur</h3><p>Cache les prix d'achat, les bénéfices, le bilan et l'annulation des ventes. Un code permet d'en sortir. C'est une protection simple, pas un vrai compte sécurisé.</p>
      ${r.code ? '<button class="secondaire" data-a="retirer-code">Supprimer le code</button>' : '<form data-f="code" class="deux bas-aligne"><label>Code à 4 chiffres<input name="code" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required autocomplete="off"></label><button class="secondaire">Créer le code</button></form>'}</section>
      <section><h3>Données</h3><div class="boutons">${D.produits.length ? '' : '<button class="secondaire" data-a="exemple">Charger l\'exemple</button>'}<button class="danger" data-a="effacer">Tout effacer</button></div></section>`);
  };
  const empreinte = async (code) => {
    if (!crypto.subtle) return 'c' + code; // page ouverte sans HTTPS
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('quincaillerie:' + code)))].map((x) => x.toString(16).padStart(2, '0')).join('');
  };
  const mode = (vendeur) => { E.vendeur = vendeur; try { localStorage.setItem('gestion-quincaillerie-vendeur', vendeur ? '1' : ''); } catch (e) { /* stockage bloqué */ } if (vendeur && E.vue === 'bilan') E.vue = 'vendre'; };
  const telecharger = async (nom, contenu, type) => {
    const f = new File([contenu], nom, { type });
    // Sur iPhone, le partage permet d'enregistrer dans Fichiers ou d'envoyer la copie.
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [f] })) {
      try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = nom; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    return true;
  };
  const sauvegarder = async () => {
    const ts = Date.now(), r = { ...reglages(), sauvegarde: ts };
    const donnees = { ...D, reglages: [{ ...r, code: '' }] };
    if (!(await telecharger('quincaillerie-' + L.jour(ts) + '.json', JSON.stringify({ application: 'gestion-quincaillerie', version: 1, date: new Date(ts).toISOString(), donnees }), 'application/json'))) return;
    if (await enregistrer({ reglages: [r] })) { rendre(); if ($('#fenetre').open) formReglages(); dire('Sauvegarde créée'); }
  };
  const restaurer = async (fichier) => {
    let d; try { d = JSON.parse(await fichier.text()); } catch (e) { d = null; }
    const err = L.verifieSauvegarde(d); if (err) return dire(err, true);
    const o = d.donnees;
    if (!(await demander('Restaurer cette sauvegarde ?', `Elle contient ${o.produits.length} produits, ${o.ventes.length} ventes et ${o.clients.length} clients. Elle remplace toutes les données de cet appareil.`, 'Remplacer les données', true))) return;
    if (await enregistrer(Object.fromEntries(Stockage.TABLES.map((t) => [t, o[t]])), { vider: true })) { E.panier = []; fermer(); rendre(); dire('Sauvegarde restaurée'); }
  };

  /* ---------- Actions ---------- */
  const RESERVE = new Set(['produit', 'entree', 'sortie', 'archiver', 'inventaire', 'annuler-vente', 'reglages', 'sauvegarder', 'restaurer', 'excel', 'effacer', 'exemple', 'retirer-code', 'importer', 'choisir-import', 'valider-import', 'modele', 'prix-conseille']);
  const A = {
    vue: (b) => { E.vue = b.dataset.v; E.cherche = ''; E.categorie = ''; E.filtre = ''; E.panierOuvert = false; rendre(); scrollTo(0, 0); },
    fermer, ajouter: (b) => ajouter(b.dataset.id),
    panier: () => { E.panierOuvert = !E.panierOuvert; $('.vente').classList.toggle('panier-ouvert', E.panierOuvert); panier(); scrollTo(0, 0); },
    'vider-panier': () => { E.panier = []; E.panierOuvert = false; rendre(); },
    tarif: (b) => { E.tarif = b.dataset.v; E.panier.forEach((l) => poserUnite(l, produit(l.produitId).unites.find((u) => u.id === l.uniteId))); listes(); },
    retirer: (b) => { E.panier.splice(b.dataset.i, 1); if (!E.panier.length && E.panierOuvert) { E.panierOuvert = false; rendre(); } else panier(); },
    billet: (b) => { const f = $('form[data-f=vente]'), v = b.dataset.v; f.recu.value = v; f.dataset.touche = '1'; calculVente(); $(`#billets [data-v="${v}"]`)?.focus(); },
    encaisser, recu: (b) => recu(b.dataset.id),
    imprimer: (b) => { $('#impression').innerHTML = recuHTML(D.ventes.find((v) => v.id === b.dataset.id)); print(); },
    whatsapp: (b) => { const v = D.ventes.find((x) => x.id === b.dataset.id); whatsapp(client(v.clientId)?.tel, recuTexte(v)); },
    'annuler-vente': (b) => annulerVente(b.dataset.id),
    produit: (b) => formProduit(b.dataset.id), fiche: (b) => fiche(b.dataset.id),
    'ajouter-unite': () => $('#unites').insertAdjacentHTML('beforeend', ligneUnite()), 'retirer-unite': (b) => b.closest('.unite').remove(),
    entree: (b) => formMouvement(b.dataset.id, 'entree'), sortie: (b) => formMouvement(b.dataset.id, 'sortie'),
    archiver: async (b) => {
      const p = produit(b.dataset.id);
      if (!p.archive && !(await demander('Retirer ' + p.nom + ' ?', "Il ne sera plus proposé à la vente. Son historique est gardé et vous pourrez le remettre en vente.", 'Retirer', true))) return;
      if (await enregistrer({ produits: [{ ...p, archive: !p.archive }] })) { E.panier = E.panier.filter((l) => l.produitId !== p.id); if (p.archive) E.filtre = ''; fermer(); rendre(); dire(p.archive ? 'Produit remis en vente' : 'Produit retiré'); }
    },
    'prix-conseille': prixConseille, importer: formImport, 'choisir-import': choisirImport, 'valider-import': validerImport, modele,
    inventaire, client: (b) => formClient(b.dataset.id), 'fiche-client': (b) => ficheClient(b.dataset.id), payer: (b) => formPaiement(b.dataset.id),
    relance: (b) => { const c = client(b.dataset.id); whatsapp(c.tel, `Bonjour ${c.nom}, votre compte chez ${reglages().nom || 'nous'} présente un reste à payer de ${L.argent(solde(c.id)).replace(/\u00a0/g, ' ')}. Merci de passer à la boutique quand vous pourrez.`); },
    periode: (b) => { E.periode = b.dataset.v; rendre(); },
    reglages: formReglages, sauvegarder, restaurer: () => $('#fichier').click(),
    excel: () => telecharger('stock-' + L.jour(Date.now()) + '.csv', L.csv([['Référence', 'Produit', 'Catégorie', 'Marque', 'Stock', 'Unité', 'Seuil', "Prix d'achat", 'Prix de détail', 'Prix de gros', 'Valeur du stock'], ...actifs().map((p) => [p.ref, p.nom, p.categorie, p.marque, p.stock, p.unites[0].nom, p.seuil, Math.round(p.cout * 100) / 100, p.unites[0].prix, p.unites[0].gros || '', Math.round(p.stock * p.cout)])]), 'text/csv'),
    exemple: async () => {
      if (D.produits.length || D.ventes.length || D.clients.length) return dire("L'exemple se charge seulement dans une application vide.", true);
      if (await enregistrer(donneesExemple(Date.now()))) { if ($('#fenetre').open) fermer(); rendre(); dire('Exemple chargé'); }
    },
    effacer: async () => {
      if (!(await demander('Tout effacer ?', "Produits, ventes, clients et réglages seront supprimés définitivement de cet appareil. Faites d'abord une sauvegarde si vous voulez les garder.", 'Tout effacer', true))) return;
      if (await enregistrer({}, { vider: true })) { E.panier = []; E.vue = 'vendre'; fermer(); rendre(); dire('Données effacées'); }
    },
    'retirer-code': async () => { if (await enregistrer({ reglages: [{ ...reglages(), code: '' }] })) { rendre(); formReglages(); dire('Code supprimé'); } },
    verrouiller: () => { mode(true); rendre(); dire('Mode vendeur activé'); },
    deverrouiller: () => ouvrir('Quitter le mode vendeur', '<form data-f="deverrouiller"><label>Code du gérant<input name="code" type="password" inputmode="numeric" maxlength="4" required autocomplete="off"></label><button class="principal large">Déverrouiller</button></form>'),
  };
  const F = {
    vente: validerVente, produit: sauverProduit, entree: (f) => sauverMouvement(f, true), sortie: (f) => sauverMouvement(f, false), inventaire: sauverInventaire, client: sauverClient, paiement: sauverPaiement,
    reglages: async (f) => { const v = Object.fromEntries(new FormData(f)); for (const k in v) v[k] = v[k].trim(); if (await enregistrer({ reglages: [{ ...reglages(), ...v }] })) { rendre(); dire('Réglages enregistrés'); } },
    code: async (f) => { if (await enregistrer({ reglages: [{ ...reglages(), code: await empreinte(f.code.value) }] })) { rendre(); formReglages(); dire('Code créé. Notez-le.'); } },
    deverrouiller: async (f) => { if ((await empreinte(f.code.value)) !== reglages().code) { f.code.value = ''; return dire('Code incorrect.', true); } mode(false); fermer(); rendre(); },
  };

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]'); if (!b || (E.vendeur && RESERVE.has(b.dataset.a))) return;
    A[b.dataset.a](b);
  });
  document.addEventListener('submit', (e) => { e.preventDefault(); F[e.target.dataset.f](e.target); });
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'recherche') { E.cherche = t.value; const l = $('#liste'); l.innerHTML = { vendre: listeVendre, stock: listeStock, clients: listeClients, ventes: listeVentes }[E.vue](); marquer(); }
    else if (t.dataset.p) ecartInventaire(t);
    else if (t.closest('form[data-f=vente]')) calculVente(e);
    else if (t.closest('form[data-f=entree]')) calculEntree();
  });
  // Toucher un montant le sélectionne : on tape le nouveau sans effacer l'ancien.
  document.addEventListener('focusin', (e) => { const t = e.target; if (t.matches('form[data-f=vente] :is([name=recu], [name=remise])')) setTimeout(() => { if (document.activeElement === t) t.setSelectionRange(0, t.value.length); }, 0); });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'categorie') { E.categorie = t.value; listes(); }
    else if (t.id === 'filtre') { E.filtre = t.value; listes(); }
    else if (t.id === 'fichier') { const f = t.files[0]; t.value = ''; if (f) restaurer(f); }
    else if (t.dataset.imp) {
      const k = t.dataset.imp;
      if (k === 'feuille') choisirFeuille(Number(t.value)); else if (k === 'modifier') imp.modifier = !!t.value; else imp.col[k] = Number(t.value);
      const y = $('#fenetre').scrollTop; ecranImport(); $('#fenetre').scrollTop = y;
    }
    else if (t.dataset.l) {
      const l = E.panier[t.dataset.i], n = L.nombre(t.value);
      if (t.dataset.l === 'unite') poserUnite(l, produit(l.produitId).unites.find((u) => u.id === t.value));
      else if (t.dataset.l === 'qte') { if (L.arrondiQte(n) > 0) l.qte = L.arrondiQte(n); else dire('La quantité doit être supérieure à 0.', true); }
      else if (n >= 0) l.prix = Math.round(n); else dire("Le prix n'est pas valable.", true);
      redessinerPanier();
    }
  });

  // Toucher « Encaisser » juste après une saisie déclenche d'abord « change » : redessiner pendant
  // l'appui remplacerait le bouton et le clic serait perdu. On attend donc la fin de l'appui.
  let appui = false, attente = false;
  const redessinerPanier = () => { attente = true; setTimeout(() => { if (attente && !appui) { attente = false; panier(); } }, 60); };
  document.addEventListener('pointerdown', () => { appui = true; }, true);
  for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, () => { appui = false; if (attente) redessinerPanier(); }, true);

  /* ---------- Démarrage ---------- */
  (async () => {
    try { await Stockage.ouvrir(); D = await Stockage.lire(); }
    catch (e) {
      console.error(e);
      $('#vue').innerHTML = '<div class="vide"><h2>Impossible d\'enregistrer sur cet appareil</h2><p>Quittez la navigation privée, fermez les autres onglets de l\'application, puis rechargez la page.</p></div>';
      return;
    }
    try { E.vendeur = !!reglages().code && localStorage.getItem('gestion-quincaillerie-vendeur') === '1'; } catch (e) { /* stockage bloqué */ }
    Stockage.surChangement(async () => { D = await Stockage.lire(); if (!$('#fenetre').open) rendre(); });
    rendre();
    navigator.storage?.persist?.();
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(console.error);
  })();
})();
