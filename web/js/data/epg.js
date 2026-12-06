/**
 * epg.js — multi-sumber XMLTV, pemetaan channel otomatis/manual,
 * status per channel, program sekarang/berikutnya, dan data timeline.
 */
const EPG = (() => {
  const loaded = new Map();     // sourceId -> { channels, programmes, index, fetchedAt, byId, byName, byBase }
  const mapping = new Map();    // channelKey -> { sourceId, id, how }
  const listeners = [];
  let loadingCount = 0;

  const sources = () => Store.state.epgSources;
  const enabledSources = () => Store.state.epgSources.filter(s => s.enabled);
  const isUpdating = () => loadingCount > 0;

  function emit(event, payload) {
    listeners.forEach(fn => { try { fn(event, payload); } catch (e) { console.error(e); } });
  }
  const on = fn => { listeners.push(fn); return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; };

  function saveSources() { Store.save('epgSources'); emit('sources'); }

  function buildSourceIndex(data) {
    const byId = new Map();
    const byName = new Map();
    const byBase = new Map();
    for (const ch of data.channels) {
      byId.set(U.normalizeName(ch.id), ch);
      for (const name of ch.names) {
        const n = U.normalizeName(name);
        if (n && !byName.has(n)) byName.set(n, ch);
        const b = U.baseName(name);
        if (b && b.length > 2) {
          if (!byBase.has(b)) byBase.set(b, ch);
        }
      }
      const bId = U.baseName(ch.id);
      if (bId && bId.length > 2 && !byBase.has(bId)) byBase.set(bId, ch);
    }
    return { ...data, index: XMLTV.buildIndex(data.programmes), byId, byName, byBase };
  }

  async function loadAll({ force = false } = {}) {
    for (const src of sources()) {
      if (!src.enabled) continue;
      if (loaded.has(src.id) && !force) continue;
      try {
        const cache = await DB.get(`epg:${src.id}`);
        if (cache && Array.isArray(cache.channels)) {
          loaded.set(src.id, buildSourceIndex(cache));
          src.channelCount = cache.channels.length;
          src.programCount = (cache.programmes || []).length;
          if (src.status !== 'error') src.status = 'ok';
        }
      } catch (e) {
        console.warn('[EPG] cache gagal dimuat', src.id, e && e.message);
      }
    }
    saveSources();
    // Kalau channel sudah dimuat lebih dulu, peta EPG harus dihitung sekarang.
    if (typeof Library !== 'undefined' && Library.all) {
      try { remap(Library.all()); } catch (e) { console.warn('[EPG] remap:', e && e.message); }
    }
    return loaded;
  }

  function addSource({ name, url }) {
    const clean = String(url || '').trim();
    if (!U.isHttp(clean)) throw new Error('Alamat EPG harus http:// atau https://');
    const item = {
      id: U.uid('epg'),
      name: (name || '').trim() || hostOf(clean) || 'EPG',
      url: clean,
      enabled: true,
      status: 'idle',
      error: '',
      channelCount: 0,
      programCount: 0,
      lastRefresh: 0,
      createdAt: Date.now(),
    };
    Store.state.epgSources.push(item);
    saveSources();
    return item;
  }

  function hostOf(url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
  }

  function updateSource(id, patch) {
    const item = Store.state.epgSources.find(s => s.id === id);
    if (!item) return null;
    Object.assign(item, patch);
    if (patch.url && !U.isHttp(item.url)) throw new Error('URL EPG tidak valid');
    saveSources();
    return item;
  }

  async function removeSource(id) {
    Store.state.epgSources = Store.state.epgSources.filter(s => s.id !== id);
    loaded.delete(id);
    // Hapus pemetaan manual yang menunjuk sumber ini.
    Object.keys(Store.state.epgMap).forEach(key => {
      if (String(Store.state.epgMap[key]).startsWith(`${id}|`)) delete Store.state.epgMap[key];
    });
    Store.save('epgMap');
    mapping.clear();
    saveSources();
    await DB.del(`epg:${id}`);
    emit('change');
  }

  async function refreshSource(id, { timeout = 90000 } = {}) {
    const src = Store.state.epgSources.find(s => s.id === id);
    if (!src) throw new Error('Sumber EPG tidak ditemukan');
    src.status = 'loading';
    src.error = '';
    loadingCount++;
    saveSources();
    emit('progress', { id, status: 'loading' });

    try {
      const res = await Net.text(src.url, { timeout });
      const text = res.text || '';
      if (!/<(tv|channel|programme)[\s>]/i.test(text)) throw new Error('Isi bukan XMLTV yang valid');

      const parsed = XMLTV.parse(text);
      if (!parsed.channels.length && !parsed.programmes.length) throw new Error('XMLTV kosong');

      const data = {
        channels: parsed.channels,
        programmes: parsed.programmes,
        fetchedAt: Date.now(),
        url: src.url,
      };
      await DB.set(`epg:${src.id}`, data);
      loaded.set(src.id, buildSourceIndex(data));

      src.status = 'ok';
      src.error = parsed.stats.truncated ? 'Sebagian program dipotong karena file sangat besar' : '';
      src.channelCount = parsed.stats.channels;
      src.programCount = parsed.stats.programmes;
      src.lastRefresh = Date.now();
      saveSources();
      mapping.clear();
      // Setelah sumber berubah, peta channel harus dihitung ulang supaya
      // status EPG tidak tertinggal di "belum dipetakan".
      if (typeof Library !== 'undefined' && Library.all) {
        try { remap(Library.all()); } catch (e) { console.warn('[EPG] remap:', e && e.message); }
      }
      emit('progress', { id, status: 'ok' });
      emit('change');
      return parsed.stats;
    } catch (err) {
      src.status = 'error';
      src.error = err && err.message ? err.message : 'Gagal memuat EPG';
      saveSources();
      emit('progress', { id, status: 'error', error: src.error });
      emit('change');
      throw err;
    } finally {
      loadingCount = Math.max(0, loadingCount - 1);
    }
  }

  async function refreshAll({ onlyStale = false, hours = 12 } = {}) {
    for (const src of sources()) {
      if (!src.enabled) continue;
      if (onlyStale && src.lastRefresh && Date.now() - src.lastRefresh < hours * 3600000) continue;
      try { await refreshSource(src.id); } catch (e) { /* dicatat di status */ }
    }
  }

  function autoMatch(channel) {
    let best = null;
    for (const src of enabledSources()) {
      const data = loaded.get(src.id);
      if (!data) continue;
      const ids = [channel.tvgId, channel.tvgName, channel.title].filter(Boolean);
      let score = 0;
      let hit = null;

      if (channel.tvgId) {
        hit = data.byId.get(U.normalizeName(channel.tvgId));
        if (hit) score = 100;
      }
      if (!hit && channel.tvgName) {
        hit = data.byName.get(U.normalizeName(channel.tvgName));
        if (hit) score = 90;
      }
      if (!hit && channel.title) {
        hit = data.byName.get(U.normalizeName(channel.title));
        if (hit) score = 80;
      }
      if (!hit) {
        for (const candidate of [channel.tvgId, channel.tvgName, channel.title]) {
          const b = U.baseName(candidate);
          if (!b || b.length < 3) continue;
          hit = data.byBase.get(b);
          if (hit) { score = 65; break; }
        }
      }
      if (!hit) {
        // Cocokkan longgar: nama xmltv memuat/memuat nama channel (min. 4 huruf).
        const wanted = U.baseName(channel.tvgName || channel.title);
        if (wanted && wanted.length >= 4) {
          for (const [base, xmlch] of data.byBase) {
            if (base.includes(wanted) || wanted.includes(base)) { hit = xmlch; score = 40; break; }
          }
        }
      }

      if (hit && score > (best ? best.score : 0)) {
        best = { sourceId: src.id, id: hit.id, score, how: score >= 80 ? 'id/nama' : 'nama mirip' };
      }
    }
    return best;
  }

  function manualRef(channelKey) {
    const ref = Store.state.epgMap[channelKey];
    if (!ref) return null;
    const [sourceId, id] = String(ref).split('|');
    if (!sourceId || !id) return null;
    return { sourceId, id, how: 'manual' };
  }

  function mapChannel(channel) {
    const manual = manualRef(channel.key);
    if (manual) return manual;
    return autoMatch(channel);
  }

  function remap(channels) {
    mapping.clear();
    for (const ch of channels) {
      // Film/series tidak punya EPG; melewatkannya menghemat banyak waktu pada playlist besar.
      if (ch.kind && ch.kind !== 'live') continue;
      const match = mapChannel(ch);
      if (match) mapping.set(ch.key, match);
    }
    emit('change');
    return mapping;
  }

  const getMapping = channelKey => mapping.get(channelKey) || null;

  function setManual(channelKey, sourceId, xmltvId) {
    if (!channelKey) return;
    if (sourceId && xmltvId) Store.state.epgMap[channelKey] = `${sourceId}|${xmltvId}`;
    else delete Store.state.epgMap[channelKey];
    Store.save('epgMap');
    mapping.delete(channelKey);
    emit('change');
  }

  function programsFor(channelKey) {
    const match = mapping.get(channelKey);
    if (!match) return null;
    const data = loaded.get(match.sourceId);
    if (!data) return null;
    return data.index.get(match.id) || [];
  }

  function nowNext(channelKey, now = Date.now()) {
    const list = programsFor(channelKey);
    if (!list || !list.length) return { now: null, next: null, status: list ? 'empty' : 'none' };
    const current = XMLTV.programAt(list, now);
    const next = XMLTV.nextAfter(list, now);
    return { now: current, next, status: current || next ? 'ok' : 'empty' };
  }

  function statusFor(channelKey) {
    if (!enabledSources().length) return 'none';
    if (isUpdating()) return 'updating';
    const match = mapping.get(channelKey);
    if (!match) return 'unmapped';
    const list = programsFor(channelKey);
    if (!list || !list.length) return 'empty';
    return 'ok';
  }

  function dayPrograms(channelKey, dayStartMs, hours = 24) {
    const list = programsFor(channelKey);
    if (!list) return [];
    const end = dayStartMs + hours * 3600000;
    const start = dayStartMs;
    let lo = 0, hi = list.length - 1, first = list.length;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid].e > start) { first = mid; hi = mid - 1; } else lo = mid + 1;
    }
    const out = [];
    for (let i = first; i < list.length && list[i].s < end; i++) out.push(list[i]);
    return out;
  }

  /** Semua program yang cocok untuk pencarian judul. */
  function searchPrograms(term, limit = 40) {
    const q = U.normalizeName(term);
    if (q.length < 2) return [];
    const out = [];
    const seen = new Set();
    for (const src of enabledSources()) {
      const data = loaded.get(src.id);
      if (!data) continue;
      for (const p of data.programmes) {
        if (out.length >= limit) return out;
        if (p.e < Date.now()) continue;
        if (!U.normalizeName(p.t).includes(q)) continue;
        const key = `${p.c}|${p.t}|${p.s}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ ...p, sourceId: src.id });
      }
    }
    return out;
  }

  function channelChoices() {
    const out = [];
    for (const src of enabledSources()) {
      const data = loaded.get(src.id);
      if (!data) continue;
      for (const ch of data.channels) {
        out.push({ sourceId: src.id, sourceName: src.name, id: ch.id, names: ch.names });
      }
    }
    return out;
  }

  function clearAll() {
    loaded.clear();
    mapping.clear();
  }

  function autoRefreshIfNeeded() {
    const hours = Store.state.settings.epgRefreshHours || 12;
    const stale = sources().filter(s => s.enabled && (!s.lastRefresh || Date.now() - s.lastRefresh > hours * 3600000));
    if (stale.length) refreshAll({ onlyStale: true, hours }).catch(() => {});
  }

  return {
    on, sources, enabledSources, loadAll, addSource, updateSource, removeSource,
    refreshSource, refreshAll, remap, getMapping, setManual, mapChannel,
    programsFor, nowNext, statusFor, dayPrograms, searchPrograms, channelChoices,
    clearAll, autoRefreshIfNeeded, isUpdating,
  };
})();
window.EPG = EPG;
