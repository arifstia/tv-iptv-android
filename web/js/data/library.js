/**
 * library.js — satu sumber kebenaran untuk daftar channel gabungan,
 * kategori, favorit, riwayat, klasifikasi film/series, dan pencarian.
 */
const Library = (() => {
  let channels = [];
  let byKey = new Map();
  let problems = [];
  let loadedAt = 0;
  let loadingPromise = null;

  const LISTENERS = [];
  const on = fn => { LISTENERS.push(fn); return () => { const i = LISTENERS.indexOf(fn); if (i >= 0) LISTENERS.splice(i, 1); }; };
  function emit() { LISTENERS.forEach(fn => { try { fn(); } catch (e) { console.error(e); } }); }

  const SERIES_RE = /series|serial|tv\s?show|drama|sinetron|anime|cartoon|kartun|novel|episode/i;
  const MOVIE_RE = /movie|film|vod|cinema|bioskop|layar\s?lebar/i;
  const ADULT_RE = /adult|xxx|18\+|porno|erotic|dewas/i;
  const VOD_EXT_RE = /\.(mp4|mkv|avi|mov|m4v|webm|flv)(\?|#|$)/i;

  function classify(channel) {
    if (channel.kindHint) return channel.kindHint;   // Xtream sudah tahu jenisnya
    const vod = channel.isVod || VOD_EXT_RE.test(channel.url || '');
    if (!vod) return 'live';
    if (SERIES_RE.test(channel.group)) return 'series';
    return 'movie';
  }

  async function load({ force = false } = {}) {
    if (loadingPromise && !force) return loadingPromise;
    loadingPromise = (async () => {
      const res = await Playlists.loadEnabledChannels();
      // Channel tanpa nomor tetap dapat nomor urut supaya daftar & CH+/− konsisten.
      const provided = res.channels.map(ch => Number(ch.chno) || 0);
      // Jangan pakai Math.max(...array): puluhan ribu argumen bisa memicu RangeError.
      let nextNo = 1;
      for (let i = 0; i < provided.length; i++) if (provided[i] >= nextNo) nextNo = provided[i] + 1;
      // Hanya channel live yang diberi nomor urut; film/series tidak butuh nomor.
      channels = res.channels.map((ch, i) => {
        const kind = classify(ch);
        const chno = provided[i] > 0 ? provided[i] : (kind === 'live' ? nextNo++ : 0);
        return { ...ch, chno, kind, locked: isLocked(ch) };
      });
      // Tandai duplikat lintas playlist (tanpa menghapus otomatis).
      const seenUrl = new Map();
      const seenName = new Map();
      for (const ch of channels) {
        const urlKey = String(ch.url || '').trim();
        if (urlKey) {
          if (seenUrl.has(urlKey)) ch.dup = true;
          else seenUrl.set(urlKey, ch.key);
        }
        const nameKey = `${U.normalizeName(ch.title)}|${U.normalizeName(ch.group)}`;
        if (seenName.has(nameKey)) ch.dupName = true;
        else seenName.set(nameKey, ch.key);
      }
      byKey = new Map(channels.map(ch => [ch.key, ch]));
      problems = res.problems;
      loadedAt = Date.now();
      EPG.remap(channels);
      emit();
      return channels;
    })();
    try { return await loadingPromise; }
    finally { loadingPromise = null; }
  }

  function isLocked(channel) {
    if (!Store.state.parental.enabled) return false;
    if (Store.isLockedGroup(channel.group)) return true;
    return (Store.state.parental.lockedGroups || []).some(g => ADULT_RE.test(g) && ADULT_RE.test(channel.group));
  }

  const all = () => channels;
  const get = key => byKey.get(key) || null;
  const count = () => channels.length;
  const lastLoadedAt = () => loadedAt;
  const loadProblems = () => problems;

  function groups() {
    const map = new Map();
    for (const ch of channels) {
      if (Store.isHidden(ch.key)) continue;
      const g = map.get(ch.group) || { name: ch.group, count: 0, live: 0, vod: 0, logo: '' };
      g.count++;
      if (ch.isVod) g.vod++; else g.live++;
      if (!g.logo && ch.logo) g.logo = ch.logo;
      map.set(ch.group, g);
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }

  function sortChannels(list, mode = 'number') {
    const arr = [...list];
    if (mode === 'name') arr.sort((a, b) => a.title.localeCompare(b.title, 'id'));
    else if (mode === 'group') arr.sort((a, b) => a.group.localeCompare(b.group, 'id') || a.title.localeCompare(b.title, 'id'));
    else if (mode === 'recent') return arr;
    else arr.sort((a, b) => (a.chno || 99999) - (b.chno || 99999) || a.title.localeCompare(b.title, 'id'));
    return arr;
  }

  function filter({
    kind = null, group = null, playlistId = null, term = '',
    includeHidden = false, onlyFavorites = false, sort = 'number',
  } = {}) {
    const q = U.normalizeName(term);
    let list = channels.filter(ch => {
      if (!includeHidden && Store.isHidden(ch.key)) return false;
      if (kind && ch.kind !== kind) return false;
      if (group && ch.group !== group) return false;
      if (playlistId && ch.playlistId !== playlistId) return false;
      if (onlyFavorites && !Store.isFavorite(ch.key)) return false;
      if (q) {
        const hay = `${ch.title} ${ch.tvgName} ${ch.group} ${ch.chno || ''}`;
        if (!U.normalizeName(hay).includes(q)) return false;
      }
      return true;
    });
    if (sort === 'recent') {
      const order = new Map(Store.state.recent.map((k, i) => [k, i]));
      list = list.filter(ch => order.has(ch.key)).sort((a, b) => order.get(a.key) - order.get(b.key));
    } else {
      list = sortChannels(list, sort);
    }
    return list;
  }

  function favorites() {
    return Store.state.favorites.map(k => byKey.get(k)).filter(Boolean);
  }

  function recent() {
    return Store.state.recent.map(k => byKey.get(k)).filter(Boolean).slice(0, 20);
  }

  function groupChannels(groupName) {
    return sortChannels(channels.filter(ch => ch.group === groupName && !Store.isHidden(ch.key)));
  }

  function counts() {
    let live = 0, movie = 0, series = 0, hidden = 0, dup = 0;
    for (const ch of channels) {
      if (Store.isHidden(ch.key)) hidden++;
      if (ch.dup) dup++;
      if (ch.kind === 'movie') movie++;
      else if (ch.kind === 'series') series++;
      else live++;
    }
    return { total: channels.length, live, movie, series, hidden, dup, groups: groups().length };
  }

  /** Cari channel + program EPG sekaligus. */
  function search(term, limit = 60) {
    const q = U.normalizeName(term);
    if (q.length < 2) return { channels: [], programs: [] };
    const matched = channels.filter(ch => {
      if (Store.isHidden(ch.key)) return false;
      return U.normalizeName(`${ch.title} ${ch.tvgName} ${ch.group}`).includes(q);
    }).slice(0, limit);
    const programs = EPG.searchPrograms(term, limit);
    return { channels: sortChannels(matched, 'name'), programs };
  }

  /** Channel yang punya program tertentu (untuk aksi "tonton" dari EPG). */
  function channelForXmltv(xmltvId, sourceId) {
    let found = null;
    for (const ch of channels) {
      const m = EPG.getMapping(ch.key);
      if (m && m.id === xmltvId && (!sourceId || m.sourceId === sourceId)) { found = ch; break; }
    }
    return found;
  }

  return {
    on, load, all, get, count, groups, filter, favorites, recent, groupChannels,
    counts, search, channelForXmltv, classify, isLocked, lastLoadedAt, loadProblems,
    SERIES_RE, MOVIE_RE, ADULT_RE,
  };
})();
window.Library = Library;
