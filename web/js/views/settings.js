/**
 * settings.js (view) — pengaturan nyata, tanpa tombol kosong.
 * Setiap baris di sini punya efek yang benar-benar dipakai aplikasi.
 */
const SettingsView = (() => {
  const S = () => Store.state.settings;

  const APP_URL = 'https://github.com/arifstia/tv-iptv-android';

  /** Versi asli dari APK kalau jalan di Android; versi web kalau di Tizen. */
  function appVersion() {
    try {
      if (window.AndroidPlayer && typeof AndroidPlayer.appVersion === 'function') {
        return AndroidPlayer.appVersion();
      }
    } catch (e) { /* ignore */ }
    return '2.2.1';
  }

  function row(act, title, sub, value = '', extra = '') {
    return `<button class="set-row" data-focusable="true" data-act="${act}">
      <span class="set-label"><span class="set-title">${V.esc(title)}</span>${sub ? `<span class="set-sub">${V.esc(sub)}</span>` : ''}</span>
      <span class="set-value">${value}${extra}</span>
      <span class="set-arrow">›</span>
    </button>`;
  }

  function section(title, rows, note = '') {
    return `<section class="set-section"><h3>${V.esc(title)}</h3>${note ? `<p class="set-note">${V.esc(note)}</p>` : ''}<div class="set-rows">${Array.isArray(rows) ? rows.join('') : rows}</div></section>`;
  }

  const onOff = value => `<span class="pill ${value ? 'pill-on' : ''}">${value ? 'Aktif' : 'Nonaktif'}</span>`;

  function render(root) {
    const s = S();
    const pl = Playlists.list();
    const epgSrc = EPG.enabledSources();
    const counts = Library.counts();
    const parental = Store.state.parental;
    const mapped = Library.all().filter(ch => EPG.getMapping(ch.key)).length;

    V.mount(root, `
      ${V.stickyHeader(`<div><h1>Pengaturan</h1><p>Semua opsi di sini aktif dipakai aplikasi</p></div>`)}
      <div class="settings-grid">

        ${section('Pemutaran', [
          row('toggle-reconnect', 'Sambung ulang otomatis', 'Coba lagi saat stream terputus', onOff(s.autoReconnect)),
          row('retry-count', 'Jumlah percobaan ulang', 'Sebelum menampilkan error', `${s.retryCount}×`),
          row('buffer-profile', 'Profil buffering', 'Cepat mulai atau stabil di koneksi lemah', V.esc(profileLabel(s.bufferProfile))),
          row('start-quality', 'Kualitas awal', 'Untuk stream adaptif (HLS)', V.esc(qualityLabel(s.startQuality))),
          row('audio-lang', 'Bahasa audio utama', 'Dipilih otomatis bila tersedia', V.esc(s.audioLang ? Player.langName(s.audioLang) : 'Otomatis')),
          row('sub-lang', 'Subtitle otomatis', 'Dipakai bila stream punya subtitle', V.esc(subLabel(s.subLang))),
          row('sub-size', 'Ukuran subtitle', 'Teks subtitle di layar', V.esc({ sm: 'Kecil', md: 'Sedang', lg: 'Besar' }[s.subSize] || 'Sedang')),
          row('aspect', 'Rasio layar', 'Cara video mengisi layar', V.esc(s.aspect === 'fit' ? 'Fit (letterbox)' : s.aspect === 'fill' ? 'Penuh (crop)' : s.aspect)),
        ])}

        ${section('Tampilan', [
          row('language', 'Bahasa', 'Bahasa tampilan aplikasi', s.lang === 'en' ? 'English' : 'Bahasa Indonesia'),
          row('startup', 'Halaman awal', 'Saat aplikasi dibuka', V.esc(startupLabel(s.startup))),
          row('text-size', 'Ukuran teks', 'Besar kecilnya tulisan di seluruh aplikasi', V.esc(Theme.sizeLabel(s.textSize))),
          row('toggle-numbers', 'Tampilkan nomor channel', 'Nomor dari tvg-chno bila ada', onOff(s.showChannelNumbers)),
          row('toggle-motion', 'Kurangi animasi', 'Untuk TV yang terasa lambat', onOff(s.reduceMotion)),
        ])}

        <section class="set-section">
          <h3>Tema warna</h3>
          <p class="set-note">Pilih palet aksen. Berlaku langsung di seluruh aplikasi.</p>
          <div class="theme-picker">
            ${Theme.LIST.map(t => `
              <button class="theme-swatch ${Theme.currentTheme() === t.id ? 'is-active' : ''}"
                data-focusable="true" data-act="theme" data-value="${t.id}">
                <span class="theme-dot" style="--sw1:${t.c1};--sw2:${t.c2}" aria-hidden="true"></span>
                <span><span class="theme-name">${V.esc(t.name)}</span>
                <span class="theme-note">${V.esc(t.note)}</span></span>
              </button>`).join('')}
          </div>
        </section>

        ${section('Playlist', [
          row('open-playlists', 'Kelola playlist', `${pl.length} playlist · ${counts.total} channel`, ''),
          row('refresh-playlists', 'Perbarui semua playlist', pl.length ? 'Unduh ulang sekarang' : 'Belum ada playlist', ''),
          row('toggle-autopl', 'Perbarui otomatis', 'Saat aplikasi dibuka', onOff(s.autoUpdatePlaylists)),
          row('refresh-hours', 'Interval pembaruan', 'Seberapa sering playlist diambil ulang', `${s.playlistRefreshHours} jam`),
        ])}

        ${section('EPG', [
          row('epg-sources', 'Sumber EPG', epgSrc.length ? `${epgSrc.length} aktif` : 'Belum ada', ''),
          row('epg-refresh', 'Perbarui EPG', epgSrc.length ? 'Unduh ulang XMLTV' : 'Tambahkan sumber dulu', ''),
          row('epg-hours', 'Jendela timeline', 'Lebar waktu di EPG Guide', `${s.epgGridHours} jam`),
          row('epg-map', 'Pemetaan channel', `${mapped} dari ${counts.total} terpetakan`, ''),
        ], 'Status channel: EPG tersedia, tanpa info program, atau belum terpetakan.')}

        ${section('Keamanan (Parental Control)', [
          row('parental-toggle', 'Kunci konten', 'PIN diperlukan untuk channel terkunci', onOff(parental.enabled)),
          row('parental-pin', parental.hash ? 'Ubah PIN' : 'Buat PIN', 'PIN disimpan sebagai hash, bukan teks', ''),
          row('parental-groups', 'Kategori terkunci', `${(parental.lockedGroups || []).length} kategori`, ''),
        ], 'Channel yang grupnya dikunci akan meminta PIN saat dibuka.')}

        ${section('Data', [
          row('backup', 'Ekspor backup', 'Simpan pengaturan & daftar channel', ''),
          row('restore', 'Impor backup', 'Dari penyimpanan TV atau backup internal', ''),
          row('storage', 'Penyimpanan', 'Cache channel & EPG', V.esc(root.__storageLabel || '—')),
          row('clear-cache', 'Bersihkan cache', 'Channel & EPG akan diunduh ulang', ''),
          row('reset', 'Reset aplikasi', 'Hapus semua pengaturan & playlist', '', ''),
        ])}

        ${section('Tentang', [
          row('about', 'TV IPTV samsung tizen', `Versi ${appVersion()} · by ar_sep`, ''),
        ], `Pemutar: ${Player.backendName()} · ${screen.width}×${screen.height}${Player.lastTuning().length ? ' · Tuning aktif: ' + Player.lastTuning().join(', ') : ''}`)}
      </div>`);

    root.onclick = onClick;
    updateStorageLabel(root);
  }

  function updateStorageLabel(root) {
    if (typeof DB.estimate !== 'function') return;
    DB.estimate().then(est => {
      const el = root.querySelector('[data-act="storage"] .set-value');
      if (el) el.textContent = est.quota ? `${U.bytesLabel(est.usage || 0)} / ${U.bytesLabel(est.quota)}` : '—';
    }).catch(() => {});
  }

  const profileLabel = key => (Player.BUFFER_PROFILES[key] || Player.BUFFER_PROFILES.normal).label;
  const qualityLabel = key => (Player.QUALITIES[key] || Player.QUALITIES.average).label;
  function subLabel(value) {
    if (!value || value === 'off') return 'Mati';
    if (value === 'on') return 'Trek pertama';
    return Player.langName(value) || value;
  }
  const langItems = (extra = []) => [...extra, ...Player.LANGS.map(l => ({ label: l[1], value: l[0] }))];

  function startupLabel(value) {
    return value === 'last' ? 'Channel terakhir' : value === 'live' ? 'Live TV' : 'Home';
  }

  function onClick(ev) {
    const rowEl = ev.target.closest('[data-act]');
    if (!rowEl) return;
    const act = rowEl.dataset.act;
    const root = document.getElementById('view-settings');
    const s = S();
    const rerender = (focusAct) => {
      render(root);
      if (focusAct) {
        const el = root.querySelector(`[data-act="${focusAct}"]`);
        if (el) Focus.focus(el);
      }
    };

    switch (act) {
      case 'toggle-reconnect':
        Store.patchSettings({ autoReconnect: !s.autoReconnect });
        rerender(act);
        break;
      case 'retry-count':
        UI.choice({
          title: 'Jumlah percobaan ulang',
          items: [0, 1, 2, 3, 5].map(n => ({ label: `${n} kali`, value: n, note: n === 0 ? 'Langsung tampilkan error' : '' })),
        }).then(v => { if (v != null) { Store.patchSettings({ retryCount: v }); rerender(act); } });
        break;
      case 'buffer-profile':
        UI.choice({
          title: 'Profil buffering',
          subtitle: 'Berlaku untuk channel yang dibuka berikutnya',
          items: Object.keys(Player.BUFFER_PROFILES).map(k => ({
            label: Player.BUFFER_PROFILES[k].label, value: k, note: Player.BUFFER_PROFILES[k].note,
          })),
        }).then(v => { if (v != null) { Store.patchSettings({ bufferProfile: v }); rerender(act); } });
        break;
      case 'start-quality':
        UI.choice({
          title: 'Kualitas awal',
          subtitle: 'Hanya berpengaruh pada stream adaptif (HLS/DASH)',
          items: Object.keys(Player.QUALITIES).map(k => ({
            label: Player.QUALITIES[k].label, value: k, note: Player.QUALITIES[k].note,
          })),
        }).then(v => { if (v != null) { Store.patchSettings({ startQuality: v }); rerender(act); } });
        break;
      case 'audio-lang':
        UI.choice({
          title: 'Bahasa audio utama',
          items: langItems([{ label: 'Otomatis', value: '', note: 'Ikuti pilihan bawaan stream' }]),
        }).then(v => { if (v != null) { Store.patchSettings({ audioLang: v }); rerender(act); } });
        break;
      case 'sub-lang':
        UI.choice({
          title: 'Subtitle otomatis',
          items: langItems([
            { label: 'Mati', value: 'off' },
            { label: 'Trek pertama', value: 'on', note: 'Subtitle pertama yang ada di stream' },
          ]),
        }).then(v => { if (v != null) { Store.patchSettings({ subLang: v }); rerender(act); } });
        break;
      case 'sub-size':
        UI.choice({
          title: 'Ukuran subtitle',
          items: [{ label: 'Kecil', value: 'sm' }, { label: 'Sedang', value: 'md' }, { label: 'Besar', value: 'lg' }],
        }).then(v => {
          if (v == null) return;
          Store.patchSettings({ subSize: v });
          Player.applySubtitleStyle();
          rerender(act);
        });
        break;
      case 'aspect':
        UI.choice({
          title: 'Rasio layar',
          items: [
            { label: 'Fit (letterbox)', value: 'fit', note: 'Seluruh gambar terlihat' },
            { label: 'Penuh (crop)', value: 'fill', note: 'Memenuhi layar, tepi terpotong' },
            { label: '16:9', value: '16:9', note: 'Paksa rasio TV' },
          ],
        }).then(v => {
          if (v == null) return;
          Store.patchSettings({ aspect: v });
          Player.applyAspect(v);
          rerender(act);
        });
        break;
      case 'startup':
        UI.choice({
          title: 'Halaman awal',
          items: [
            { label: 'Home', value: 'home' },
            { label: 'Live TV', value: 'live' },
            { label: 'Channel terakhir', value: 'last', note: 'Langsung putar channel terakhir' },
          ],
        }).then(v => { if (v != null) { Store.patchSettings({ startup: v }); rerender(act); } });
        break;
      case 'language':
        UI.choice({
          title: 'Bahasa',
          items: [
            { label: 'Bahasa Indonesia', value: 'id', note: 'Tampilan bahasa Indonesia' },
            { label: 'English', value: 'en', note: 'English interface' },
          ],
        }).then(v => {
          if (v == null) return;
          Store.patchSettings({ lang: v });
          I18n.setLang(v);
          rerender('language');
        });
        break;
      case 'theme': {
        const value = rowEl.dataset.value;
        Theme.applyTheme(value, { persist: true });
        root.querySelectorAll('[data-act="theme"]').forEach(el => {
          el.classList.toggle('is-active', el.dataset.value === value);
        });
        Focus.focus(rowEl, { force: true, scroll: false });
        break;
      }
      case 'text-size':
        UI.choice({
          title: 'Ukuran teks',
          subtitle: 'Berlaku untuk seluruh tampilan aplikasi',
          items: Theme.TEXT_SIZES.map(t => ({ label: t.label, value: t.id, note: t.note })),
        }).then(v => {
          if (v == null) return;
          Theme.applyTextSize(v, { persist: true });
          rerender('text-size');
        });
        break;
      case 'toggle-numbers':
        Store.patchSettings({ showChannelNumbers: !s.showChannelNumbers });
        rerender(act);
        break;
      case 'toggle-motion':
        Store.patchSettings({ reduceMotion: !s.reduceMotion });
        App.applyMotion();
        rerender(act);
        break;
      case 'open-playlists':
        App.go('playlists');
        break;
      case 'refresh-playlists':
        if (!Playlists.list().length) { UI.toast('Belum ada playlist'); return; }
        PlaylistsViewRefresh(root);
        break;
      case 'toggle-autopl':
        Store.patchSettings({ autoUpdatePlaylists: !s.autoUpdatePlaylists });
        rerender(act);
        break;
      case 'refresh-hours':
        UI.choice({
          title: 'Interval pembaruan playlist',
          items: [6, 12, 24, 48, 168].map(h => ({ label: h >= 168 ? '1 minggu' : `${h} jam`, value: h })),
        }).then(v => { if (v != null) { Store.patchSettings({ playlistRefreshHours: v }); rerender(act); } });
        break;
      case 'epg-sources':
        App.go('epg-sources');
        break;
      case 'epg-refresh':
        if (!EPG.enabledSources().length) { UI.toast('Tambahkan sumber EPG dulu'); return; }
        refreshEpg(root);
        break;
      case 'epg-hours':
        UI.choice({
          title: 'Jendela timeline EPG',
          items: [2, 3, 4, 6].map(h => ({ label: `${h} jam`, value: h })),
        }).then(v => { if (v != null) { Store.patchSettings({ epgGridHours: v }); rerender(act); } });
        break;
      case 'epg-map':
        App.go('epg-map');
        break;
      case 'parental-toggle':
        toggleParental(root);
        break;
      case 'parental-pin':
        App.changePin().then(() => rerender(act));
        break;
      case 'parental-groups':
        editLockedGroups(root);
        break;
      case 'backup':
        exportBackup();
        break;
      case 'restore':
        importBackup(root);
        break;
      case 'clear-cache':
        UI.confirm({ title: 'Bersihkan cache?', message: 'Channel dan EPG akan diunduh ulang saat dibutuhkan. Playlist dan pengaturan tetap aman.' })
          .then(async ok => {
            if (!ok) return;
            for (const p of Playlists.list()) await DB.del(`playlist:${p.id}`);
            for (const e of EPG.sources()) await DB.del(`epg:${e.id}`);
            UI.toast('Cache dibersihkan');
            rerender('clear-cache');
          });
        break;
      case 'reset':
        App.resetApp();
        break;
      case 'about':
        showAbout();
        break;
      default:
        break;
    }
  }

  async function PlaylistsViewRefresh(root) {
    const close = UI.busy('Memperbarui playlist…');
    try {
      await Playlists.refreshAll();
      await App.refreshLibrary();
      close();
      UI.toast('Playlist diperbarui');
      render(root);
    } catch (e) {
      close();
      UI.toast(e.message, { type: 'error' });
    }
  }

  async function refreshEpg(root) {
    const close = UI.busy('Memperbarui EPG…');
    try {
      await EPG.refreshAll();
      await App.refreshLibrary();
      close();
      UI.toast('EPG diperbarui');
      render(root);
    } catch (e) {
      close();
      UI.toast(e.message, { type: 'error' });
    }
  }

  async function toggleParental(root) {
    if (Store.state.parental.enabled) {
      const ok = await App.requirePin('Masukkan PIN untuk mematikan kunci');
      if (!ok) return;
      Store.state.parental.enabled = false;
      Store.save('parental');
      UI.toast('Kunci konten dimatikan');
      render(root);
      Focus.focus(root.querySelector('[data-act="parental-toggle"]'));
      return;
    }
    if (!Store.state.parental.hash) {
      const created = await App.changePin({ force: true });
      if (!created) return;
    }
    Store.state.parental.enabled = true;
    Store.save('parental');
    UI.toast('Kunci konten diaktifkan');
    await App.refreshLibrary();
    render(root);
    Focus.focus(root.querySelector('[data-act="parental-toggle"]'));
  }

  async function editLockedGroups(root) {
    const groups = Library.groups().map(g => g.name);
    if (!groups.length) { UI.toast('Belum ada kategori'); return; }
    const current = Store.state.parental.lockedGroups || [];
    const items = groups.map(g => ({
      label: `${current.includes(g) ? '✓ ' : ''}${g}`,
      value: g,
      note: current.includes(g) ? 'terkunci' : '',
    }));
    const picked = await UI.choice({ title: 'Kategori terkunci', subtitle: 'Pilih untuk menambah/menghapus', items });
    if (picked == null) return;
    const list = new Set(current);
    if (list.has(picked)) list.delete(picked); else list.add(picked);
    Store.state.parental.lockedGroups = [...list];
    Store.save('parental');
    await App.refreshLibrary();
    render(root);
    Focus.focus(root.querySelector('[data-act="parental-groups"]'));
  }

  // ------------------------------------------------------------------ backup
  function exportBackup() {
    UI.choice({
      title: 'Ekspor backup',
      subtitle: 'URL playlist berisi kredensial langganan',
      items: [
        { label: 'Tanpa kredensial', value: false, note: 'Aman dibagikan' },
        { label: 'Dengan kredensial', value: true, note: 'Termasuk URL playlist & EPG' },
      ],
    }).then(async include => {
      if (include === null) return;
      const payload = Store.exportData({ includeCredentials: include });
      const text = JSON.stringify(payload, null, 2);
      try { localStorage.setItem('tviptv.backup.last', text); } catch (e) { /* ignore */ }
      // Kredensial tidak pernah ditulis ke file yang bisa dibaca aplikasi lain.
      const saved = include ? null : await Backup.write(text);
      UI.open({
        title: 'Backup dibuat',
        html: `<p class="modal-text">${saved
          ? `File aman (tanpa kredensial) tersimpan di:<br><b>${V.esc(saved)}</b>`
          : 'Backup disimpan di penyimpanan internal aplikasi. Gunakan “Impor backup” untuk memulihkan.'}</p>
          <p class="modal-text dim">Ukuran: ${U.bytesLabel(text.length)} · ${include
            ? 'termasuk kredensial — hanya di penyimpanan internal, tidak ditulis ke file'
            : 'tanpa kredensial — boleh dibagikan'}</p>`,
        actions: [{ label: 'Tutup', value: null, primary: true }],
      });
    });
  }

  async function importBackup(root) {
    const found = await Backup.list();
    const items = [];
    if (localStorage.getItem('tviptv.backup.last')) {
      items.push({ label: 'Backup internal terakhir', value: 'internal', note: 'Disimpan aplikasi' });
    }
    found.forEach(item => items.push({ label: item.name, value: item.path, note: U.bytesLabel(item.size) }));
    items.push({ label: 'Tempel JSON backup…', value: 'paste', note: 'Dari clipboard/teks' });

    const picked = await UI.choice({ title: 'Impor backup', subtitle: 'Pilih sumber', items });
    if (!picked) return;
    if (picked === 'paste') { pasteBackup(root); return; }

    const ok = await UI.confirm({ title: 'Pulihkan backup?', message: 'Pengaturan saat ini akan diganti. Aplikasi akan memuat ulang.', okText: 'Pulihkan' });
    if (!ok) return;
    try {
      const text = picked === 'internal' ? localStorage.getItem('tviptv.backup.last') : await Backup.read(picked);
      Store.importData(JSON.parse(text));
      Theme.init();
      I18n.setLang(Store.state.settings.lang);
      await App.refreshLibrary(true);
      UI.toast('Backup dipulihkan');
      App.go('home');
    } catch (e) {
      UI.toast(`Gagal memulihkan: ${e.message}`, { type: 'error', ms: 5000 });
    }
  }

  function pasteBackup(root) {
    UI.open({
      title: 'Tempel JSON backup',
      subtitle: 'Salin isi file backup ke kolom ini',
      html: '<textarea class="field-input" rows="9" placeholder="{ &quot;app&quot;: &quot;TV IPTV&quot;, … }"></textarea>',
      actions: [
        { label: 'Batal', value: null },
        { label: 'Pulihkan', value: 'ok', primary: true },
      ],
      width: '720px',
    }).then(res => {
      if (!res || res.action !== 'ok' || !res.value) return;
      try {
        Store.importData(JSON.parse(res.value));
        Theme.init();
        I18n.setLang(Store.state.settings.lang);
        App.refreshLibrary(true).then(() => {
          UI.toast('Backup dipulihkan');
          App.go('home');
        });
      } catch (e) {
        UI.toast(`JSON tidak valid: ${e.message}`, { type: 'error', ms: 5000 });
      }
    });
  }

  // ------------------------------------------------------------------- about
  function showAbout() {
    const bridge = window.AndroidPlayer || null;
    const isAndroid = !!bridge;
    let model = 'Tidak diketahui';
    try {
      if (typeof webapis !== 'undefined' && webapis.productinfo) model = webapis.productinfo.getModel();
    } catch (e) { /* ignore */ }
    if (isAndroid && typeof bridge.deviceModel === 'function') {
      try { model = bridge.deviceModel() || model; } catch (e) { /* ignore */ }
    }
    const counts = Library.counts();
    const note = isAndroid
      ? 'Video diputar native oleh ExoPlayer (Media3). Format yang codec-nya tidak didukung perangkat tidak bisa diputar.'
      : 'Aplikasi ini memakai AVPlay untuk decoding hardware di TV Samsung. Codec/format yang tidak didukung TV tidak bisa diputar — tidak ada emulasi.';

    const actions = [];
    if (isAndroid) actions.push({ label: 'Bagikan', value: 'share' });
    actions.push({ label: 'Buka GitHub', value: 'github' });
    actions.push({ label: 'Tutup', value: null, primary: true });

    UI.open({
      title: 'TV IPTV samsung tizen',
      subtitle: `Versi ${appVersion()} · by ar_sep`,
      html: `<div class="about-grid">
        <div><span>${isAndroid ? 'Perangkat' : 'Model TV'}</span><b>${V.esc(model)}</b></div>
        <div><span>Resolusi</span><b>${screen.width}×${screen.height}</b></div>
        <div><span>Pemutar</span><b>${V.esc(Player.backendName())}</b></div>
        <div><span>Channel</span><b>${counts.total}</b></div>
        <div><span>Playlist</span><b>${Playlists.list().length}</b></div>
        <div><span>EPG</span><b>${EPG.enabledSources().length} sumber</b></div>
      </div>
      <p class="modal-text dim">${V.esc(note)}</p>
      <p class="modal-text dim">Open source (GPL-3.0) · github.com/arifstia/tv-iptv-android</p>`,
      actions,
      width: '620px',
    }).then(action => {
      if (action === 'share' && isAndroid) {
        try {
          bridge.share('TV IPTV samsung tizen — IPTV open source untuk Android & Samsung Tizen. by ar_sep\n' + APP_URL);
        } catch (e) { /* ignore */ }
      } else if (action === 'github') {
        if (isAndroid) {
          try { bridge.openUrl(APP_URL); } catch (e) { /* ignore */ }
        } else {
          try { window.open(APP_URL, '_blank'); } catch (e) { /* ignore */ }
        }
      }
    });
  }

  return { render };
})();
window.SettingsView = SettingsView;
