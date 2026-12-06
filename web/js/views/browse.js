/**
 * browse.js — Live TV, Movies, Series, Categories, isi kategori, Favorit.
 * Satu mesin grid dengan filter, urutan, dan mode tampilan.
 */
const Browse = (() => {
  const state = {
    live: { group: null, playlistId: null, sort: 'number', mode: 'grid' },
    movie: { group: null, sort: 'name' },
    series: { group: null, sort: 'name' },
  };

  function playlistChoices() {
    return [
      { label: 'Semua playlist', value: '', note: `${Library.count()} channel` },
      ...Playlists.list().map(p => ({ label: p.name, value: p.id, note: `${p.channelCount || 0} channel` })),
    ];
  }

  function toolbar(kind, st, groups, counts) {
    const sortLabel = st.sort === 'name' ? 'A–Z' : st.sort === 'group' ? 'Kategori' : 'Nomor';
    const chips = [
      V.chip('Semua', { active: !st.group, act: 'set-group', value: '' }),
      ...groups.slice(0, 18).map(g => V.chip(g, { active: st.group === g, act: 'set-group', value: g })),
    ].join('');
    return `
      <div class="toolbar">
        <div class="chips" data-chips>${chips}</div>
        <div class="tool-btns">
          <button class="tool-btn" data-focusable="true" data-act="sort">${V.icon('sort')}${sortLabel}</button>
          ${kind === 'live' ? `<button class="tool-btn" data-focusable="true" data-act="mode">${V.icon(st.mode === 'grid' ? 'grid' : 'list')}${st.mode === 'grid' ? 'Grid' : 'Daftar'}</button>` : ''}
          <button class="tool-btn" data-focusable="true" data-act="playlist">${V.icon('playlist')}${st.playlistId ? V.esc((Playlists.get(st.playlistId) || {}).name || 'Playlist') : 'Playlist'}</button>
        </div>
      </div>
      <div class="list-meta">${counts} channel${st.group ? ` di “${V.esc(st.group)}”` : ''}</div>`;
  }

  function baseView(root, kind, { title, sub }) {
    const st = state[kind] || (state[kind] = { group: null, sort: 'name' });
    const all = Library.filter({ kind, includeHidden: false });
    const groupNames = [...new Set(all.map(c => c.group))].sort((a, b) => a.localeCompare(b, 'id'));
    let list = Library.filter({ kind, group: st.group, playlistId: st.playlistId || null, sort: st.sort });

    if (!all.length) {
      const hint = kind === 'movie'
        ? 'Tidak ada channel film/VOD di playlist. Klasifikasi memakai group-title dan durasi dari M3U.'
        : kind === 'series'
          ? 'Tidak ada channel series di playlist. Klasifikasi memakai group-title dari M3U.'
          : 'Belum ada channel live.';
      V.mount(root, `${V.stickyHeader(`
        <div><h1>${V.esc(title)}</h1><p>${V.esc(sub)}</p></div>`)}
        ${V.empty({
          icon: kind === 'movie' ? '🎬' : kind === 'series' ? '📺' : '📡',
          title: `Belum ada ${title.toLowerCase()}`,
          text: hint,
          action: Playlists.list().length ? (kind === 'live' ? 'playlists' : 'open-live') : 'open-playlists',
          actionLabel: Playlists.list().length ? (kind === 'live' ? 'Kelola playlist' : 'Buka Live TV') : 'Tambah playlist',
        })}`);
      bind(root, kind);
      return;
    }

    const html = `
      ${V.stickyHeader(`
        <div><h1>${V.esc(title)}</h1><p>${V.esc(sub)}</p></div>
        <div class="head-actions">
          <button class="tool-btn" data-focusable="true" data-act="search"><span class="ico">⌕</span>Cari</button>
        </div>`)}
      ${toolbar(kind, st, groupNames, list.length)}
      <div class="grid ${st.mode === 'list' ? 'is-list' : ''} ${kind !== 'live' ? 'is-poster' : ''}" id="browse-grid"></div>`;

    V.mount(root, html);
    const host = root.querySelector('#browse-grid');
    V.grid(host, list, ch => V.cardCh(ch, { list: st.mode === 'list' || kind !== 'live', poster: kind !== 'live' }));
    bind(root, kind, list);
  }

  function renderLive(root) { baseView(root, 'live', { title: 'Live TV', sub: 'Siaran langsung dari semua playlist aktif' }); }
  function renderMovies(root) { baseView(root, 'movie', { title: 'Movies', sub: 'Film/VOD dari playlist (berdasarkan metadata M3U)' }); }
  function renderSeries(root) { baseView(root, 'series', { title: 'Series', sub: 'Serial dan drama dari playlist' }); }

  function bind(root, kind, list) {
    root.onclick = ev => {
      const chipEl = ev.target.closest('[data-act="set-group"]');
      if (chipEl) {
        state[kind].group = chipEl.dataset.value || null;
        renderByKind(root, kind);
        focusChip(root, chipEl.dataset.value || '');
        return;
      }
      const act = ev.target.closest('[data-act]');
      if (act) {
        const name = act.dataset.act;
        if (name === 'sort') {
          const st = state[kind];
          st.sort = st.sort === 'number' ? 'name' : st.sort === 'name' ? 'group' : 'number';
          renderByKind(root, kind);
          focusAct(root, 'sort');
          return;
        }
        if (name === 'mode') {
          const st = state[kind];
          st.mode = st.mode === 'grid' ? 'list' : 'grid';
          renderByKind(root, kind);
          focusAct(root, 'mode');
          return;
        }
        if (name === 'playlist') {
          UI.choice({ title: 'Filter playlist', items: playlistChoices() }).then(value => {
            if (value === null) return;
            state[kind].playlistId = value || null;
            renderByKind(root, kind);
            focusAct(root, 'playlist');
          });
          return;
        }
        if (name === 'search') { App.go('search'); return; }
        if (name === 'open-live') { App.go('live'); return; }
        if (name === 'playlists') { App.go('playlists'); return; }
        if (name === 'open-playlists') { App.go('playlists'); return; }
      }
      const ch = ev.target.closest('[data-ch-key]');
      if (ch) {
        const chList = state[kind] && kind === 'live'
          ? Library.filter({ kind: 'live', group: state[kind].group, playlistId: state[kind].playlistId || null, sort: state[kind].sort })
          : (list || Library.all());
        App.playKey(ch.dataset.chKey, chList);
      }
    };
  }

  function renderByKind(root, kind) {
    if (kind === 'live') renderLive(root);
    else if (kind === 'movie') renderMovies(root);
    else renderSeries(root);
  }

  function focusChip(root, value) {
    const el = root.querySelector(`[data-act="set-group"][data-value="${cssEscape(value)}"]`);
    if (el) Focus.focus(el);
  }
  function focusAct(root, act) {
    const el = root.querySelector(`[data-act="${act}"]`);
    if (el) Focus.focus(el);
  }
  function cssEscape(value) {
    return String(value).replace(/["\\]/g, '\\$&');
  }

  // ------------------------------------------------------------- categories
  function renderCategories(root) {
    const groups = Library.groups();
    if (!groups.length) {
      V.mount(root, `${V.stickyHeader('<div><h1>Kategori</h1><p>Semua grup channel dari playlist</p></div>')}
        ${V.empty({ icon: '🗂', title: 'Belum ada kategori', text: 'Tambahkan playlist untuk melihat kategori channel.', action: 'open-playlists', actionLabel: 'Tambah playlist' })}`);
      bindCategories(root);
      return;
    }
    V.mount(root, `
      ${V.stickyHeader(`<div><h1>Kategori</h1><p>${groups.length} grup · ${Library.count()} channel</p></div>`)}
      <div class="grid group-grid" id="group-grid"></div>`);
    V.grid(root.querySelector('#group-grid'), groups, g => V.cardGroup(g), { batch: 60 });
    bindCategories(root);
  }

  function bindCategories(root) {
    root.onclick = ev => {
      const group = ev.target.closest('[data-group]');
      if (group) { App.go('group', { group: group.dataset.group }); return; }
      if (ev.target.closest('[data-act="open-playlists"]')) App.go('playlists');
    };
  }

  function renderGroup(root, { group }) {
    const list = Library.groupChannels(group);
    if (!list.length) {
      V.mount(root, `${V.stickyHeader(`<div><h1>${V.esc(group)}</h1><p>Kategori kosong</p></div>`)}
        ${V.empty({ icon: '🗂', title: 'Tidak ada channel', text: 'Semua channel di kategori ini mungkin disembunyikan.' })}`);
      return;
    }
    V.mount(root, `
      ${V.stickyHeader(`
        <div><h1>${V.esc(group)}</h1><p>${list.length} channel</p></div>
        <div class="head-actions"><button class="tool-btn" data-focusable="true" data-act="back">‹ Kembali</button></div>`)}
      <div class="grid" id="group-channels"></div>`);
    V.grid(root.querySelector('#group-channels'), list, ch => V.cardCh(ch));
    root.onclick = ev => {
      if (ev.target.closest('[data-act="back"]')) { App.back(); return; }
      const ch = ev.target.closest('[data-ch-key]');
      if (ch) App.playKey(ch.dataset.chKey, list);
    };
  }

  // ---------------------------------------------------------------- favorites
  function renderFavorites(root) {
    const list = Library.favorites();
    if (!list.length) {
      V.mount(root, `${V.stickyHeader('<div><h1>Favorit</h1><p>Channel pilihanmu</p></div>')}
        ${V.empty({ icon: '★', title: 'Belum ada favorit', text: 'Saat menonton, tekan tombol ★ di panel player untuk menyimpan channel ke favorit.', action: 'open-live', actionLabel: 'Buka Live TV' })}`);
      bindFavorites(root, []);
      return;
    }
    V.mount(root, `
      ${V.stickyHeader(`<div><h1>Favorit</h1><p>${list.length} channel</p></div>
        <div class="head-actions"><button class="tool-btn" data-focusable="true" data-act="clear-fav">Hapus semua</button></div>`)}
      <div class="grid" id="fav-grid"></div>`);
    const host = root.querySelector('#fav-grid');
    host.innerHTML = list.map(ch => `
      <div class="ch-wrap">
        ${V.cardCh(ch, { list: true })}
        <button class="ch-remove" data-focusable="true" data-remove-key="${V.esc(ch.key)}" aria-label="Hapus favorit">✕</button>
      </div>`).join('');
    bindFavorites(root, list);
  }

  function bindFavorites(root, list) {
    root.onclick = ev => {
      if (ev.target.closest('[data-act="open-live"]')) { App.go('live'); return; }
      if (ev.target.closest('[data-act="clear-fav"]')) {
        UI.confirm({ title: 'Hapus semua favorit?', message: 'Daftar favorit akan dikosongkan.', okText: 'Hapus', danger: true })
          .then(ok => {
            if (!ok) return;
            Store.state.favorites = [];
            Store.save('favorites');
            renderFavorites(root);
            Focus.focusFirst(root);
            UI.toast('Favorit dikosongkan');
          });
        return;
      }
      const rm = ev.target.closest('[data-remove-key]');
      if (rm) {
        const key = rm.dataset.removeKey;
        Store.toggleList('favorites', key);
        UI.toast('Dihapus dari favorit');
        renderFavorites(root);
        Focus.focusFirst(root);
        return;
      }
      const ch = ev.target.closest('[data-ch-key]');
      if (ch) App.playKey(ch.dataset.chKey, list);
    };
  }

  return { renderLive, renderMovies, renderSeries, renderCategories, renderGroup, renderFavorites, state };
})();
window.Browse = Browse;
