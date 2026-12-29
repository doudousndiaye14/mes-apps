/* Données d'exemple pour la démonstration. Noms, prix et numéros inventés. */
function donneesExemple(maintenant) {
  const J = 86400000, u = (nom, facteur, prix, gros) => ({ id: L.id(), nom, facteur, prix, gros });
  const P = (nom, ref, categorie, marque, cout, seuil, stock, unites) =>
    ({ id: L.id(), nom, ref, categorie, marque, cout, dernierCout: cout, seuil, stock, unites, archive: false });
  const produits = [
    P('Ciment 32,5', 'CIM-325', 'Maçonnerie', '', 3400, 40, 126, [u('sac', 1, 3800, 3650), u('tonne', 20, 74000, 72000)]),
    P('Fer à béton 8 mm', 'FER-08', 'Maçonnerie', '', 2100, 30, 84, [u('barre', 1, 2500, 2350), u('paquet', 10, 24000, 23000)]),
    P('Fer à béton 10 mm', 'FER-10', 'Maçonnerie', '', 3200, 30, 22, [u('barre', 1, 3800, 3600)]),
    P('Pointes 70 mm', 'PTE-70', 'Visserie', '', 720, 15, 79, [u('kg', 1, 1000, 900), u('carton', 25, 22500, 21500)]),
    P('Vis à bois 4 x 40', 'VIS-440', 'Visserie', '', 12, 300, 1450, [u('pièce', 1, 25, 20), u('boîte', 200, 4000, 3600)]),
    P('Cheville 8 mm', 'CHV-08', 'Visserie', '', 10, 200, 0, [u('pièce', 1, 25, 20), u('sachet', 100, 2000, 1750)]),
    P('Câble souple 2 x 1,5', 'CAB-215', 'Électricité', '', 310, 50, 238.5, [u('m', 1, 450, 400), u('rouleau', 100, 40000, 38000)]),
    P('Ampoule LED 9 W', 'LED-09', 'Électricité', '', 600, 20, 64, [u('pièce', 1, 1000, 850)]),
    P('Prise murale double', 'PRI-02', 'Électricité', '', 900, 12, 9, [u('pièce', 1, 1500, 1300)]),
    P('Tuyau PVC 32 mm', 'PVC-32', 'Plomberie', '', 1500, 15, 41, [u('barre', 1, 2200, 2000)]),
    P('Coude PVC 32 mm', 'COU-32', 'Plomberie', '', 120, 40, 155, [u('pièce', 1, 250, 200)]),
    P('Robinet lavabo', 'ROB-01', 'Plomberie', '', 3800, 6, 14, [u('pièce', 1, 6000, 5500)]),
    P('Peinture à eau blanche', 'PEI-BL', 'Peinture', '', 850, 40, 180, [u('kg', 1, 1200, 1100), u('seau', 20, 22000, 20500)]),
    P('Rouleau à peindre', 'ROU-18', 'Peinture', '', 900, 8, 17, [u('pièce', 1, 1500, 1300)]),
    P('Cadenas 40 mm', 'CAD-40', 'Serrurerie', '', 1400, 10, 26, [u('pièce', 1, 2500, 2200)]),
    P('Brouette', 'BRO-01', 'Outillage', '', 19000, 3, 5, [u('pièce', 1, 26000, 24500)]),
  ];
  const clients = [
    { id: L.id(), nom: 'Moussa Diop', metier: 'Maçon', tel: '770000001' },
    { id: L.id(), nom: 'Awa Sarr', metier: 'Peintre', tel: '770000002' },
    { id: L.id(), nom: 'Ibrahima Fall', metier: 'Plombier', tel: '770000003' },
  ];
  const ventes = [], paiements = [], mouvements = [];
  const debut = L.debutJour(maintenant);
  // [jours avant aujourd'hui, heure, client, payé (null = tout), mode, [[produit, unité, quantité]...]]
  [
    [6, 9, 0, 100000, 'Espèces', [[0, 0, 30], [1, 0, 12]]], [6, 16, null, null, 'Wave', [[7, 0, 4], [8, 0, 2]]],
    [5, 11, 2, 15000, 'Espèces', [[9, 0, 8], [10, 0, 20], [11, 0, 1]]], [4, 10, null, null, 'Espèces', [[3, 0, 2.5], [14, 0, 1]]],
    [3, 15, 1, 20000, 'Orange Money', [[12, 1, 2], [13, 0, 3]]], [2, 9, null, null, 'Wave', [[6, 0, 35]]],
    [2, 17, null, null, 'Espèces', [[15, 0, 1], [3, 0, 5]]], [1, 12, 0, null, 'Wave', [[0, 1, 1]]],
    [0, 0, null, null, 'Espèces', [[4, 1, 1], [7, 0, 2]]], [0, 0, null, null, 'Wave', [[6, 0, 12.5], [8, 0, 1]]],
  ].forEach(([j, h, c, paye, mode, art], i) => {
    const ts = j ? debut - j * J + h * 3600000 : Math.max(debut, maintenant - (10 - i) * 60000);
    const id = L.id(), clientId = c == null ? null : clients[c].id;
    const lignes = art.map(([p, un, qte]) => {
      const pr = produits[p], x = pr.unites[un];
      mouvements.push({ id: L.id(), ts, produitId: pr.id, qte: -L.arrondiQte(qte * x.facteur), type: 'Vente', venteId: id, note: 'Reçu n° ' + (i + 1) });
      return { produitId: pr.id, nom: pr.nom, unite: x.nom, base: pr.unites[0].nom, facteur: x.facteur, qte, prix: x.prix, cout: pr.cout };
    });
    const total = L.sousTotal(lignes);
    ventes.push({ id, no: i + 1, ts, clientId, lignes, remise: 0, total, recu: paye ?? total, annulee: false });
    paiements.push({ id: L.id(), ts, clientId, venteId: id, montant: paye ?? total, mode, annule: false });
  });
  for (const p of produits) {
    const sorti = mouvements.filter((m) => m.produitId === p.id).reduce((s, m) => s + m.qte, 0);
    const avant = L.arrondiQte(p.stock - sorti);
    if (avant) mouvements.push({ id: L.id(), ts: debut - 7 * J, produitId: p.id, qte: avant, type: 'Stock de départ', note: '' });
  }
  return { produits, clients, ventes, paiements, mouvements };
}
