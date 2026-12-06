/**
 * playlists.js — kelola banyak playlist (M3U dan Xtream Codes): tambah, ubah, hapus,
 * aktif/nonaktif, refresh, validasi, dan cache channel di IndexedDB.
 */
const Playlists = (() => {
  const listeners = [];
  let busy = false;

  const list = () => Store.state.playlists;
  const get = id => Store.state.playlists.find(p => p.id === id) || null;
  const enabled = () => Store.state.playlists.filter(p => p.enabled);

  function emit(event, payload) {
    listeners.forEach(fn => { try { fn(event, payload); } catch (e) { console.error(e); } });
  }
  const on = fn => { listeners.push(fn); return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; };

  function normalizeUrl(url) {
    const value = String(url || '').trim();
    if (!U.isHttp(value)) throw new Error('Alamat playlist harus http:// atau https://');
    return value;
  }

  function saveList() { Store.save('playlists'); emit('change'); }

  function add({ name, url, type = 'm3u', xtream = null }) {
    const clean = normalizeUrl(url);
    const item = {
      id: U.uid('pl'),
      type: type === 'xtream' ? 'xtream' : 'm3u',
      ...(type === 'xtream' && xtream ? { xtream } : {}),
      name: (name || '').trim() || hostName(clean) || 'Playlist',
      url: clean,
      enabled: true,
      status: 'idle',
      error: '',
      channelCount: 0,
      groupCount: 0,
      vodCount: 0,
      lastRefresh: 0,
      createdAt: Date.now(),
    };
    Store.state.playlists.push(item);
    saveList();
    return item;
  }

  function hostName(url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  }

  function update(id, patch) {
    const item = get(id);
    if (!item) return null;
    Object.assign(item, patch);
    if (patch.url) item.url = normalizeUrl(patch.url);
    saveList();
    return item;
  }

  async function remove(id) {
    Store.state.playlists = Store.state.playlists.filter(p => p.id !== id);
    saveList();
    await DB.del(`playlist:${id}`);
    Store.state.favorites = Store.state.favorites.filter(k => !k.startsWith(`${id}:`));
    Store.state.hidden = Store.state.hidden.filter(k => !k.startsWith(`${id}:`));
    Store.save('favorites');
    Store.save('hidden');
    emit('change');
  }

  function setEnabled(id, value) {
    const item = get(id);
    if (!item) return;
    item.enabled = !!value;
    // Maksimal satu playlist "utama" tidak diperlukan: semua yang aktif digabung.
    saveList();
  }

  async function fetchChannels(item, { timeout = 60000 } = {}) {
    item.status = 'loading';
    item.error = '';
    saveList();
    emit('progress', { id: item.id, status: 'loading' });

    try {
      let parsed;
      if (item.type === 'xtream') {
        parsed = await Xtream.load(item);
        item.account = parsed.account;
        item.warning = parsed.warnings && parsed.warnings.length ? parsed.warnings.join(' · ') : '';
      } else {
        const res = await Net.text(item.url, { timeout });
        const text = res.text || '';
        if (!M3U.isPlaylist(text)) {
          throw new Error('Isi bukan playlist M3U yang valid');
        }
        parsed = M3U.parse(text, { playlistId: item.id });
        item.warning = '';
      }
      if (!parsed.channels.length) throw new Error('Playlist tidak berisi channel');

      const channels = parsed.channels.map(ch => ({
        ...ch,
        // Xtream punya ID stabil dari server, jadi favorit tetap utuh walau format/URL berubah.
        key: ch.keyHint ? `${item.id}:${ch.keyHint}` : `${item.id}:${U.hash(ch.url + '|' + ch.title)}`,
        playlistId: item.id,
        playlistName: item.name,
      }));

      // Kunci duplikat karena hash bisa bertabrakan: beri akhiran.
      const used = new Set();
      channels.forEach((ch, i) => {
        let key = ch.key;
        while (used.has(key)) key = `${ch.key}_${i}`;
        used.add(key);
        ch.key = key;
      });

      await DB.set(`playlist:${item.id}`, {
        channels,
        groups: parsed.groups,
        counts: parsed.counts,
        stats: parsed.stats,
        fetchedAt: Date.now(),
        url: item.url,
      });

      item.status = 'ok';
      item.error = '';
      item.channelCount = channels.length;
      item.groupCount = parsed.groups.length;
      item.vodCount = parsed.stats.vod;
      item.lastRefresh = Date.now();
      item.stats = parsed.stats;
      item.epgUrl = parsed.epgUrl || '';
      saveList();
      if (parsed.epgUrl) autoAttachEpg(item, parsed.epgUrl);
      emit('progress', { id: item.id, status: 'ok', channelCount: channels.length });
      return channels;
    } catch (err) {
      item.status = 'error';
      item.error = err && err.message ? err.message : 'Gagal memuat playlist';
      saveList();
      emit('progress', { id: item.id, status: 'error', error: item.error });
      throw err;
    }
  }

  async function refresh(id) {
    const item = get(id);
    if (!item) throw new Error('Playlist tidak ditemukan');
    return fetchChannels(item);
  }

  /**
   * Banyak playlist menyertakan x-tvg-url di header. Kalau ada, siapkan
   * sumber EPG sekali saja lalu unduh diam-diam di latar belakang.
   */
  async function autoAttachEpg(item, url) {
    if (typeof EPG === 'undefined') return;
    try {
      let src = EPG.sources().find(s => s.url === url);
      if (!src) {
        src = EPG.addSource({ name: `${item.name} EPG`, url });
      }
      if (src.status === 'loading' || src.status === 'ok') return;
      await EPG.refreshSource(src.id, { timeout: 120000 });
      console.log('[Playlist] EPG otomatis siap:', src.channelCount, 'channel /', src.programCount, 'program');
    } catch (e) {
      console.warn('[Playlist] EPG otomatis gagal:', e && e.message);
    }
  }

  async function refreshAll({ onlyStale = false, hours = 24 } = {}) {
    if (busy) return { skipped: true };
    busy = true;
    const results = [];
    try {
      for (const item of Store.state.playlists) {
        if (onlyStale && item.lastRefresh && Date.now() - item.lastRefresh < hours * 3600000) continue;
        try {
          await fetchChannels(item, { timeout: 45000 });
          results.push({ id: item.id, ok: true });
        } catch (e) {
          results.push({ id: item.id, ok: false, error: e.message });
        }
      }
    } finally {
      busy = false;
    }
    emit('change');
    return { results };
  }

  /** Tambah akun Xtream Codes (server + username + password) lalu muat isinya. */
  async function addXtream({ name, server, username, password }) {
    const user = String(username || '').trim();
    const pass = String(password || '').trim();
    if (!user || !pass) throw new Error('Username dan password wajib diisi');
    const url = Xtream.normalizeServer(server);
    const item = add({ name, url, type: 'xtream', xtream: { username: user, password: pass, format: 'm3u8' } });
    try {
      await fetchChannels(item);
      return { item, ok: true };
    } catch (e) {
      return { item, ok: false, error: e.message };
    }
  }

  async function addAndFetch({ name, url }) {
    const item = add({ name, url });
    try {
      await fetchChannels(item);
      return { item, ok: true };
    } catch (e) {
      return { item, ok: false, error: e.message };
    }
  }

  async function cached(id) {
    return DB.get(`playlist:${id}`);
  }

  async function loadEnabledChannels() {
    const out = [];
    const problems = [];
    for (const item of enabled()) {
      let cache = null;
      try { cache = await cached(item.id); } catch (e) { cache = null; }
      if (!cache || !Array.isArray(cache.channels) || !cache.channels.length) {
        try {
          const channels = await fetchChannels(item);
          out.push(...channels);
        } catch (e) {
          problems.push({ id: item.id, name: item.name, error: e.message });
        }
        continue;
      }
      // Kalau URL berubah sejak cache dibuat, ambil ulang.
      if (cache.url && cache.url !== item.url) {
        try {
          const channels = await fetchChannels(item);
          out.push(...channels);
        } catch (e) {
          out.push(...cache.channels);
          problems.push({ id: item.id, name: item.name, error: e.message });
        }
      } else {
        out.push(...cache.channels.map(ch => ({
          ...ch,
          key: ch.key || `${item.id}:${U.hash(ch.url + '|' + ch.title)}`,
          playlistId: item.id,
          playlistName: item.name,
        })));
      }
    }
    return { channels: out, problems };
  }

  function autoRefreshIfNeeded() {
    if (!Store.state.settings.autoUpdatePlaylists) return;
    const hours = Store.state.settings.playlistRefreshHours || 24;
    const stale = Store.state.playlists.filter(p => !p.lastRefresh || Date.now() - p.lastRefresh > hours * 3600000);
    if (stale.length) refreshAll({ onlyStale: true, hours }).catch(() => {});
  }

  return {
    list, get, enabled, add, addAndFetch, addXtream, update, remove, setEnabled,
    refresh, refreshAll, cached, loadEnabledChannels, autoRefreshIfNeeded, on,
    isBusy: () => busy,
  };
})();
window.Playlists = Playlists;
