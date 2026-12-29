/* Enregistrement sur l'appareil (IndexedDB). Chaque opération est écrite en entier ou pas du tout. */
const Stockage = (() => {
  // Nom propre à cette application : toutes les applis d'un même compte GitHub Pages partagent le même espace.
  const NOM = 'gestion-quincaillerie';
  const TABLES = ['produits', 'mouvements', 'ventes', 'paiements', 'clients', 'reglages'];
  let base;
  const canal = 'BroadcastChannel' in window ? new BroadcastChannel(NOM) : null;

  const ouvrir = () => new Promise((ok, ko) => {
    const r = indexedDB.open(NOM, 1);
    r.onupgradeneeded = () => TABLES.forEach((t) => r.result.createObjectStore(t, { keyPath: 'id' }));
    r.onsuccess = () => { base = r.result; base.onversionchange = () => base.close(); ok(); };
    r.onerror = () => ko(r.error);
    r.onblocked = () => ko(new Error('bloqué'));
  });

  const lire = () => new Promise((ok, ko) => {
    const t = base.transaction(TABLES), d = {};
    TABLES.forEach((n) => { t.objectStore(n).getAll().onsuccess = (e) => { d[n] = e.target.result; }; });
    t.oncomplete = () => ok(d);
    t.onerror = t.onabort = () => ko(t.error);
  });

  // ajouts : { table: [objets] } ; options.vider remplace tout ; options.suppr : { table: [ids] }
  const ecrire = (ajouts, options = {}) => new Promise((ok, ko) => {
    const t = base.transaction(TABLES, 'readwrite');
    if (options.vider) TABLES.forEach((n) => t.objectStore(n).clear());
    for (const n in options.suppr || {}) options.suppr[n].forEach((id) => t.objectStore(n).delete(id));
    for (const n in ajouts) ajouts[n].forEach((o) => t.objectStore(n).put(o));
    t.oncomplete = () => { if (canal) canal.postMessage('change'); ok(); };
    t.onerror = t.onabort = () => ko(t.error || new Error('écriture annulée'));
  });

  const surChangement = (f) => { if (canal) canal.onmessage = f; };
  return { TABLES, ouvrir, lire, ecrire, surChangement };
})();
