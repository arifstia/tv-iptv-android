/**
 * epg-map.js — pemetaan channel IPTV ke channel XMLTV (otomatis & manual).
 */
const EpgMapView = (() => {
  const state = { term: '', showAll: true };

  function sourceName(id) {
    const src = EPG.sources().find(s => s.id === id);
    return src ? src.name : 'EPG';
  }

  function render(root, params = {}) {
    const sources = EPG.enabledSources();
    if (!sources.length) {
      V.mount(root, `
        ${V.stickyHeader('<div><h1>Pemetaan EPG</h1><p>Hubungkan channel dengan jadwal XMLTV</p></div>')}
        ${V.empty({
          icon: '🔗',
          title: 'Belum ada sumber EPG aktif',
          text: 'Tambahkan sumber XMLTV dulu. Setelah itu channel bisa dipetakan otomatis berdasarkan tvg-id/nama, atau manual.',
          action: 'em-add', actionLabel: 'Tambah sumber EPG',
        })}`);
      root.onclick = ev => {
        if (ev.target.closest('[data-act="em-add"]')) App.go('epg-sources');
      };
      return;
    }

    let list = Library.filter({ term: state.term, includeHidden: true, sort: 'number' });
    const mapped = list.filter(ch => EPG.getMapping(ch.key));
    const manual = mapped.filter(ch => {
      const m = EPG.getMapping(ch.key);
      return m && m.how === 'manual';
    });
    const unmapped = list.filter(ch => !EPG.getMapping(ch.key));
    if (!state.showAll) list = unmapped;
    const shown = list.slice(0, 250);

    V.mount(root, `
      ${V.stickyHeader(`
        <div><h1>Pemetaan EPG</h1><p>${mapped.length} terpetakan · ${manual.length} manual · ${unmapped.length} belum</p></div>
        <div class="head-actions">
          <button class="tool-btn" data-focusable="true" data-act="em-search"><span class="ico">⌕</span>${state.term ? V.esc(state.term) : 'Cari channel'}</button>
          <button class="tool-btn" data-focusable="true" data-act="em-auto">Petakan otomatis</button>
          <button class="tool-btn ${state.showAll ? '' : 'tool-primary'}" data-focusable="true" data-act="em-filter">${state.showAll ? 'Semua channel' : 'Hanya belum'}</button>
        </div>`)}

      ${shown.length ? `<div class="map-list">${shown.map(ch => {
        const m = EPG.getMapping(ch.key);
        return `<button class="map-row" data-focusable="true" data-ch-key="${V.esc(ch.key)}">
          <span class="m-logo">${V.logo(ch, { small: true })}</span>
          <span class="m-main">
            <span class="m-title">${ch.chno ? `<span class="ch-no">${ch.chno}</span>` : ''}${V.esc(ch.title)}</span>
            <span class="m-sub">${V.esc(ch.group)}${ch.tvgId ? ` · tvg-id: ${V.esc(ch.tvgId)}` : ''}</span>
          </span>
          <span class="map-status">
            ${m ? `<span class="badge ${m.how === 'manual' ? 'badge-info' : ''}">${V.esc(m.how)}</span>
              <span class="map-detail">${V.esc(sourceName(m.sourceId))} · ${V.esc(m.id)}</span>`
              : '<span class="badge badge-warn">belum terpetakan</span>'}
          </span>
        </button>`;
      }).join('')}</div>` : V.empty({
        icon: '🔗',
        title: state.term ? `Tidak ada hasil untuk “${state.term}”` : 'Semua channel sudah terpetakan',
        text: state.term ? 'Coba kata lain.' : 'Channel baru akan dipetakan otomatis saat EPG dimuat.',
      })}

      <p class="hint">Pemetaan manual menang atas otomatis. Pilih channel untuk mencari pasangannya di daftar XMLTV.
      ${list.length > shown.length ? ` Menampilkan ${shown.length} dari ${list.length} channel.` : ''}</p>`);

    root.onclick = onClick;
    if (params.focusKey) {
      const row = root.querySelector(`[data-ch-key="${cssEscape(params.focusKey)}"]`);
      if (row) Focus.focus(row);
    }
  }

  function onClick(ev) {
    const root = document.getElementById('view-epg-map');
    const act = ev.target.closest('[data-act]');
    if (act) {
      const name = act.dataset.act;
      if (name === 'em-search') { searchFlow(root); return; }
      if (name === 'em-filter') {
        state.showAll = !state.showAll;
        render(root);
        Focus.focus(root.querySelector('[data-act="em-filter"]'));
        return;
      }
      if (name === 'em-auto') {
        EPG.remap(Library.all());
        render(root);
        Focus.focus(root.querySelector('[data-act="em-auto"]'));
        UI.toast('Pemetaan otomatis dihitung ulang');
        return;
      }
    }
    const row = ev.target.closest('[data-ch-key]');
    if (row) openMapping(root, row.dataset.chKey);
  }

  function searchFlow(root) {
    UI.prompt({
      title: 'Cari channel',
      label: 'Nama atau kategori',
      value: state.term,
      okText: 'Cari',
      hint: 'Kosongkan untuk semua channel.',
    }).then(value => {
      if (value == null) return;
      state.term = String(value).trim();
      render(root);
      Focus.focus(root.querySelector('[data-act="em-search"]'));
    });
  }

  function openMapping(root, key) {
    const ch = Library.get(key);
    if (!ch) return;
    const m = EPG.getMapping(key);
    const actions = [
      { label: 'Pilih channel XMLTV…', value: 'pick' },
    ];
    if (m) actions.push({ label: 'Lepas pemetaan', value: 'clear' });
    actions.push({ label: 'Tonton channel', value: 'watch' });

    UI.choice({
      title: ch.title,
      subtitle: `${ch.group}${m ? ` · sekarang: ${sourceName(m.sourceId)} / ${m.id}` : ' · belum terpetakan'}`,
      items: actions,
    }).then(value => {
      if (!value) return;
      if (value === 'clear') {
        EPG.setManual(key, null, null);
        render(root, { focusKey: key });
        UI.toast('Pemetaan dilepas');
        return;
      }
      if (value === 'watch') {
        App.playKey(key, Library.filter({ includeHidden: true, sort: 'number' }));
        return;
      }
      pickXmltv(root, ch, key);
    });
  }

  function pickXmltv(root, ch, key) {
    const choices = EPG.channelChoices();
    if (!choices.length) {
      UI.toast('Daftar channel XMLTV masih kosong — refresh EPG dulu', { type: 'error' });
      return;
    }
    const wanted = U.baseName(ch.tvgName || ch.title);
    const sorted = [...choices].sort((a, b) => {
      const sa = U.baseName((a.names && a.names[0]) || a.id) === wanted ? 0 : 1;
      const sb = U.baseName((b.names && b.names[0]) || b.id) === wanted ? 0 : 1;
      return sa - sb || String((a.names && a.names[0]) || a.id).localeCompare(String((b.names && b.names[0]) || b.id), 'id');
    });
    const items = sorted.slice(0, 400).map(item => ({
      label: `${(item.names && item.names[0]) || item.id}`,
      value: `${item.sourceId}|${item.id}`,
      note: `${item.sourceName} · ${item.id}`,
    }));
    UI.choice({
      title: 'Pilih channel XMLTV',
      subtitle: `Untuk “${ch.title}”`,
      items,
      width: '720px',
    }).then(value => {
      if (!value) return;
      const [sourceId, id] = value.split('|');
      EPG.setManual(key, sourceId, id);
      render(root, { focusKey: key });
      UI.toast('Pemetaan disimpan');
    });
  }

  function cssEscape(value) {
    return String(value).replace(/["\\]/g, '\\$&');
  }

  return { render };
})();
window.EpgMapView = EpgMapView;
