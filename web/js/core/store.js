/**
 * store.js — konfigurasi kecil & sinkron (localStorage), skema berversi.
 * Data besar (channel, EPG) ada di DB (IndexedDB).
 */
const Store = (() => {
  const NS = 'tviptv.';
  const SCHEMA = 2;

  const DEFAULT_SETTINGS = {
    autoplay: true,
    autoReconnect: true,
    retryCount: 2,
    bufferMs: 4000,
    bufferProfile: 'normal',    // fast | normal | stable
    startQuality: 'average',    // lowest | average | highest (stream adaptif)
    audioLang: '',              // '' = otomatis
    subLang: 'off',             // off | kode bahasa
    subSize: 'md',              // sm | md | lg
    aspect: 'fit',              // fit | fill | 16:9 | 4:3
    showChannelNumbers: true,
    startup: 'home',            // home | last | live
    epgGridHours: 3,
    autoUpdatePlaylists: true,
    playlistRefreshHours: 24,
    epgRefreshHours: 12,
    theme: 'aurora',          // aurora | ocean | emerald | violet | sunset | graphite
    lang: 'id',              // id | en
    textSize: 'md',          // sm | md | lg | xl
    reduceMotion: false,
    exitConfirm: true,
    lastChannel: null,
    volume: 30,
    muted: false,
  };

  const DEFAULT_PARENTAL = {
    enabled: false,
    salt: null,
    hash: null,
    lockedGroups: [],
    pinSetAt: null,
  };

  const state = {
    settings: { ...DEFAULT_SETTINGS },
    playlists: [],
    epgSources: [],
    favorites: [],
    hidden: [],
    recent: [],
    progress: {},
    epgMap: {},
    parental: { ...DEFAULT_PARENTAL },
    searchHistory: [],
    reminders: [],
    schema: SCHEMA,
  };

  function rawGet(key) {
    try {
      const raw = localStorage.getItem(NS + key);
      return raw == null ? null : JSON.parse(raw);
    } catch (e) {
      console.warn('[Store] gagal baca', key, e && e.message);
      return null;
    }
  }

  function rawSet(key, value) {
    try {
      localStorage.setItem(NS + key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.error('[Store] gagal simpan', key, e && e.name);
      return false;
    }
  }

  function load() {
    const savedSchema = rawGet('schema');
    state.schema = savedSchema || SCHEMA;

    const settings = rawGet('settings');
    if (settings && typeof settings === 'object') {
      state.settings = { ...DEFAULT_SETTINGS, ...settings };
    }
    for (const key of ['playlists', 'epgSources', 'favorites', 'hidden', 'recent', 'searchHistory', 'reminders']) {
      const value = rawGet(key);
      if (Array.isArray(value)) state[key] = value;
    }
    const progress = rawGet('progress');
    if (progress && typeof progress === 'object') state.progress = progress;
    const epgMap = rawGet('epgMap');
    if (epgMap && typeof epgMap === 'object') state.epgMap = epgMap;
    const parental = rawGet('parental');
    if (parental && typeof parental === 'object') state.parental = { ...DEFAULT_PARENTAL, ...parental };

    if (state.schema < SCHEMA) {
      state.schema = SCHEMA;
      rawSet('schema', SCHEMA);
    }
    // Bersihkan data yang bentuknya rusak.
    state.favorites = state.favorites.filter(v => typeof v === 'string');
    state.hidden = state.hidden.filter(v => typeof v === 'string');
    state.reminders = state.reminders.filter(r => r && r.channelKey && Number(r.start));
    return state;
  }

  function save(key) {
    if (!(key in state)) return false;
    return rawSet(key, state[key]);
  }

  const get = (key, fallback) => (key in state ? state[key] : fallback);
  const set = (key, value) => { state[key] = value; return save(key); };

  function patchSettings(patch) {
    state.settings = { ...state.settings, ...patch };
    save('settings');
    return state.settings;
  }

  /** Favorit / tersembunyi / recent memakai channel key "playlistId:channelId". */
  function toggleList(listName, key, max = 0) {
    const list = state[listName] || (state[listName] = []);
    const i = list.indexOf(key);
    if (i >= 0) list.splice(i, 1);
    else {
      list.unshift(key);
      if (max && list.length > max) list.length = max;
    }
    save(listName);
    return i < 0;
  }

  const isFavorite = key => state.favorites.includes(key);
  const isHidden = key => state.hidden.includes(key);
  const isLockedGroup = name => state.parental.lockedGroups.includes(name);

  function touchRecent(key) {
    const list = state.recent.filter(k => k !== key);
    list.unshift(key);
    state.recent = list.slice(0, 40);
    save('recent');
  }

  function setProgress(key, pos, duration) {
    if (!key) return;
    state.progress[key] = { pos: Math.max(0, Math.floor(pos || 0)), dur: Math.floor(duration || 0), at: Date.now() };
    const keys = Object.keys(state.progress);
    if (keys.length > 120) {
      keys.sort((a, b) => (state.progress[a].at || 0) - (state.progress[b].at || 0))
        .slice(0, keys.length - 120)
        .forEach(k => { delete state.progress[k]; });
    }
    save('progress');
  }

  const getProgress = key => state.progress[key] || null;
  function clearProgress(key) { delete state.progress[key]; save('progress'); }

  function pushSearch(term) {
    const t = String(term || '').trim();
    if (!t) return;
    state.searchHistory = [t, ...state.searchHistory.filter(x => x.toLowerCase() !== t.toLowerCase())].slice(0, 10);
    save('searchHistory');
  }

  /** Ekspor konfigurasi; kredensial playlist hanya jika diminta. */
  function exportData({ includeCredentials = false } = {}) {
    const playlists = state.playlists.map(p => {
      if (includeCredentials) return { ...p };
      const safe = { ...p, url: p.url ? maskUrl(p.url) : '' };
      if (p.xtream) safe.xtream = { ...p.xtream, username: '***', password: '***' };
      return safe;
    });
    const epgSources = state.epgSources.map(s => {
      if (includeCredentials) return { ...s };
      return { ...s, url: s.url ? maskUrl(s.url) : '' };
    });
    return {
      app: 'TV IPTV',
      version: 1,
      exportedAt: new Date().toISOString(),
      credentialsIncluded: includeCredentials,
      settings: state.settings,
      playlists,
      epgSources,
      favorites: state.favorites,
      hidden: state.hidden,
      recent: state.recent,
      progress: state.progress,
      epgMap: state.epgMap,
      parental: state.parental,
      searchHistory: state.searchHistory,
      reminders: state.reminders,
    };
  }

  function maskUrl(url) {
    try {
      const u = new URL(url);
      if (u.username || u.password) {
        u.username = u.username ? '***' : '';
        u.password = u.password ? '***' : '';
      }
      // Token di path/query sering berupa kredensial; potong jadi host saja.
      return `${u.protocol}//${u.host}/***`;
    } catch (e) {
      return '***';
    }
  }

  function importData(payload) {
    if (!payload || typeof payload !== 'object' || payload.app !== 'TV IPTV') {
      throw new Error('File bukan backup TV IPTV');
    }
    const apply = (key, value) => {
      if (value === undefined) return;
      state[key] = value;
      save(key);
    };
    if (payload.settings) {
      state.settings = { ...DEFAULT_SETTINGS, ...payload.settings };
      save('settings');
    }
    for (const key of ['playlists', 'epgSources', 'favorites', 'hidden', 'recent', 'searchHistory', 'reminders']) {
      if (Array.isArray(payload[key])) apply(key, payload[key]);
    }
    if (payload.progress && typeof payload.progress === 'object') apply('progress', payload.progress);
    if (payload.epgMap && typeof payload.epgMap === 'object') apply('epgMap', payload.epgMap);
    if (payload.parental && typeof payload.parental === 'object') {
      apply('parental', { ...DEFAULT_PARENTAL, ...payload.parental });
    }
    return true;
  }

  function wipe() {
    Object.keys(localStorage)
      .filter(k => k.startsWith(NS))
      .forEach(k => localStorage.removeItem(k));
  }

  load();

  return {
    state, get, set, save, patchSettings,
    toggleList, isFavorite, isHidden, isLockedGroup,
    touchRecent, setProgress, getProgress, clearProgress, pushSearch,
    exportData, importData, wipe,
    DEFAULT_SETTINGS, DEFAULT_PARENTAL,
  };
})();
window.Store = Store;
