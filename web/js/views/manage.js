/**
 * manage.js — kelola channel: cari, sembunyikan/tampilkan, favorit, cek EPG.
 * Dipakai dari Live TV dan Pengaturan.
 */
const ManageView = (() => {
  const state = { term: '', onlyHidden: false };

  function render(root) {
    const counts = Library.counts();
    let list = Library.filter({
      term: state.term, includeHidden: true, sort: 'number',
    });
    if (state.onlyHidden) list = list.filter(ch => Store.isHidden(ch.key));

    V.mount(root, `
      ${V.stickyHeader(`
        <div><h1>Kelola Channel</h1><p>${counts.total} channel · ${counts.hidden} disembunyikan</p></div>
        <div class="head-actions">
          <button class="tool-btn" data-focusable="true" data-act="m-search"><span class="ico">⌕</span>${state.term ? V.esc(state.term) : 'Cari'}</button>
          <button class="tool-btn ${state.onlyHidden ? 'tool-primary' : ''}" data-focusable="true" data-act="m-hidden">Tersembunyi (${counts.hidden})</button>
        </div>`)}
      ${list.length ? `<div class="manage-list" id="manage-list"></div>`
        : V.empty({
            icon: '🗂',
            title: state.term ? `Tidak ada hasil untuk “${state.term}”` : 'Tidak ada channel',
            text: state.onlyHidden ? 'Belum ada channel yang disembunyikan.' : 'Tambahkan playlist dulu untuk mengelola channel.',
            action: 'm-reset', actionLabel: 'Reset filter',
          })}
      <p class="hint">Pilih channel untuk menonton, menjadikan favorit, menyembunyikan, atau mengatur pemetaan EPG.</p>`);

    if (list.length) {
      const host = root.querySelector('#manage-list');
      host.innerHTML = list.map(ch => {
        const hidden = Store.isHidden(ch.key);
        const fav = Store.isFavorite(ch.key);
        const mapped = EPG.getMapping(ch.key);
        return `<button class="manage-row ${hidden ? 'is-hidden' : ''}" data-focusable="true" data-ch-key="${V.esc(ch.key)}">
          <span class="m-logo">${V.logo(ch, { small: true })}</span>
          <span class="m-main">
            <span class="m-title">${ch.chno ? `<span class="ch-no">${ch.chno}</span>` : ''}${V.esc(ch.title)}</span>
            <span class="m-sub">${V.esc(ch.group)} · ${V.esc(ch.playlistName || '')}</span>
          </span>
          <span class="m-badges">
            ${fav ? '<span class="badge badge-info">★ Favorit</span>' : ''}
            ${hidden ? '<span class="badge badge-warn">Disembunyikan</span>' : ''}
            ${ch.dup ? '<span class="badge badge-dim">Duplikat</span>' : ''}
            ${mapped ? '<span class="badge">EPG</span>' : '<span class="badge badge-dim">Tanpa EPG</span>'}
          </span>
        </button>`;
      }).join('');
    }

    root.onclick = onClick;
  }

  function onClick(ev) {
    const root = document.getElementById('view-manage');
    if (ev.target.closest('[data-act="m-search"]')) { searchFlow(root); return; }
    if (ev.target.closest('[data-act="m-hidden"]')) {
      state.onlyHidden = !state.onlyHidden;
      render(root);
      Focus.focus(root.querySelector('[data-act="m-hidden"]'));
      return;
    }
    if (ev.target.closest('[data-act="m-reset"]')) {
      state.term = '';
      state.onlyHidden = false;
      render(root);
      Focus.focusFirst(root);
      return;
    }
    const row = ev.target.closest('[data-ch-key]');
    if (row) openOptions(root, row.dataset.chKey);
  }

  function searchFlow(root) {
    UI.prompt({
      title: 'Cari channel',
      label: 'Nama, kategori, atau nomor',
      value: state.term,
      okText: 'Cari',
      hint: 'Kosongkan untuk menampilkan semua channel.',
    }).then(value => {
      if (value == null) return;
      state.term = String(value).trim();
      render(root);
      Focus.focus(root.querySelector('[data-act="m-search"]'));
    });
  }

  function openOptions(root, key) {
    const ch = Library.get(key);
    if (!ch) return;
    const hidden = Store.isHidden(key);
    const fav = Store.isFavorite(key);
    const mapped = EPG.getMapping(key);
    UI.choice({
      title: ch.title,
      subtitle: `${ch.group} · ${ch.playlistName || 'playlist'}`,
      items: [
        { label: 'Tonton sekarang', value: 'watch', note: '' },
        { label: fav ? 'Hapus dari favorit' : 'Tambah ke favorit', value: 'fav', note: fav ? '★' : '☆' },
        { label: hidden ? 'Tampilkan channel' : 'Sembunyikan channel', value: 'hide', note: hidden ? 'sedang disembunyikan' : '' },
        { label: 'Atur pemetaan EPG', value: 'epg', note: mapped ? `EPG: ${mapped.id}` : 'belum terpetakan' },
      ],
    }).then(value => {
      if (!value) return;
      if (value === 'watch') {
        App.playKey(key, Library.filter({ includeHidden: true, sort: 'number' }));
        return;
      }
      if (value === 'fav') {
        const added = Store.toggleList('favorites', key);
        UI.toast(added ? 'Ditambahkan ke favorit' : 'Dihapus dari favorit');
        render(root);
        Focus.focus(root.querySelector(`[data-ch-key="${cssEscape(key)}"]`));
        return;
      }
      if (value === 'hide') {
        const added = Store.toggleList('hidden', key);
        UI.toast(added ? 'Channel disembunyikan' : 'Channel ditampilkan kembali');
        render(root);
        const target = root.querySelector(`[data-ch-key="${cssEscape(key)}"]`);
        if (target) Focus.focus(target); else Focus.focusFirst(root);
        return;
      }
      if (value === 'epg') {
        App.go('epg-map', { focusKey: key });
      }
    });
  }

  function cssEscape(value) {
    return String(value).replace(/["\\]/g, '\\$&');
  }

  return { render };
})();
window.ManageView = ManageView;
