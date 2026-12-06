/**
 * playlists.js (view) — kelola banyak playlist (M3U dan Xtream Codes).
 */
const PlaylistsView = (() => {
  /** URL tidak pernah ditampilkan utuh: token langganan jangan sampai terlihat. */
  function hiddenUrlLine(p) {
    const label = p.type === 'xtream' ? 'Alamat server disembunyikan' : 'URL playlist disembunyikan';
    const extra = [p.type === 'xtream' ? 'Xtream' : 'M3U', p.enabled ? '' : 'nonaktif'].filter(Boolean).join(' · ');
    return `<div class="pl-url pl-url-hidden">${V.icon('lock')}<span>${label}</span><em>${extra}</em></div>`;
  }

  function accountLine(acc) {
    if (!acc) return '';
    const parts = [acc.status || 'Active'];
    if (acc.exp) {
      const days = Math.ceil((acc.exp - Date.now()) / 86400000);
      parts.push(days > 0 ? `berlaku s/d ${U.fmtDate(new Date(acc.exp))} (${days} hari lagi)` : 'sudah berakhir');
    } else {
      parts.push('tanpa batas waktu');
    }
    if (acc.maxCons) parts.push(`koneksi ${acc.activeCons || 0}/${acc.maxCons}`);
    return parts.join(' · ');
  }

  function render(root) {
    const list = Playlists.list();
    const enabled = list.filter(p => p.enabled).length;

    V.mount(root, `
      ${V.stickyHeader(`
        <div><h1>Playlist</h1><p>${list.length} playlist · ${enabled} aktif</p></div>
        <div class="head-actions">
          <button class="tool-btn tool-primary" data-focusable="true" data-act="pl-add">+ Tambah</button>
          <button class="tool-btn" data-focusable="true" data-act="pl-refresh-all"><span class="ico">⟳</span>Refresh semua</button>
        </div>`)}

      ${!list.length ? V.empty({
        icon: '📋',
        title: 'Belum ada playlist',
        text: 'Tempel URL M3U/M3U8 atau masuk dengan akun Xtream Codes dari providermu. Aplikasi ini tidak menyertakan channel bawaan.',
        action: 'pl-add', actionLabel: 'Tambah playlist',
      }) : `
      <div class="pl-list">
        ${list.map(p => `
          <div class="pl-card ${p.enabled ? '' : 'is-off'}">
            <div class="pl-head">
              <span class="pl-dot ${p.status === 'ok' ? 'ok' : p.status === 'error' ? 'err' : 'idle'}"></span>
              <div class="pl-title-wrap">
                <div class="pl-title">${V.esc(p.name)}</div>
                ${hiddenUrlLine(p)}
              </div>
              <span class="pl-status">${statusLabel(p)}</span>
            </div>
            <div class="pl-stats">
              <span><b>${p.channelCount || 0}</b> channel</span>
              <span><b>${p.groupCount || 0}</b> kategori</span>
              <span><b>${p.vodCount || 0}</b> VOD</span>
              ${p.epgUrl ? '<span class="badge badge-info">EPG otomatis</span>' : ''}
              <span class="dim">${p.lastRefresh ? 'Diperbarui ' + U.fmtDate(new Date(p.lastRefresh)) : 'Belum dimuat'}</span>
            </div>
            ${p.type === 'xtream' && p.account ? `<div class="pl-account ${p.account.exp && p.account.exp - Date.now() < 7 * 86400000 ? 'is-warn' : ''}">${V.esc(accountLine(p.account))}</div>` : ''}
            ${p.warning ? `<div class="pl-warning">${V.esc(U.redact(p.warning))}</div>` : ''}
            ${p.error ? `<div class="pl-error">${V.esc(U.redact(p.error))}</div>` : ''}
            <div class="pl-actions">
              <button class="btn btn-sm" data-focusable="true" data-act="pl-toggle" data-id="${V.esc(p.id)}">${p.enabled ? 'Nonaktifkan' : 'Aktifkan'}</button>
              <button class="btn btn-sm" data-focusable="true" data-act="pl-refresh" data-id="${V.esc(p.id)}">Refresh</button>
              ${p.type === 'xtream' ? `<button class="btn btn-sm" data-focusable="true" data-act="pl-format" data-id="${V.esc(p.id)}">Live: ${V.esc((p.xtream && p.xtream.format) || 'm3u8')}</button>` : ''}
              <button class="btn btn-sm" data-focusable="true" data-act="pl-rename" data-id="${V.esc(p.id)}">Ubah nama</button>
              ${p.type !== 'xtream' ? `<button class="btn btn-sm" data-focusable="true" data-act="pl-url" data-id="${V.esc(p.id)}">Ganti URL</button>` : ''}
              <button class="btn btn-sm btn-danger" data-focusable="true" data-act="pl-delete" data-id="${V.esc(p.id)}">Hapus</button>
            </div>
          </div>`).join('')}
      </div>
      <p class="hint">URL disamarkan setelah playlist ditambahkan supaya token langganan tidak terlihat. Data disimpan hanya di TV ini.</p>`}
    `);

    root.onclick = onClick;
  }

  function statusLabel(p) {
    if (p.status === 'loading') return '<span class="badge badge-info">Memuat…</span>';
    if (p.status === 'error') return '<span class="badge badge-danger">Gagal</span>';
    if (p.status === 'ok') return '<span class="badge">Siap</span>';
    return '<span class="badge badge-dim">Belum dimuat</span>';
  }

  function onClick(ev) {
    const root = document.getElementById('view-playlists');
    const act = ev.target.closest('[data-act]');
    if (!act) return;
    const id = act.dataset.id;
    const name = act.dataset.act;

    if (name === 'pl-add') { addFlow(root); return; }
    if (name === 'pl-refresh-all') { refreshAll(root); return; }
    if (!id) return;

    if (name === 'pl-toggle') {
      const item = Playlists.get(id);
      Playlists.setEnabled(id, !item.enabled);
      render(root);
      App.refreshLibrary().then(() => UI.toast(item.enabled ? 'Playlist diaktifkan' : 'Playlist dinonaktifkan'));
      Focus.focusFirst(root);
      return;
    }
    if (name === 'pl-refresh') { refresh(root, id); return; }
    if (name === 'pl-format') {
      const item = Playlists.get(id);
      if (!item || !item.xtream) return;
      UI.choice({
        title: 'Format stream Live',
        subtitle: 'Daftar channel akan dimuat ulang setelah diganti',
        items: [
          { label: 'm3u8 (HLS)', value: 'm3u8', note: 'Paling kompatibel; mendukung kualitas adaptif' },
          { label: 'ts (MPEG-TS)', value: 'ts', note: 'Langsung dari server; cocok bila m3u8 sering gagal' },
        ],
      }).then(value => {
        if (value == null || value === item.xtream.format) return;
        Playlists.update(id, { xtream: { ...item.xtream, format: value } });
        refresh(root, id);
      });
      return;
    }
    if (name === 'pl-url') {
      UI.prompt({
        title: 'Ganti URL playlist',
        label: 'URL M3U / M3U8 baru',
        placeholder: 'http://server:8080/get.php?username=…&type=m3u',
        hint: 'URL lama disembunyikan demi keamanan · kosongkan untuk batal',
      }).then(value => {
        if (value == null || !value.trim()) return;
        if (!U.isHttp(value.trim())) { UI.toast('URL harus diawali http:// atau https://', { type: 'error' }); return; }
        Playlists.update(id, { url: value.trim() });
        refresh(root, id);
      });
      return;
    }
    if (name === 'pl-rename') {
      const item = Playlists.get(id);
      UI.prompt({ title: 'Ubah nama', label: 'Nama playlist', value: item.name }).then(value => {
        if (value == null || !value.trim()) return;
        Playlists.update(id, { name: value.trim() });
        render(root);
        Focus.focusFirst(root);
      });
      return;
    }
    if (name === 'pl-delete') {
      const item = Playlists.get(id);
      UI.confirm({
        title: 'Hapus playlist?',
        message: `"${item.name}" beserta cache channel-nya akan dihapus. Favorit dari playlist ini juga ikut dibersihkan.`,
        okText: 'Hapus', danger: true,
      }).then(ok => {
        if (!ok) return;
        Playlists.remove(id).then(() => {
          App.refreshLibrary();
          render(root);
          Focus.focusFirst(root);
          UI.toast('Playlist dihapus');
        });
      });
    }
  }

  async function addFlow(root) {
    const type = await UI.choice({
      title: 'Tambah playlist',
      subtitle: 'Pilih jenis sumber',
      items: [
        { label: 'URL M3U / M3U8', value: 'm3u', note: 'Tempel alamat playlist' },
        { label: 'Xtream Codes API', value: 'xtream', note: 'Server + username + password — Live, Film, dan Series' },
      ],
    });
    if (type == null) return;
    if (type === 'xtream') await xtreamFlow(root);
    else await m3uFlow(root);
  }

  async function m3uFlow(root) {
    const name = await UI.prompt({
      title: 'Tambah playlist',
      subtitle: 'Langkah 1 dari 3',
      label: 'Nama playlist',
      placeholder: 'contoh: Provider Utama',
      hint: 'Tekan BAWAH untuk masuk ke kolom · Simpan untuk konfirmasi',
    });
    if (name == null) return;
    const url = await UI.prompt({
      title: 'Tambah playlist',
      subtitle: 'Langkah 2 dari 3',
      label: 'URL M3U / M3U8',
      placeholder: 'http://server:8080/get.php?username=…&type=m3u',
      hint: 'Tempel URL lengkap · BAWAH masuk ke kolom · OK di Simpan',
    });
    if (url == null || !url.trim()) return;

    // URL get.php?username=…&password=… berasal dari server Xtream: tawarkan API-nya.
    const detected = Xtream.parseUrl(url);
    if (detected) {
      const useXtream = await UI.confirm({
        title: 'Akun Xtream terdeteksi',
        message: 'URL ini berasal dari server Xtream Codes. Pakai Xtream API supaya Live, Film, dan Series tampil lengkap dengan kategori dari server?',
        okText: 'Pakai Xtream',
        cancelText: 'Tetap M3U',
      });
      if (useXtream) { await finishXtream(root, name, detected); return; }
    }

    // Banyak playlist tidak menyertakan x-tvg-url, jadi tawarkan link EPG di sini.
    const epgInput = await UI.prompt({
      title: 'Link program guide (EPG)',
      subtitle: 'Langkah 3 dari 3 · opsional',
      label: 'URL XMLTV',
      placeholder: 'http://server/epg.xml — boleh dikosongkan',
      hint: 'Kosongkan lalu pilih Simpan kalau tidak ada · bisa ditambah kapan saja',
    });
    const epgUrl = epgInput && epgInput.trim() && U.isHttp(epgInput.trim()) ? epgInput.trim() : '';

    const close = UI.busy('Mengunduh dan memproses playlist…');
    try {
      const res = await Playlists.addAndFetch({ name: name || 'Playlist', url: url.trim() });
      close();
      render(root);
      Focus.focusFirst(root);
      if (res.ok) {
        UI.toast(`${res.item.name}: ${res.item.channelCount} channel dimuat`);
        App.refreshLibrary();
        if (epgUrl) attachEpg(res.item.name, epgUrl);
      } else {
        UI.toast(`Gagal: ${U.redact(res.error)}`, { type: 'error', ms: 5000 });
      }
    } catch (e) {
      close();
      render(root);
      UI.toast(`Gagal: ${U.redact(e.message)}`, { type: 'error', ms: 5000 });
    }
  }

  /** Tambahkan sumber EPG sekali saja, lalu unduh di latar belakang. */
  function attachEpg(name, url) {
    try {
      if (EPG.sources().some(s => s.url === url)) return;
      const src = EPG.addSource({ name: `${name} · EPG`, url });
      if (!src) return;
      UI.toast('Link EPG ditambahkan, mengunduh di latar belakang…');
      EPG.refreshSource(src.id).catch(e => {
        console.warn('[EPG] gagal unduh:', e && e.message);
      });
    } catch (e) {
      UI.toast('EPG: ' + U.redact(e.message), { type: 'error' });
    }
  }

  async function xtreamFlow(root) {
    const ask = (step, label, placeholder, hint) => UI.prompt({
      title: 'Tambah akun Xtream',
      subtitle: `Langkah ${step} dari 4`,
      label, placeholder, hint,
    });
    const name = await ask(1, 'Nama playlist', 'contoh: Provider Utama', 'Tekan BAWAH untuk masuk ke kolom · Simpan untuk konfirmasi');
    if (name == null) return;
    const server = await ask(2, 'Alamat server', 'http://server.com:8080', 'Alamat dasar saja (host dan port), tanpa /get.php');
    if (server == null || !server.trim()) return;
    const username = await ask(3, 'Username', '', 'Sesuai akun dari provider');
    if (username == null || !username.trim()) return;
    const password = await ask(4, 'Password', '', 'Terlihat saat diketik agar mudah diperiksa');
    if (password == null || !password.trim()) return;
    await finishXtream(root, name, { server, username, password });
  }

  async function finishXtream(root, name, { server, username, password }) {
    const close = UI.busy('Menghubungi server Xtream dan memuat daftar…');
    try {
      const res = await Playlists.addXtream({ name: name || 'Xtream', server, username, password });
      close();
      render(root);
      Focus.focusFirst(root);
      if (res.ok) {
        UI.toast(`${res.item.name}: ${res.item.channelCount} item dimuat`);
        App.refreshLibrary();
      } else {
        UI.toast(`Gagal: ${U.redact(res.error)}`, { type: 'error', ms: 6000 });
      }
    } catch (e) {
      close();
      render(root);
      UI.toast(`Gagal: ${U.redact(e.message)}`, { type: 'error', ms: 6000 });
    }
  }

  async function refresh(root, id) {
    const close = UI.busy('Memperbarui playlist…');
    try {
      await Playlists.refresh(id);
      close();
      render(root);
      Focus.focusFirst(root);
      UI.toast('Playlist diperbarui');
      App.refreshLibrary();
    } catch (e) {
      close();
      render(root);
      UI.toast(`Gagal: ${U.redact(e.message)}`, { type: 'error', ms: 5000 });
    }
  }

  async function refreshAll(root) {
    const close = UI.busy('Memperbarui semua playlist…');
    try {
      const res = await Playlists.refreshAll();
      close();
      render(root);
      Focus.focusFirst(root);
      const failed = (res.results || []).filter(r => !r.ok).length;
      UI.toast(failed ? `${failed} playlist gagal diperbarui` : 'Semua playlist diperbarui');
      App.refreshLibrary();
    } catch (e) {
      close();
      UI.toast(e.message, { type: 'error' });
    }
  }

  return { render };
})();
window.PlaylistsView = PlaylistsView;
