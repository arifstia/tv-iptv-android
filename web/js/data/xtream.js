/**
 * xtream.js — dukungan Xtream Codes API (player_api.php) selain M3U.
 *
 * Alur: login (info akun) → kategori + daftar Live / Film (VOD) / Series →
 * diubah ke bentuk channel yang sama dengan hasil parser M3U, sehingga seluruh
 * aplikasi (Library, EPG, favorit, pencarian) memakainya tanpa perubahan besar.
 *
 * Series tidak punya URL langsung: episode diambil saat dipilih
 * (get_series_info), lalu dimainkan sebagai daftar putar per season.
 */
const Xtream = (() => {
  const seriesCache = new Map();    // "<playlistId>:<seriesId>" -> seasons[]
  const enc = encodeURIComponent;

  // ------------------------------------------------------------ input URL
  function parseQuery(query) {
    const out = {};
    String(query || '').split('&').forEach(pair => {
      if (!pair) return;
      const eq = pair.indexOf('=');
      const k = eq < 0 ? pair : pair.slice(0, eq);
      let v = eq < 0 ? '' : pair.slice(eq + 1);
      try { v = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) { /* biarkan apa adanya */ }
      out[k.toLowerCase()] = v;
    });
    return out;
  }

  /** "host:port", "http://host/get.php?..." → "http://host:port" (tanpa slash akhir). */
  function normalizeServer(input) {
    let raw = String(input || '').trim();
    if (!raw) throw new Error('Alamat server wajib diisi');
    if (!/^https?:\/\//i.test(raw)) raw = `http://${raw}`;
    raw = raw.replace(/[?#].*$/, '')
      .replace(/\/(player_api|get|xmltv|panel_api|portal)\.php$/i, '')
      .replace(/\/+$/, '');
    if (!/^https?:\/\/[^\/\s]+/i.test(raw)) throw new Error('Alamat server tidak valid');
    return raw;
  }

  /**
   * Mengenali URL M3U gaya Xtream (get.php?username=…&password=…) supaya bisa
   * ditawarkan pindah ke API. Mengembalikan null bila bukan Xtream.
   */
  function parseUrl(text) {
    const m = /^(https?:\/\/[^?#]+?)\/(?:get|player_api|xmltv|panel_api)\.php\?(.+)$/i.exec(String(text || '').trim());
    if (!m) return null;
    const q = parseQuery(m[2]);
    if (!q.username || !q.password) return null;
    try { return { server: normalizeServer(m[1]), username: q.username, password: q.password }; }
    catch (e) { return null; }
  }

  // ----------------------------------------------------------------- URL
  function apiUrl(item, action, extra) {
    const x = item.xtream;
    let url = `${item.url}/player_api.php?username=${enc(x.username)}&password=${enc(x.password)}`;
    if (action) url += `&action=${action}`;
    if (extra) Object.keys(extra).forEach(k => { url += `&${k}=${enc(extra[k])}`; });
    return url;
  }
  const cred = item => `${enc(item.xtream.username)}/${enc(item.xtream.password)}`;
  const liveUrl = (item, id, fmt) => `${item.url}/live/${cred(item)}/${id}.${fmt || item.xtream.format || 'm3u8'}`;
  const movieUrl = (item, id, ext) => `${item.url}/movie/${cred(item)}/${id}.${ext || 'mp4'}`;
  const episodeUrl = (item, id, ext) => `${item.url}/series/${cred(item)}/${id}.${ext || 'mp4'}`;
  const epgUrl = item => `${item.url}/xmltv.php?username=${enc(item.xtream.username)}&password=${enc(item.xtream.password)}`;

  // --------------------------------------------------------------- helpers
  const toArray = data => {
    if (Array.isArray(data)) return data;
    if (data && typeof data === 'object') return Object.keys(data).map(k => data[k]).filter(v => v && typeof v === 'object');
    return [];
  };
  const clean = value => String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  const httpOnly = url => (U.isHttp(url) ? String(url).trim() : '');

  function categoryMap(list) {
    const map = new Map();
    toArray(list).forEach(c => { if (c && c.category_id != null) map.set(String(c.category_id), clean(c.category_name)); });
    return map;
  }

  // ------------------------------------------------------------ memuat data
  /**
   * Hasil bentuknya sama dengan M3U.parse(): { channels, groups, counts, stats, epgUrl }
   * ditambah { account, warnings }.
   */
  async function load(item) {
    if (!item || !item.xtream || !item.xtream.username || !item.xtream.password) {
      throw new Error('Username dan password Xtream belum diisi');
    }

    // 1) Login + info akun.
    const info = await Net.json(apiUrl(item), { timeout: 30000 });
    const ui = info && info.user_info;
    if (!ui) throw new Error('Server tidak membalas data akun Xtream — periksa alamat server dan port');
    if (String(ui.auth) === '0') throw new Error('Login ditolak — periksa username dan password');
    const status = clean(ui.status) || 'Active';
    const expSec = Number(ui.exp_date) || 0;
    if (/expired|banned|disabled/i.test(status)) {
      throw new Error(`Akun ${status.toLowerCase()}${expSec ? ` (berakhir ${U.fmtDate(new Date(expSec * 1000))})` : ''}`);
    }
    const account = {
      status,
      exp: expSec ? expSec * 1000 : 0,
      maxCons: Number(ui.max_connections) || 0,
      activeCons: Number(ui.active_cons) || 0,
    };

    // 2) Daftar per jenis. Satu jenis gagal tidak boleh menggagalkan semuanya.
    const warnings = [];
    const fetchList = async (label, action, extra) => {
      try { return toArray(await Net.json(apiUrl(item, action, extra), { timeout: 120000 })); }
      catch (e) { warnings.push(`${label}: ${e.message}`); return []; }
    };
    const liveCats = categoryMap(await fetchList('Kategori live', 'get_live_categories'));
    const live = await fetchList('Live', 'get_live_streams');
    const vodCats = categoryMap(await fetchList('Kategori film', 'get_vod_categories'));
    const vod = await fetchList('Film', 'get_vod_streams');
    const serCats = categoryMap(await fetchList('Kategori series', 'get_series_categories'));
    const series = await fetchList('Series', 'get_series');

    if (!live.length && !vod.length && !series.length) {
      throw new Error(warnings.length ? warnings[0] : 'Akun ini tidak berisi channel, film, maupun series');
    }

    // 3) Jadikan channel.
    const fmt = item.xtream.format || 'm3u8';
    const channels = [];
    const base = (extra) => Object.assign({
      idx: channels.length, id: `${item.id}:${channels.length + 1}`,
      tvgId: '', tvgName: '', logo: '', chno: 0, url: '', duration: -1,
      headers: null, isVod: false, dup: false, dupName: false,
    }, extra);

    live.forEach(s => {
      if (!s || s.stream_id == null) return;
      const title = clean(s.name) || 'Tanpa Nama';
      channels.push(base({
        title, name: title,
        tvgId: clean(s.epg_channel_id),
        logo: httpOnly(s.stream_icon),
        group: liveCats.get(String(s.category_id)) || 'Lainnya',
        chno: Number(s.num) || 0,
        url: liveUrl(item, s.stream_id, fmt),
        kindHint: 'live',
        keyHint: `l${s.stream_id}`,
        x: { t: 'live', id: s.stream_id },
      }));
    });

    vod.forEach(s => {
      if (!s || s.stream_id == null) return;
      const title = clean(s.name) || 'Tanpa Nama';
      channels.push(base({
        title, name: title,
        logo: httpOnly(s.stream_icon),
        group: `VOD · ${vodCats.get(String(s.category_id)) || 'Lainnya'}`,
        url: movieUrl(item, s.stream_id, clean(s.container_extension)),
        isVod: true, kindHint: 'movie',
        keyHint: `m${s.stream_id}`,
        x: { t: 'movie', id: s.stream_id },
      }));
    });

    series.forEach(s => {
      if (!s || s.series_id == null) return;
      const title = clean(s.name) || 'Tanpa Nama';
      channels.push(base({
        title, name: title,
        logo: httpOnly(s.cover),
        group: `Series · ${serCats.get(String(s.category_id)) || 'Lainnya'}`,
        url: '',                     // diisi per episode saat dipilih
        isVod: true, kindHint: 'series',
        keyHint: `s${s.series_id}`,
        x: { t: 'series', id: s.series_id },
      }));
    });

    const counts = {};
    channels.forEach(c => { counts[c.group] = (counts[c.group] || 0) + 1; });
    const groups = Object.keys(counts).sort((a, b) => a.localeCompare(b, 'id'));

    return {
      channels, groups, counts, account, warnings,
      epgUrl: live.length ? epgUrl(item) : '',
      stats: {
        total: channels.length,
        groups: groups.length,
        duplicates: 0,
        nameDuplicates: 0,
        vod: vod.length + series.length,
      },
    };
  }

  // ------------------------------------------------------------- series
  function readInfo(ep) {
    return ep && ep.info && typeof ep.info === 'object' && !Array.isArray(ep.info) ? ep.info : {};
  }

  /** episodes bisa berupa objek {"1":[…]} atau array; samakan jadi [{number, episodes[]}]. */
  function normalizeSeasons(data) {
    const eps = data && data.episodes;
    const bySeason = new Map();
    const add = (ep, hint) => {
      if (!ep || ep.id == null) return;
      const number = Number(ep.season) || Number(hint) || 1;
      if (!bySeason.has(number)) bySeason.set(number, []);
      const info = readInfo(ep);
      bySeason.get(number).push({
        id: ep.id,
        num: Number(ep.episode_num) || 0,
        title: clean(ep.title),
        ext: clean(ep.container_extension),
        duration: Number(info.duration_secs) || 0,
        image: httpOnly(info.movie_image),
      });
    };
    if (Array.isArray(eps)) {
      eps.forEach((v, i) => (Array.isArray(v) ? v.forEach(ep => add(ep, i + 1)) : add(v, 0)));
    } else if (eps && typeof eps === 'object') {
      Object.keys(eps).forEach(k => {
        const v = eps[k];
        (Array.isArray(v) ? v : [v]).forEach(ep => add(ep, k));
      });
    }
    return [...bySeason.keys()].sort((a, b) => a - b).map(number => {
      const episodes = bySeason.get(number).sort((a, b) => a.num - b.num);
      episodes.forEach((e, i) => { if (!e.num) e.num = i + 1; });
      return { number, episodes };
    });
  }

  async function seriesSeasons(item, seriesId) {
    const key = `${item.id}:${seriesId}`;
    if (seriesCache.has(key)) return seriesCache.get(key);
    const data = await Net.json(apiUrl(item, 'get_series_info', { series_id: seriesId }), { timeout: 45000 });
    const seasons = normalizeSeasons(data);
    if (seasons.length) seriesCache.set(key, seasons);
    return seasons;
  }

  function episodeChannel(item, series, seasonNo, ep) {
    const tag = `S${U.pad2(seasonNo)}E${U.pad2(ep.num)}`;
    // Judul server sering sudah berisi "Nama Series - S01E01 - Judul"; ambil judulnya saja.
    const short = ep.title.replace(/^.*?\bS\d{1,2}\s*E\d{1,3}\b\s*[-–:.]*\s*/i, '').trim();
    return {
      key: `${series.key}:s${seasonNo}e${ep.num}`,
      id: `${series.key}:s${seasonNo}e${ep.num}`,
      title: `${series.title} ${tag}`,
      name: `${series.title} ${tag}`,
      epLabel: `E${U.pad2(ep.num)} · ${short || `Episode ${ep.num}`}`,
      logo: ep.image || series.logo || '',
      group: series.group,
      chno: 0, tvgId: '', tvgName: '',
      url: episodeUrl(item, ep.id, ep.ext),
      kind: 'series', isVod: true,
      duration: ep.duration || -1,
      headers: null,
      playlistId: series.playlistId,
      playlistName: series.playlistName,
      x: { t: 'ep', id: ep.id, series: series.key },
    };
  }

  /** Pilih season → episode, lalu putar. Dipanggil App.play() untuk item series. */
  async function playSeries(channel) {
    const item = Playlists.get(channel.playlistId);
    if (!item || !item.xtream) { UI.toast('Playlist Xtream untuk series ini tidak ditemukan', { type: 'error' }); return; }
    if (Library.isLocked(channel)) {
      const ok = await App.requirePin(`Series "${channel.title}" terkunci`);
      if (!ok) return;
    }

    const close = UI.busy('Memuat daftar episode…');
    let seasons;
    try { seasons = await seriesSeasons(item, channel.x.id); }
    catch (e) { close(); UI.toast(`Gagal memuat episode: ${e.message}`, { type: 'error', ms: 5000 }); return; }
    close();
    if (!seasons.length) { UI.toast('Belum ada episode untuk series ini'); return; }

    let season = seasons[0];
    if (seasons.length > 1) {
      const pick = await UI.choice({
        title: channel.title,
        subtitle: 'Pilih season',
        items: seasons.map(s => ({ label: `Season ${s.number}`, note: `${s.episodes.length} episode`, value: s.number })),
      });
      if (pick == null) return;
      season = seasons.find(s => s.number === pick) || seasons[0];
    }

    const episodes = season.episodes.map(ep => episodeChannel(item, channel, season.number, ep));
    const picked = await UI.choice({
      title: `${channel.title} · Season ${season.number}`,
      subtitle: 'Pilih episode',
      items: episodes.map(ep => {
        const prog = Store.getProgress(ep.key);
        const note = prog && prog.pos > 20 ? `Lanjut ${U.fmtClock(prog.pos)}` : (ep.duration > 0 ? U.fmtDuration(ep.duration) : '');
        return { label: ep.epLabel, note, value: ep.key };
      }),
    });
    if (picked == null) return;
    const target = episodes.find(e => e.key === picked);
    if (target) Player.open(target, { contextList: episodes });
  }

  return {
    parseUrl, normalizeServer, load, playSeries,
    liveUrl, movieUrl, episodeUrl, epgUrl, normalizeSeasons,
  };
})();
window.Xtream = Xtream;
