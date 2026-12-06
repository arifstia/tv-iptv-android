/**
 * app.js — bootstrap, router, remote dispatch, dan jembatan antar modul.
 * Tidak ada menu kosong: setiap nama di sidebar punya view nyata.
 */
const App = (() => {
  const $ = id => document.getElementById(id);

  const NAV = [
    { id: 'home', label: 'Home', icon: 'home' },
    { id: 'live', label: 'Live TV', icon: 'live', live: true },
    { id: 'movies', label: 'Movies', icon: 'movie' },
    { id: 'series', label: 'Series', icon: 'series' },
    { id: 'categories', label: 'Kategori', icon: 'grid' },
    { id: 'favorites', label: 'Favorit', icon: 'star' },
    { id: 'epg', label: 'EPG', icon: 'calendar' },
    { id: 'search', label: 'Cari', icon: 'search' },
    { id: 'settings', label: 'Pengaturan', icon: 'sliders' },
  ];

  const VIEWS = {
    home: { el: 'view-home', title: 'Home', render: root => HomeView.render(root), data: true },
    live: { el: 'view-live', title: 'Live TV', render: root => Browse.renderLive(root), data: true, focus: '.grid [data-ch-key]' },
    movies: { el: 'view-movies', title: 'Movies', render: root => Browse.renderMovies(root), data: true, focus: '.grid [data-ch-key]' },
    series: { el: 'view-series', title: 'Series', render: root => Browse.renderSeries(root), data: true, focus: '.grid [data-ch-key]' },
    categories: { el: 'view-categories', title: 'Kategori', render: root => Browse.renderCategories(root), data: true, focus: '.group-grid [data-group]' },
    group: { el: 'view-group', title: 'Kategori', render: (root, params) => Browse.renderGroup(root, params), data: true, focus: '.grid [data-ch-key]' },
    favorites: { el: 'view-favorites', title: 'Favorit', render: root => Browse.renderFavorites(root), data: true, focus: '.grid [data-ch-key]' },
    epg: { el: 'view-epg', title: 'EPG', render: root => EpgView.render(root), data: true, focus: '.epg-ch' },
    search: { el: 'view-search', title: 'Cari', render: root => SearchView.render(root), data: true },
    settings: { el: 'view-settings', title: 'Pengaturan', render: root => SettingsView.render(root), data: false },
    playlists: { el: 'view-playlists', title: 'Playlist', render: root => PlaylistsView.render(root), data: false },
    'epg-sources': { el: 'view-epg-sources', title: 'Sumber EPG', render: root => EpgSourcesView.render(root), data: false },
    'epg-map': { el: 'view-epg-map', title: 'Pemetaan EPG', render: (root, p) => EpgMapView.render(root, p), data: false },
    manage: { el: 'view-manage', title: 'Kelola Channel', render: root => ManageView.render(root), data: true, focus: '[data-ch-key]' },
  };

  const els = {};
  let current = null;
  let currentParams = {};
  let history = [];
  let libraryReady = false;
  let refreshTimer = null;
  let clockTimer = null;
  let exiting = false;

  // ------------------------------------------------------------------ boot
  function init() {
    els.app = $('app');
    els.sidebar = $('sidebar');
    els.menu = $('sidebar-menu');
    els.main = $('main');
    els.views = $('views');
    els.player = $('player');
    els.splash = $('splash');

    document.body.classList.toggle('reduce-motion', !!Store.state.settings.reduceMotion);
    Theme.init();
    I18n.setLang(Store.state.settings.lang);
    buildViews();
    buildSidebar();
    updateClock();
    clockTimer = setInterval(updateClock, 15000);

    Keys.init();
    UI.init();
    Player.init();
    Player.startClock();

    bindKeys();
    bindGlobal();
    updateConnection();

    // Tampilkan UI secepat mungkin; data dimuat di belakang.
    go('home', {}, { push: false });
    bootData();
  }

  function buildViews() {
    Object.keys(VIEWS).forEach(name => {
      const def = VIEWS[name];
      if (document.getElementById(def.el)) return;
      const sec = document.createElement('section');
      sec.id = def.el;
      sec.className = 'view hidden';
      sec.setAttribute('aria-hidden', 'true');
      els.views.appendChild(sec);
    });
  }

  function buildSidebar() {
    els.menu.innerHTML = NAV.map(item => `
      <li>
        <button class="nav-item ${item.live ? 'has-live' : ''}" data-focusable="true" data-nav="${item.id}" data-focus-id="nav-${item.id}">
          <span class="nav-ico" aria-hidden="true">${V.icon(item.icon)}</span>
          <span class="nav-label">${item.label}</span>
          ${item.live ? '<span class="nav-live"><i></i>LIVE</span>' : '<span class="nav-dot"></span>'}
        </button>
      </li>`).join('');

    els.menu.addEventListener('click', ev => {
      const btn = ev.target.closest('[data-nav]');
      if (btn) go(btn.dataset.nav, {}, { push: false });
    });

    $('nav-playlists').addEventListener('click', () => go('playlists'));
    $('nav-manage').addEventListener('click', () => go('manage'));
  }

  function bootData() {
    // EPG dimuat di latar belakang: channel tidak boleh menunggu cache XMLTV.
    EPG.loadAll().catch(e => console.warn('[App] EPG cache:', e && e.message));

    // Beri waktu satu frame supaya home tampil sebelum kerja berat.
    setTimeout(() => {
      Library.load()
        .then(() => {
          libraryReady = true;
          updateSidebarCounts();
          renderSidebarActive();
          scheduleRefresh();
          Reminder.start();
          const startup = Store.state.settings.startup;
          if (startup === 'live') go('live', {}, { push: false });
          if (startup === 'last') playLastChannel();
          // Refresh jaringan ditunda: jangan berebut CPU dengan layar pertama.
          laterTask(() => Playlists.autoRefreshIfNeeded(), 12000);
          laterTask(() => {
            if (typeof EPG.autoRefreshIfNeeded === 'function') EPG.autoRefreshIfNeeded();
          }, 20000);
        })
        .catch(err => {
          console.error('[App] gagal memuat channel:', err);
          UI.toast('Gagal memuat playlist: ' + U.redact(err && err.message ? err.message : 'kesalahan tidak diketahui'),
            { type: 'error', ms: 5000 });
          hideSplash();
        });
    }, 30);

    // Splash tidak boleh menunggu unduhan jaringan.
    setTimeout(hideSplash, 700);
  }

  /** Kerja latar (refresh playlist/EPG) setelah layar pertama tenang. */
  function laterTask(fn, delay = 8000) {
    const run = () => { try { fn(); } catch (e) { console.warn('[App] tugas latar:', e && e.message); } };
    setTimeout(() => {
      if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 4000 });
      else run();
    }, delay);
  }

  function hideSplash() {
    if (!els.splash) return;
    els.splash.classList.add('is-done');
    setTimeout(() => { try { els.splash.remove(); } catch (e) { /* ignore */ } }, 420);
  }

  function bindGlobal() {
    Library.on(() => { libraryReady = true; updateSidebarCounts(); scheduleRefresh(); });
    // EPG.on menerima callback(event, payload), bukan nama event.
    EPG.on(event => {
      if (event === 'change' || event === 'sources' || event === 'update') scheduleRefresh();
    });

    window.addEventListener('online', updateConnection);
    window.addEventListener('offline', updateConnection);

    document.addEventListener('library:changed', () => scheduleRefresh());

    // Saat aplikasi disembunyikan, jangan biarkan video terus jalan di latar.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && Player.isActive()) {
        // Tetap putar audio? TV tidak butuh; jeda supaya hemat resource.
        try { Player.togglePlay(); } catch (e) { /* ignore */ }
      }
    });
  }

  function scheduleRefresh() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      updateSidebarCounts();
      if (Player.isActive()) return;
      if (current && VIEWS[current] && VIEWS[current].data) renderCurrent({ keepFocus: true });
    }, 220);
  }

  // ---------------------------------------------------------------- routing
  function go(name, params = {}, opts = {}) {
    if (!VIEWS[name]) name = 'home';
    if (opts.push !== false && current && current !== name) {
      history.push({ name: current, params: currentParams });
      if (history.length > 24) history.shift();
    }
    if (opts.push !== false && current === name && JSON.stringify(params) !== JSON.stringify(currentParams)) {
      history.push({ name: current, params: currentParams });
    }
    current = name;
    currentParams = params || {};

    Object.keys(VIEWS).forEach(key => {
      const sec = document.getElementById(VIEWS[key].el);
      if (!sec) return;
      const on = key === name;
      sec.classList.toggle('hidden', !on);
      sec.setAttribute('aria-hidden', on ? 'false' : 'true');
    });

    renderSidebarActive();
    const root = document.getElementById(VIEWS[name].el);
    renderInto(root, currentParams);
    // Fokus konten dibatasi ke view aktif; sidebar dicapai dengan LEFT dari tepi kiri.
    Focus.setScope(root, { autoFocus: false });
    focusView(root);
  }

  function renderInto(root, params) {
    try {
      VIEWS[current].render(root, params);
      root.scrollTop = 0;
    } catch (err) {
      console.error('[App] render gagal:', current, err);
      root.innerHTML = `<div class="empty"><div class="empty-ico">⚠</div>
        <h3>Tampilan gagal dimuat</h3><p>${U.escapeHtml(err && err.message ? err.message : 'Kesalahan tidak diketahui')}</p></div>`;
    }
  }

  function renderCurrent({ keepFocus = false } = {}) {
    const def = VIEWS[current];
    if (!def) return;
    const root = document.getElementById(def.el);
    if (!root) return;
    const focused = Focus.getCurrent();
    const keepKey = keepFocus && focused && focused.dataset ? focused.dataset.chKey : null;
    const keepAct = keepFocus && focused && focused.dataset ? focused.dataset.act : null;
    renderInto(root, currentParams);
    if (keepKey) {
      const el = root.querySelector(`[data-ch-key="${cssAttr(keepKey)}"]`);
      if (el) { Focus.focus(el, { scroll: false }); return; }
    }
    if (keepAct) {
      const el = root.querySelector(`[data-act="${cssAttr(keepAct)}"]`);
      if (el) { Focus.focus(el, { scroll: false }); return; }
    }
    Focus.focusFirst(root);
  }

  function focusView(root) {
    const def = VIEWS[current];
    const preferred = def && def.focus ? root.querySelector(def.focus) : null;
    if (preferred) { Focus.focus(preferred, { scroll: false }); return; }
    const first = root.querySelector('[data-focusable="true"]');
    if (first) Focus.focus(first, { scroll: false });
    else {
      const active = els.menu.querySelector('.nav-item.is-active');
      if (active) Focus.focus(active, { scroll: false });
    }
  }

  function back() {
    if (!history.length) {
      if (current !== 'home') { go('home', {}, { push: false }); return true; }
      confirmExit();
      return true;
    }
    const prev = history.pop();
    go(prev.name, prev.params, { push: false });
    return true;
  }

  function renderSidebarActive() {
    els.menu.querySelectorAll('[data-nav]').forEach(btn => {
      const on = btn.dataset.nav === current ||
        (current === 'group' && btn.dataset.nav === 'categories') ||
        (current === 'playlists' && false);
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-current', on ? 'page' : 'false');
    });
    const extra = els.sidebar.querySelectorAll('[data-extra-nav]');
    extra.forEach(btn => btn.classList.toggle('is-active', btn.dataset.extraNav === current));
    // Di HP sidebar jadi tab bawah yang bisa digeser: pastikan tab aktif terlihat.
    if (window.matchMedia && window.matchMedia('(max-width: 1100px)').matches) {
      const active = els.menu.querySelector('[data-nav].is-active');
      if (active && active.scrollIntoView) {
        const box = els.menu.getBoundingClientRect();
        const item = active.getBoundingClientRect();
        if (item.left < box.left || item.right > box.right) {
          active.scrollIntoView({ inline: 'center', block: 'nearest' });
        }
      }
    }
    const pl = $('nav-playlists');
    if (pl) pl.classList.toggle('is-active', current === 'playlists');
    const mg = $('nav-manage');
    if (mg) mg.classList.toggle('is-active', current === 'manage' ||
      current === 'epg-sources' || current === 'epg-map');
  }

  function updateSidebarCounts() {
    const counts = Library.counts();
    const navCount = $('nav-count');
    if (navCount) navCount.textContent = counts.total ? `${counts.total} channel` : 'Belum ada channel';
    const plCount = $('nav-playlists-count');
    if (plCount) plCount.textContent = String(Playlists.list().length);
  }

  function updateClock() {
    const el = $('sidebar-clock');
    if (el) el.textContent = U.fmtTime(new Date());
    const day = $('sidebar-day');
    if (day) day.textContent = U.fmtDate(new Date());
  }

  function updateConnection() {
    const online = navigator.onLine !== false;
    const box = $('conn-status');
    if (!box) return;
    box.classList.toggle('is-offline', !online);
    const label = box.querySelector('.conn-label');
    if (label) label.textContent = online ? 'Terhubung' : 'Tidak ada internet';
  }

  // ------------------------------------------------------------------ keys
  function bindKeys() {
    Keys.on(payload => {
      const { action } = payload;

      if (Player.isActive()) {
        if (Player.handleKey(payload)) return true;
        return navigate(action);
      }

      if (UI.isOpen()) return navigate(action);

      // Ketik nomor channel dari layar mana pun (tanpa membuka Live TV dulu).
      if (/^DIGIT_\d$/.test(action) && libraryReady) { Player.numberKey(action.slice(6)); return true; }

      if (Player.hasNumberEntry()) {
        if (action === 'ENTER') { Player.commitNumber(); return true; }
        if (action === 'BACK') { Player.cancelNumber(); return true; }
      }

      if (action === 'BACK') return back();
      if (action === 'HOME') { go('home', {}, { push: false }); return true; }
      if (action === 'GUIDE') { go('epg', {}, { push: false }); return true; }
      if (action === 'MENU') { go('settings', {}, { push: false }); return true; }
      if (action === 'CH_UP') { quickChannel(1); return true; }
      if (action === 'CH_DOWN') { quickChannel(-1); return true; }
      if (action === 'SEARCH_KEY') { go('search', {}, { push: false }); return true; }

      return navigate(action);
    });
  }

  function navigate(action) {
    const inSidebar = Focus.getScope() === els.sidebar;

    if (inSidebar) {
      if (action === 'RIGHT') { focusContent(); return true; }
      if (action === 'LEFT') return true;
      if (action === 'ENTER') { Focus.activate(); return true; }
      if (action === 'UP' || action === 'DOWN') { Focus.move(action); return true; }
      return false;
    }

    if (action === 'LEFT') {
      // Tidak ada kandidat di kiri konten? Masuk ke sidebar (hanya di UI utama).
      if (Focus.move('LEFT')) return true;
      if (!UI.isOpen() && !Player.isActive()) focusSidebar();
      return true;
    }

    switch (action) {
      case 'UP': Focus.move('UP'); return true;
      case 'DOWN': Focus.move('DOWN'); return true;
      case 'RIGHT': Focus.move('RIGHT'); return true;
      case 'ENTER': Focus.activate(); return true;
      case 'PG_UP': scrollPage(-1); return true;
      case 'PG_DOWN': scrollPage(1); return true;
      default: return false;
    }
  }

  function focusSidebar() {
    Focus.setScope(els.sidebar, { autoFocus: false });
    const active = els.menu.querySelector('.nav-item.is-active');
    const target = active || els.menu.querySelector('[data-nav]');
    if (target) Focus.focus(target, { scroll: false });
  }

  function focusContent() {
    const root = document.getElementById(VIEWS[current] && VIEWS[current].el);
    if (!root) return false;
    Focus.setScope(root, { autoFocus: false });
    if (!Focus.getCurrent()) Focus.focusFirst(root);
    else Focus.focus(Focus.getCurrent(), { scroll: false, force: true });
    return true;
  }

  function scrollPage(dir) {
    const main = els.main;
    if (main) main.scrollTop += dir * (main.clientHeight * 0.85);
    else {
      const root = document.getElementById(VIEWS[current] && VIEWS[current].el);
      if (root) root.scrollTop += dir * window.innerHeight * 0.8;
    }
  }

  function quickChannel(dir) {
    const list = Library.filter({ kind: 'live', sort: 'number' });
    if (!list.length) {
      UI.toast('Belum ada channel live');
      return;
    }
    const lastKey = Store.state.settings.lastChannel;
    let idx = list.findIndex(c => c.key === lastKey);
    if (idx < 0) idx = dir > 0 ? -1 : 0;
    const target = list[(idx + dir + list.length) % list.length];
    play(target, list);
  }

  function playLastChannel() {
    const key = Store.state.settings.lastChannel;
    const ch = Library.get(key) || Library.recent()[0] || Library.all()[0];
    if (!ch) return;
    play(ch, Library.filter({ kind: 'live', sort: 'number' }));
  }

  // --------------------------------------------------------------- playing
  function playKey(key, list) {
    const ch = Library.get(key);
    if (!ch) { UI.toast('Channel tidak ditemukan', { type: 'error' }); return; }
    play(ch, list);
  }

  function play(ch, list) {
    // Series Xtream tidak punya URL langsung: pilih season & episode dulu.
    if (ch && ch.x && ch.x.t === 'series' && !ch.url) { Xtream.playSeries(ch); return; }
    Player.open(ch, { contextList: Array.isArray(list) && list.length ? list : null });
  }

  function enterPlayer() {
    document.documentElement.classList.add('player-active');
    document.body.classList.add('player-active');
    els.app.classList.add('hidden');
    els.player.classList.remove('hidden');
    els.player.setAttribute('aria-hidden', 'false');
    window.scrollTo(0, 0);
  }

  function exitPlayer() {
    document.documentElement.classList.remove('player-active');
    document.body.classList.remove('player-active');
    els.app.classList.remove('hidden');
    els.player.classList.add('hidden');
    els.player.setAttribute('aria-hidden', 'true');
    document.title = 'TV IPTV — Samsung Tizen';
    Focus.clear();
    setTimeout(() => {
      const root = document.getElementById(VIEWS[current] && VIEWS[current].el);
      if (!root) return;
      Focus.setScope(root, { autoFocus: false });
      const last = Store.state.settings.lastChannel;
      const el = last && root.querySelector(`[data-ch-key="${cssAttr(last)}"]`);
      if (el) Focus.focus(el, { scroll: false });
      else Focus.focusFirst(root);
    }, 80);
  }

  function renderPlayerContext(ch) {
    if (ch) document.title = `${ch.title} — TV IPTV`;
  }

  // -------------------------------------------------------------- parental
  function requirePin(reason) {
    if (!Store.state.parental.enabled || !Store.state.parental.hash) return Promise.resolve(true);
    return UI.prompt({
      title: 'PIN diperlukan',
      subtitle: reason || 'Konten ini dikunci',
      label: 'PIN parental',
      password: true,
      okText: 'Buka',
      hint: 'Masukkan PIN 4–8 angka.',
    }).then(value => {
      if (value == null) return false;
      if (verifyPin(value)) return true;
      UI.toast('PIN salah', { type: 'error' });
      return false;
    });
  }

  function verifyPin(pin) {
    const p = Store.state.parental;
    if (!p.hash || !p.salt) return false;
    try { return Hash.pin(String(pin), p.salt, p.iterations || 6000) === p.hash; }
    catch (e) { return false; }
  }

  async function changePin({ force = false } = {}) {
    const p = Store.state.parental;
    if (!force && p.hash) {
      const old = await UI.prompt({
        title: 'PIN saat ini',
        label: 'Masukkan PIN lama',
        password: true,
        okText: 'Lanjut',
      });
      if (old == null) return false;
      if (!verifyPin(old)) { UI.toast('PIN lama salah', { type: 'error' }); return false; }
    }
    const pin1 = await UI.prompt({
      title: p.hash ? 'PIN baru' : 'Buat PIN',
      label: 'PIN 4–8 angka',
      password: true,
      okText: 'Lanjut',
      hint: 'PIN disimpan sebagai hash, bukan teks biasa.',
    });
    if (pin1 == null) return false;
    if (!/^\d{4,8}$/.test(pin1)) {
      UI.toast('PIN harus 4–8 angka', { type: 'error' });
      return changePin({ force: true });
    }
    const pin2 = await UI.prompt({
      title: 'Ulangi PIN',
      label: 'Ketik ulang PIN',
      password: true,
      okText: 'Simpan',
    });
    if (pin2 == null) return false;
    if (pin1 !== pin2) {
      UI.toast('PIN tidak sama, coba lagi', { type: 'error' });
      return changePin({ force: true });
    }
    const salt = Hash.randomSalt();
    Store.state.parental = {
      ...p,
      salt,
      hash: Hash.pin(pin1, salt, 6000),
      iterations: 6000,
      pinSetAt: Date.now(),
    };
    Store.save('parental');
    UI.toast('PIN tersimpan');
    return true;
  }

  // ------------------------------------------------------------------ misc
  async function refreshLibrary(force = false) {
    try {
      await Library.load({ force });
      libraryReady = true;
      updateSidebarCounts();
      renderCurrent({ keepFocus: true });
    } catch (e) {
      UI.toast('Gagal memuat ulang: ' + e.message, { type: 'error' });
    }
  }

  function resetApp() {
    UI.confirm({
      title: 'Reset aplikasi?',
      message: 'Semua playlist, sumber EPG, favorit, riwayat, dan pengaturan di TV ini akan dihapus. Tindakan ini tidak bisa dibatalkan.',
      okText: 'Hapus semua', danger: true,
    }).then(async ok => {
      if (!ok) return;
      const close = UI.busy('Membersihkan data…');
      try {
        Store.wipe();
        await DB.clearPrefix('');
        try { localStorage.removeItem('tviptv.backup.last'); } catch (e) { /* ignore */ }
        close();
        location.reload();
      } catch (e) {
        close();
        UI.toast('Gagal reset: ' + e.message, { type: 'error' });
      }
    });
  }

  function applyMotion() {
    document.body.classList.toggle('reduce-motion', !!Store.state.settings.reduceMotion);
  }

  function confirmExit() {
    if (!Store.state.settings.exitConfirm) { quit(); return; }
    UI.confirm({
      title: 'Keluar dari TV IPTV?',
      message: 'Pemutaran akan berhenti dan aplikasi ditutup.',
      okText: 'Keluar',
      cancelText: 'Tetap di sini',
    }).then(ok => { if (ok) quit(); });
  }

  function quit() {
    if (exiting) return;
    exiting = true;
    try { Player.close(); } catch (e) { /* ignore */ }
    try {
      if (typeof tizen !== 'undefined' && tizen.application) {
        tizen.application.getCurrentApplication().exit();
        return;
      }
    } catch (e) { /* lanjut fallback */ }
    try { window.close(); } catch (e) { /* ignore */ }
    exiting = false;
  }

  function cssAttr(value) {
    return String(value == null ? '' : value).replace(/["\\]/g, '\\$&');
  }

  return {
    init, go, back, playKey, play, requirePin, changePin, refreshLibrary,
    resetApp, applyMotion, enterPlayer, exitPlayer, renderPlayerContext,
    currentView: () => current,
    isLibraryReady: () => libraryReady,
  };
})();
window.App = App;

window.addEventListener('load', () => {
  try { App.init(); }
  catch (err) {
    console.error('[App] init gagal:', err);
    const splash = document.getElementById('splash');
    if (splash) {
      splash.innerHTML = `<div class="splash-box"><div class="splash-logo">TV</div>
        <h1>Aplikasi gagal dimulai</h1><p>${String(err && err.message ? err.message : err)}</p></div>`;
    }
  }
});
