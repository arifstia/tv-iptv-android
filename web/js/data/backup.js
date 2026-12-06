/**
 * backup.js — simpan/baca file backup JSON di folder Download TV.
 * Kalau filesystem Tizen tidak tersedia (browser), kembali ke penyimpanan internal.
 */
const Backup = (() => {
  const PREFIX = 'TV-IPTV-backup-';

  function fsAvailable() {
    return typeof tizen !== 'undefined' && tizen.filesystem;
  }

  function resolveDownloads(mode = 'rw') {
    return new Promise((resolve, reject) => {
      if (!fsAvailable()) { reject(new Error('Filesystem Tizen tidak tersedia')); return; }
      try {
        tizen.filesystem.resolve('downloads', dir => resolve(dir), err => reject(err), mode);
      } catch (e) { reject(e); }
    });
  }

  function stamp() {
    const d = new Date();
    return `${d.getFullYear()}${U.pad2(d.getMonth() + 1)}${U.pad2(d.getDate())}-${U.pad2(d.getHours())}${U.pad2(d.getMinutes())}${U.pad2(d.getSeconds())}`;
  }

  async function write(text) {
    if (!fsAvailable()) return null;
    try {
      const dir = await resolveDownloads('rw');
      const name = `${PREFIX}${stamp()}.json`;
      const file = dir.createFile(name);
      const stream = file.openStream('w');
      stream.write(text);
      stream.close();
      return file.fullPath || name;
    } catch (e) {
      console.warn('[Backup] gagal menulis file:', e && e.message);
      return null;
    }
  }

  async function list() {
    if (!fsAvailable()) return [];
    try {
      const dir = await resolveDownloads('r');
      const files = await new Promise((resolve, reject) => {
        dir.listFiles(resolve, reject);
      });
      return files
        .filter(f => f && f.name && f.name.startsWith(PREFIX) && /\.json$/i.test(f.name))
        .map(f => ({ name: f.name, path: f.fullPath || f.name, size: f.fileSize || 0, modified: f.modified || null }))
        .sort((a, b) => String(b.name).localeCompare(String(a.name)));
    } catch (e) {
      console.warn('[Backup] gagal membaca folder:', e && e.message);
      return [];
    }
  }

  async function read(pathOrName) {
    if (!fsAvailable()) throw new Error('Filesystem Tizen tidak tersedia');
    const dir = await resolveDownloads('r');
    const file = await new Promise((resolve, reject) => {
      try { dir.resolve(pathOrName, resolve, reject); } catch (e) { reject(e); }
    });
    const stream = file.openStream('r');
    let text = '';
    try {
      text = stream.read(file.fileSize || 0);
    } finally {
      try { stream.close(); } catch (e) { /* ignore */ }
    }
    if (!text) throw new Error('File backup kosong atau tidak bisa dibaca');
    return text;
  }

  return { write, list, read, PREFIX };
})();
window.Backup = Backup;
