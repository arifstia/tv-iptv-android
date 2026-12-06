/**
 * epg-sources.js — kelola sumber XMLTV: tambah, aktif/nonaktif, refresh, hapus.
 */
const EpgSourcesView = (() => {
  /** URL XMLTV juga bisa memuat token: jangan pernah tampilkan utuh. */
  function hiddenLine(src) {
    return `<div class="pl-url pl-url-hidden">${V.icon('lock')}<span>URL sumber disembunyikan</span><em>${src.enabled ? 'XMLTV' : 'XMLTV · nonaktif'}</em></div>`;
  }

  function statusBadge(src) {
    if (src.status === 'loading') return '<span class="badge badge-info">Memuat…</span>';
    if (src.status === 'error') return '<span class="badge badge-danger">Gagal</span>';
    if (src.status === 'ok') return '<span class="badge">Siap</span>';
    return '<span class="badge badge-dim">Belum dimuat</span>';
  }

  function render(root) {
    const sources = EPG.sources();
    const active = sources.filter(s => s.enabled).length;
    const mapped = Library.all().filter(ch => EPG.getMapping(ch.key)).length;

    V.mount(root, `
      ${V.stickyHeader(`
        <div><h1>Sumber EPG</h1><p>${sources.length} sumber · ${active} aktif · ${mapped} channel terpetakan</p></div>
        <div class="head-actions">
          <button class="tool-btn tool-primary" data-focusable="true" data-act="es-add">+ Tambah</button>
          <button class="tool-btn" data-focusable="true" data-act="es-refresh-all"><span class="ico">⟳</span>Refresh semua</button>
          <button class="tool-btn" data-focusable="true" data-act="es-map">Pemetaan (${mapped})</button>
        </div>`)}

      ${!sources.length ? V.empty({
        icon: '🗓',
        title: 'Belum ada sumber EPG',
        text: 'Tambahkan URL XMLTV (misalnya dari provider IPTV atau penyedia EPG). Tanpa EPG, channel tetap bisa ditonton.',
        action: 'es-add', actionLabel: 'Tambah sumber EPG',
      }) : `
      <div class="pl-list">
        ${sources.map(src => `
          <div class="pl-card ${src.enabled ? '' : 'is-off'}">
            <div class="pl-head">
              <span class="pl-dot ${src.status === 'ok' ? 'ok' : src.status === 'error' ? 'err' : 'idle'}"></span>
              <div class="pl-title-wrap">
                <div class="pl-title">${V.esc(src.name)}</div>
                ${hiddenLine(src)}
              </div>
              <span class="pl-status">${statusBadge(src)}</span>
            </div>
            <div class="pl-stats">
              <span><b>${src.channelCount || 0}</b> channel XMLTV</span>
              <span><b>${src.programCount || 0}</b> program</span>
              <span class="dim">${src.lastRefresh ? 'Diperbarui ' + U.fmtDate(new Date(src.lastRefresh)) : 'Belum dimuat'}</span>
            </div>
            ${src.error ? `<div class="pl-error">${V.esc(U.redact(src.error))}</div>` : ''}
            <div class="pl-actions">
              <button class="btn btn-sm" data-focusable="true" data-act="es-toggle" data-id="${V.esc(src.id)}">${src.enabled ? 'Nonaktifkan' : 'Aktifkan'}</button>
              <button class="btn btn-sm" data-focusable="true" data-act="es-refresh" data-id="${V.esc(src.id)}">Refresh</button>
              <button class="btn btn-sm" data-focusable="true" data-act="es-rename" data-id="${V.esc(src.id)}">Ubah nama</button>
              <button class="btn btn-sm" data-focusable="true" data-act="es-url" data-id="${V.esc(src.id)}">Ganti URL</button>
              <button class="btn btn-sm btn-danger" data-focusable="true" data-act="es-delete" data-id="${V.esc(src.id)}">Hapus</button>
            </div>
          </div>`).join('')}
      </div>
      <p class="hint">File XMLTV besar (5–50 MB) diunduh sekali lalu disimpan di cache TV. Refresh manual atau otomatis tiap ${Store.state.settings.epgRefreshHours} jam.</p>`}
    `);

    root.onclick = onClick;
  }

  function onClick(ev) {
    const root = document.getElementById('view-epg-sources');
    const act = ev.target.closest('[data-act]');
    if (!act) return;
    const name = act.dataset.act;
    const id = act.dataset.id;

    if (name === 'es-add') { addFlow(root); return; }
    if (name === 'es-refresh-all') { refreshAll(root); return; }
    if (name === 'es-map') { App.go('epg-map'); return; }
    if (!id) return;

    if (name === 'es-toggle') {
      const src = EPG.sources().find(s => s.id === id);
      if (!src) return;
      EPG.updateSource(id, { enabled: !src.enabled });
      render(root);
      Focus.focusFirst(root);
      UI.toast(src.enabled ? 'Sumber EPG dinonaktifkan' : 'Sumber EPG diaktifkan');
      return;
    }
    if (name === 'es-refresh') { refreshOne(root, id); return; }
    if (name === 'es-rename') {
      const src = EPG.sources().find(s => s.id === id);
      UI.prompt({ title: 'Ubah nama sumber', label: 'Nama', value: src ? src.name : '' }).then(value => {
        if (value == null || !value.trim()) return;
        EPG.updateSource(id, { name: value.trim() });
        render(root);
        Focus.focusFirst(root);
      });
      return;
    }
    if (name === 'es-url') {
      UI.prompt({
        title: 'Ganti URL sumber EPG',
        label: 'URL XMLTV baru',
        placeholder: 'http://server/epg.xml.gz',
        hint: 'URL lama disembunyikan demi keamanan · kosongkan untuk batal',
      }).then(value => {
        if (value == null || !value.trim()) return;
        if (!U.isHttp(value.trim())) { UI.toast('URL harus diawali http:// atau https://', { type: 'error' }); return; }
        try { EPG.updateSource(id, { url: value.trim() }); }
        catch (e) { UI.toast(U.redact(e.message), { type: 'error' }); return; }
        refreshOne(root, id);
      });
      return;
    }
    if (name === 'es-delete') {
      const src = EPG.sources().find(s => s.id === id);
      UI.confirm({
        title: 'Hapus sumber EPG?',
        message: `"${src ? src.name : ''}" dan cache programnya akan dihapus. Pemetaan manual ke sumber ini ikut dibersihkan.`,
        okText: 'Hapus', danger: true,
      }).then(ok => {
        if (!ok) return;
        EPG.removeSource(id).then(() => {
          render(root);
          Focus.focusFirst(root);
          UI.toast('Sumber EPG dihapus');
          App.refreshLibrary();
        });
      });
    }
  }

  function addFlow(root) {
    UI.prompt({
      title: 'Tambah sumber EPG',
      subtitle: 'Langkah 1 dari 2',
      label: 'Nama sumber',
      placeholder: 'contoh: EPG Provider',
    }).then(name => {
      if (name == null) return;
      UI.prompt({
        title: 'Tambah sumber EPG',
        subtitle: 'Langkah 2 dari 2',
        label: 'URL XMLTV',
        placeholder: 'http://server/epg.xml.gz',
        hint: 'Tempel URL file XMLTV. Tekan OK untuk membuka keyboard TV.',
      }).then(async url => {
        if (url == null || !url.trim()) return;
        let src;
        try {
          src = EPG.addSource({ name: name || 'EPG', url: url.trim() });
        } catch (e) {
          UI.toast(U.redact(e.message), { type: 'error' });
          return;
        }
        const close = UI.busy('Mengunduh XMLTV…');
        try {
          const stats = await EPG.refreshSource(src.id);
          close();
          libraryRemap();
          render(root);
          Focus.focusFirst(root);
          UI.toast(`${src.name}: ${stats.channels} channel, ${stats.programmes} program`);
        } catch (e) {
          close();
          render(root);
          Focus.focusFirst(root);
          UI.toast(`Gagal: ${e.message}`, { type: 'error', ms: 5000 });
        }
      });
    });
  }

  async function refreshOne(root, id) {
    const close = UI.busy('Memperbarui EPG…');
    try {
      const stats = await EPG.refreshSource(id);
      close();
      libraryRemap();
      render(root);
      Focus.focusFirst(root);
      UI.toast(`EPG diperbarui: ${stats.programmes} program`);
    } catch (e) {
      close();
      render(root);
      UI.toast(`Gagal: ${e.message}`, { type: 'error', ms: 5000 });
    }
  }

  async function refreshAll(root) {
    const close = UI.busy('Memperbarui semua sumber EPG…');
    try {
      await EPG.refreshAll();
      close();
      libraryRemap();
      render(root);
      Focus.focusFirst(root);
      const errors = EPG.sources().filter(s => s.status === 'error').length;
      UI.toast(errors ? `${errors} sumber gagal diperbarui` : 'Semua sumber EPG diperbarui');
    } catch (e) {
      close();
      UI.toast(U.redact(e.message), { type: 'error' });
    }
  }

  function libraryRemap() {
    // Data EPG baru sudah masuk; cukup petakan ulang, tidak perlu unduh playlist.
    try { EPG.remap(Library.all()); } catch (e) { console.warn(e); }
    document.dispatchEvent(new CustomEvent('library:changed'));
  }

  return { render };
})();
window.EpgSourcesView = EpgSourcesView;
