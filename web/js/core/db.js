/**
 * db.js — cache besar (channel & EPG) di IndexedDB, dengan fallback localStorage.
 * localStorage tetap dipakai untuk konfigurasi kecil karena sinkron saat boot.
 */
const DB = (() => {
  const NAME = 'tviptv';
  const VERSION = 1;
  let dbPromise = null;
  let failed = false;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      let req;
      try {
        req = indexedDB.open(NAME, VERSION);
      } catch (e) {
        reject(e);
        return;
      }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('IndexedDB blocked'));
    }).catch(err => {
      failed = true;
      console.warn('[DB] IndexedDB tidak tersedia, pakai localStorage:', err && err.message);
      return null;
    });
    return dbPromise;
  }

  const LS_PREFIX = 'tviptv.cache.';

  async function get(key) {
    const db = await open();
    if (!db) {
      try {
        const raw = localStorage.getItem(LS_PREFIX + key);
        return raw ? JSON.parse(raw) : null;
      } catch (e) { return null; }
    }
    return new Promise(resolve => {
      try {
        const tx = db.transaction('kv', 'readonly');
        const req = tx.objectStore('kv').get(key);
        req.onsuccess = () => resolve(req.result === undefined ? null : req.result);
        req.onerror = () => resolve(null);
      } catch (e) { resolve(null); }
    });
  }

  async function set(key, value) {
    const db = await open();
    if (!db) {
      try {
        localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
        return true;
      } catch (e) {
        console.warn('[DB] cache localStorage penuh:', e && e.name);
        return false;
      }
    }
    return new Promise(resolve => {
      try {
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(value, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch (e) { resolve(false); }
    });
  }

  async function del(key) {
    const db = await open();
    if (!db) {
      try { localStorage.removeItem(LS_PREFIX + key); } catch (e) { /* ignore */ }
      return;
    }
    try {
      const tx = db.transaction('kv', 'readwrite');
      tx.objectStore('kv').delete(key);
    } catch (e) { /* ignore */ }
  }

  async function keys() {
    const db = await open();
    if (!db) {
      const out = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(LS_PREFIX)) out.push(k.slice(LS_PREFIX.length));
      }
      return out;
    }
    return new Promise(resolve => {
      try {
        const tx = db.transaction('kv', 'readonly');
        const req = tx.objectStore('kv').getAllKeys();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      } catch (e) { resolve([]); }
    });
  }

  async function clearPrefix(prefix) {
    const all = await keys();
    await Promise.all(all.filter(k => k.startsWith(prefix)).map(k => del(k)));
  }

  async function estimate() {
    try {
      if (navigator.storage && navigator.storage.estimate) return await navigator.storage.estimate();
    } catch (e) { /* ignore */ }
    return { usage: 0, quota: 0 };
  }

  return { get, set, del, keys, clearPrefix, estimate, isPersistent: () => !failed };
})();
window.DB = DB;
