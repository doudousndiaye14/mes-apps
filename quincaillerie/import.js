/* Lecture d'un fichier Excel (.xlsx) ou CSV et préparation de l'import des produits. */
(function (root) {
  'use strict';
  const L = typeof module !== 'undefined' ? require('./logique.js') : root.L;
  const I = {};
  const erreur = (t) => Object.assign(new Error(t), { lisible: true });

  // Pour chaque champ : son nom à l'écran et les titres de colonne reconnus (sans accents, en minuscules).
  I.CHAMPS = [
    ['nom', 'Nom du produit', ['nom', 'nom du produit', 'produit', 'produits', 'article', 'articles', 'designation', 'libelle', 'description', 'nom article']],
    ['categorie', 'Catégorie', ['categorie', 'famille', 'rayon', 'type']],
    ['ref', 'Référence', ['reference', 'ref', 'code', 'code article', 'code produit', 'sku']],
    ['marque', 'Marque', ['marque', 'fabricant']],
    ['unite', 'Unité', ['unite', 'unite de vente', 'plus petite unite', 'plus petite unite vendue', 'conditionnement', 'u']],
    ['prix', 'Prix de détail', ['prix de detail', 'prix detail', 'prix de vente', 'prix vente', 'prix', 'prix unitaire', 'pu', 'pv', 'p.u', 'p.v']],
    ['gros', 'Prix de gros', ['prix de gros', 'prix gros', 'prix grossiste']],
    ['cout', "Prix d'achat", ["prix d'achat", 'prix achat', "prix d achat", 'cout', "cout d'achat", 'prix de revient', 'pa', 'p.a']],
    ['stock', 'Quantité en stock', ['quantite en stock', 'stock', 'quantite', 'qte', 'qte en stock', 'stock actuel', 'quantites', 'en stock']],
    ['seuil', "Seuil d'alerte", ["seuil d'alerte", 'seuil', 'stock minimum', 'stock mini', 'stock min', 'minimum']],
    ['unite2', 'Autre unité', ['autre unite', 'deuxieme unite', 'unite 2', 'grande unite']],
    ['facteur2', "Contenance de l'autre unité", ["contenance de l'autre unite", 'contient', 'contenance']],
    ['prix2', "Prix de détail de l'autre unité", ["prix de detail de l'autre unite", 'prix autre unite', 'prix 2']],
    ['gros2', "Prix de gros de l'autre unité", ["prix de gros de l'autre unite", 'prix de gros 2']],
  ].map(([cle, titre, alias]) => ({ cle, titre, alias }));

  // « Prix d'achat (F CFA) * » devient « prix d'achat ».
  const titre = (s) => L.normal(s).replace(/[’`´]/g, "'").replace(/\(.*?\)|\*|:/g, ' ').replace(/\b(f ?cfa|cfa|xof)\b/g, ' ').replace(/\s+/g, ' ').trim();

  I.colonnes = (entete) => {
    const t = entete.map(titre), pris = new Set(), r = {};
    // On cherche dans l'ordre des alias, du plus précis au plus vague.
    for (const c of I.CHAMPS) {
      let k = -1;
      for (const a of c.alias) { k = t.findIndex((x, i) => x === a && !pris.has(i)); if (k >= 0) break; }
      if (k >= 0) pris.add(k);
      r[c.cle] = k;
    }
    return r;
  };
  // La ligne de titres n'est pas toujours la première (nom de la boutique, date...).
  I.ligneTitres = (lignes) => {
    let meilleure = -1, score = 1;
    lignes.slice(0, 20).forEach((l, i) => {
      const n = Object.values(I.colonnes(l)).filter((x) => x >= 0).length;
      if (n > score) { score = n; meilleure = i; }
    });
    return meilleure >= 0 ? meilleure : Math.max(0, lignes.findIndex((l) => l.filter((c) => String(c).trim()).length > 1));
  };

  // Lit « 3 800 F ». Un prix en francs CFA n'a pas de centimes : « 3.800 » et « 3,800 » valent 3800.
  I.valeur = (v, prix) => {
    if (typeof v === 'number') return v;
    let s = String(v ?? '').trim();
    if (!s) return null;
    s = s.replace(/\s*(f\s*cfa|fcfa|cfa|xof|frs?|f)\.?$/i, '');
    if (prix && /^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, '');
    return L.nombre(s);
  };

  /* lignes : tableau de tableaux ; col : { champ: indice } ; existants : produits déjà enregistrés.
     Renvoie ce qui serait ajouté, modifié, laissé, ou refusé avec la raison. Rien n'est enregistré ici. */
  I.preparer = (lignes, debut, col, existants, modifier) => {
    const r = { ajouts: [], modifs: [], laisses: [], refus: [], sansCout: 0, sansUnite: 0 };
    const parRef = new Map(), parNom = new Map(), vus = new Map();
    for (const p of existants) { if (p.ref) parRef.set(L.normal(p.ref), p); parNom.set(L.normal(p.nom.trim()), p); }
    for (let i = debut; i < lignes.length; i++) {
      const l = lignes[i], no = i + 1;
      if (!l || !l.some((c) => String(c ?? '').trim())) continue;
      const texte = (k) => (col[k] >= 0 ? String(l[col[k]] ?? '').replace(/\s+/g, ' ').trim() : '');
      const nb = (k, prix) => (col[k] >= 0 ? I.valeur(l[col[k]], prix) : null);
      const nom = texte('nom'), ref = texte('ref');
      const refuser = (raison) => r.refus.push({ no, nom: nom || '(sans nom)', raison });
      if (!nom) { refuser('le nom manque'); continue; }
      const v = { prix: nb('prix', true), gros: nb('gros', true), cout: nb('cout', true), stock: nb('stock'), seuil: nb('seuil'), facteur2: nb('facteur2'), prix2: nb('prix2', true), gros2: nb('gros2', true) };
      const faux = Object.keys(v).find((k) => v[k] !== null && !(v[k] >= 0));
      if (faux) { refuser(I.CHAMPS.find((c) => c.cle === faux).titre + ' : « ' + texte(faux) + " » n'est pas une valeur correcte"); continue; }
      const cles = ['n:' + L.normal(nom), ...(ref ? ['r:' + L.normal(ref)] : [])], double = cles.find((k) => vus.has(k));
      if (double) { refuser((double[0] === 'n' ? 'même nom' : 'même référence') + ' que la ligne ' + vus.get(double)); continue; }

      const ancien = (ref && parRef.get(L.normal(ref))) || parNom.get(L.normal(nom));
      const unite = texte('unite'), unite2 = texte('unite2');
      let u2 = null;
      if (unite2) {
        const deja = ancien && ancien.unites.slice(1).find((u) => L.normal(u.nom) === L.normal(unite2));
        u2 = { id: deja ? deja.id : L.id(), nom: deja ? deja.nom : unite2, facteur: v.facteur2 || (deja ? deja.facteur : 0), prix: Math.round(v.prix2 || (deja ? deja.prix : 0)), gros: Math.round(v.gros2 ?? (deja ? deja.gros : 0)) };
      }
      const u2Fausse = u2 && (!(u2.facteur > 0) || !(u2.prix > 0) || L.normal(u2.nom) === L.normal(unite || (ancien ? ancien.unites[0].nom : 'pièce')));

      if (ancien) {
        if (ancien.archive) { refuser('produit retiré de la vente : remettez-le en vente avant'); continue; }
        if (!modifier) { cles.forEach((k) => vus.set(k, no)); r.laisses.push({ no, nom: ancien.nom }); continue; }
        if (unite && L.normal(unite) !== L.normal(ancien.unites[0].nom)) { refuser(`compté en ${ancien.unites[0].nom} dans l'application, en ${unite} dans le fichier`); continue; }
        if (u2Fausse) { refuser("l'autre unité doit avoir un nom différent, une contenance et un prix"); continue; }
        const b = ancien.unites[0];
        const unites = [{ ...b, prix: v.prix ? Math.round(v.prix) : b.prix, gros: v.gros === null ? b.gros : Math.round(v.gros) }, ...ancien.unites.slice(1).filter((u) => !u2 || u.id !== u2.id), ...(u2 ? [u2] : [])];
        // Une case vide garde l'ancienne valeur. Le stock n'est jamais modifié par un import.
        r.modifs.push({ ...ancien, nom, ref: ref || ancien.ref, categorie: texte('categorie') || ancien.categorie, marque: texte('marque') || ancien.marque, cout: v.cout === null ? ancien.cout : v.cout, dernierCout: v.cout === null ? L.dernierCout(ancien) : v.cout, seuil: v.seuil === null ? ancien.seuil : L.arrondiQte(v.seuil), unites });
      } else {
        if (!(v.prix > 0)) { refuser('le prix de détail manque'); continue; }
        if (u2Fausse) { refuser("l'autre unité doit avoir un nom différent, une contenance et un prix"); continue; }
        if (!v.cout) r.sansCout++;
        if (!unite) r.sansUnite++;
        r.ajouts.push({
          id: L.id(), nom, ref, categorie: texte('categorie'), marque: texte('marque'), cout: v.cout || 0, dernierCout: v.cout || 0, seuil: L.arrondiQte(v.seuil || 0), stock: L.arrondiQte(v.stock || 0), archive: false,
          unites: [{ id: L.id(), nom: unite || 'pièce', facteur: 1, prix: Math.round(v.prix), gros: Math.round(v.gros || 0) }, ...(u2 ? [u2] : [])],
        });
      }
      cles.forEach((k) => vus.set(k, no));
    }
    return r;
  };

  /* ---------- CSV ---------- */
  I.lireCSV = (texte) => {
    texte = texte.replace(/^\ufeff/, '');
    const sep1 = /^sep=(.)\r?\n/i.exec(texte);
    if (sep1) texte = texte.slice(sep1[0].length);
    const tete = texte.split(/\r?\n/).slice(0, 5).join('\n');
    const sep = sep1 ? sep1[1] : [';', '\t', ','].map((s) => [s, tete.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
    const lignes = [[]];
    let c = '', dans = false;
    for (let i = 0; i < texte.length; i++) {
      const x = texte[i];
      if (dans) { if (x === '"') { if (texte[i + 1] === '"') { c += '"'; i++; } else dans = false; } else c += x; }
      else if (x === '"' && !c) dans = true;
      else if (x === sep) { lignes.at(-1).push(c); c = ''; }
      else if (x === '\n' || x === '\r') { if (x === '\r' && texte[i + 1] === '\n') i++; lignes.at(-1).push(c); c = ''; lignes.push([]); }
      else c += x;
    }
    lignes.at(-1).push(c);
    return lignes;
  };

  /* ---------- Excel : un .xlsx est une archive zip de fichiers XML ---------- */
  const ouvrirZip = (octets) => {
    const v = new DataView(octets.buffer, octets.byteOffset, octets.byteLength), td = new TextDecoder();
    let f = octets.length - 22;
    while (f >= 0 && v.getUint32(f, true) !== 0x06054b50) f--;
    if (f < 0) throw erreur('Ce fichier est abîmé ou incomplet.');
    const fichiers = new Map();
    let p = v.getUint32(f + 16, true);
    for (let n = v.getUint16(f + 10, true); n > 0; n--) {
      if (v.getUint32(p, true) !== 0x02014b50) throw erreur('Ce fichier est abîmé ou incomplet.');
      const ln = v.getUint16(p + 28, true);
      fichiers.set(td.decode(octets.subarray(p + 46, p + 46 + ln)), { methode: v.getUint16(p + 10, true), taille: v.getUint32(p + 20, true), ici: v.getUint32(p + 42, true) });
      p += 46 + ln + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return async (nom) => {
      const e = fichiers.get(nom); if (!e) return null;
      const d = e.ici + 30 + v.getUint16(e.ici + 26, true) + v.getUint16(e.ici + 28, true), brut = octets.subarray(d, d + e.taille);
      if (e.methode === 0) return td.decode(brut);
      if (typeof DecompressionStream === 'undefined') throw erreur("Ce navigateur est trop ancien pour lire Excel. Mettez-le à jour, ou enregistrez le fichier au format CSV.");
      return new Response(new Blob([brut]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    };
  };
  const xml = (t) => new DOMParser().parseFromString(t, 'application/xml');
  const balises = (n, nom) => [...n.getElementsByTagNameNS('*', nom)];
  const texteDe = (n) => balises(n, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join('');

  const lireXLSX = async (octets) => {
    const lire = ouvrirZip(octets), classeur = await lire('xl/workbook.xml');
    if (!classeur) throw erreur("Ce fichier n'est pas un classeur Excel. Enregistrez-le au format .xlsx ou CSV.");
    const liens = new Map(balises(xml(await lire('xl/_rels/workbook.xml.rels')), 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target')]));
    const st = await lire('xl/sharedStrings.xml'), textes = st ? balises(xml(st), 'si').map(texteDe) : [];
    const feuilles = [];
    for (const s of balises(xml(classeur), 'sheet')) {
      if (/hidden/i.test(s.getAttribute('state') || '')) continue;
      const id = [...s.attributes].find((a) => a.localName === 'id' && a.name !== 'id');
      const cible = id && liens.get(id.value); if (!cible) continue;
      const t = await lire(cible.startsWith('/') ? cible.slice(1) : 'xl/' + cible); if (!t) continue;
      const lignes = [];
      for (const r of balises(xml(t), 'row')) {
        const no = Number(r.getAttribute('r')) || lignes.length + 1;
        if (no > 20000) break;
        while (lignes.length < no) lignes.push([]);
        const l = lignes[no - 1];
        for (const c of balises(r, 'c')) {
          const ref = /^[A-Z]+/.exec(c.getAttribute('r') || '');
          const k = ref ? [...ref[0]].reduce((n, x) => n * 26 + x.charCodeAt(0) - 64, 0) - 1 : l.length;
          if (k > 200) continue;
          const type = c.getAttribute('t'), v = balises(c, 'v')[0]?.textContent ?? '';
          while (l.length <= k) l.push('');
          l[k] = type === 's' ? textes[Number(v)] ?? '' : type === 'inlineStr' ? texteDe(c) : type === 'str' || type === 'e' ? v : v === '' ? '' : Number(v);
        }
      }
      feuilles.push({ nom: s.getAttribute('name') || 'Feuille', lignes });
    }
    return feuilles;
  };

  // Renvoie [{ nom, lignes }]
  I.lire = async (fichier) => {
    if (fichier.size > 15e6) throw erreur('Ce fichier est trop gros (15 Mo au maximum).');
    const o = new Uint8Array(await fichier.arrayBuffer());
    let feuilles;
    if (o[0] === 0x50 && o[1] === 0x4b) feuilles = await lireXLSX(o);
    else if (o[0] === 0xd0 && o[1] === 0xcf) throw erreur("Ce fichier est dans l'ancien format Excel (.xls) ou protégé par un mot de passe. Dans Excel, enregistrez-le au format .xlsx sans mot de passe.");
    else if (!/\.(csv|txt|tsv)$/i.test(fichier.name)) throw erreur('Choisissez un fichier Excel (.xlsx) ou CSV.');
    else {
      let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(o); } catch (e) { t = new TextDecoder('windows-1252').decode(o); }
      feuilles = [{ nom: 'Fichier', lignes: I.lireCSV(t) }];
    }
    feuilles = feuilles.filter((f) => f.lignes.some((l) => l.some((c) => String(c).trim())));
    if (!feuilles.length) throw erreur('Ce fichier est vide.');
    return feuilles;
  };

  if (typeof module !== 'undefined') module.exports = I; else root.Importation = I;
})(typeof self !== 'undefined' ? self : this);
