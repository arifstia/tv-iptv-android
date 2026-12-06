/**
 * search.js (view) — pencarian global: channel dan program EPG.
 * Input memakai dialog + IME bawaan TV agar ramah remote.
 */
const SearchView = (() => {
  const state = { term: '', channels: [], programs: [] };

  function render(root) {
    state.channels = [];
    state.programs = [];
    V.mount(root, `
      ${V.stickyHeader(`<div><h1>Cari</h1><p>Channel, kategori, dan program EPG</p></div>`)}
      <button class="search-box" data-focusable="true" data-act="search-open">
        <span class="ico">⌕</span>
        <span class="search-text">${state.term ? V.esc(state.term) : 'Ketik nama channel atau program…'}</span>
        <span class="search-key">OK</span>
      </button>
      ${Store.state.searchHistory.length ? `
        <div class="chips search-recent">
          ${Store.state.searchHistory.map(t => `<button class="chip" data-focusable="true" data-term="${V.esc(t)}">${V.esc(t)}</button>`).join('')}
        </div>` : ''}
      <div id="search-results"></div>`);

    root.onclick = onClick;
    if (state.term) runSearch(root, state.term);
  }

  function onClick(ev) {
    const root = document.getElementById('view-search');
    if (ev.target.closest('[data-act="search-open"]')) { openSearch(root); return; }
    const termEl = ev.target.closest('[data-term]');
    if (termEl) { state.term = termEl.dataset.term; runSearch(root, state.term); return; }
    const ch = ev.target.closest('[data-ch-key]');
    if (ch) { App.playKey(ch.dataset.chKey, state.channels); return; }
    const prog = ev.target.closest('[data-prog]');
    if (prog) {
      const [key] = prog.dataset.prog.split('|');
      const chItem = Library.get(key);
      if (chItem) App.playKey(key, state.channels.length ? state.channels : [chItem]);
    }
  }

  function openSearch(root) {
    UI.prompt({
      title: 'Cari',
      label: 'Nama channel atau program',
      value: state.term,
      placeholder: 'contoh: bola, berita, RCTI',
      okText: 'Cari',
      hint: 'Gunakan tombol OK untuk membuka keyboard TV.',
    }).then(value => {
      if (value == null) return;
      const term = String(value).trim();
      if (!term) return;
      state.term = term;
      Store.pushSearch(term);
      render(root);
      runSearch(root, term);
      const first = document.querySelector('#search-results [data-focusable="true"]');
      if (first) Focus.focus(first);
      else Focus.focusFirst(root);
    });
  }

  function runSearch(root, term) {
    const { channels, programs } = Library.search(term, 40);
    state.channels = channels;
    const channelByKey = new Map(Library.all().map(c => [c.key, c]));

    const progRows = programs.slice(0, 30).map(p => {
      const owner = Library.channelForXmltv(p.c, p.sourceId);
      return `<button class="prog-row" data-focusable="true" data-prog="${V.esc(owner ? owner.key : '')}|${p.s}">
        <span class="prog-time">${U.fmtTime(new Date(p.s))}</span>
        <span class="prog-main"><span class="prog-title">${V.esc(p.t)}</span>
          <span class="prog-sub">${owner ? V.esc(owner.title) : V.esc(p.c)}</span></span>
        <span class="prog-day">${U.fmtDate(new Date(p.s))}</span>
      </button>`;
    }).join('');

    const result = root.querySelector('#search-results');
    if (!result) return;

    if (!channels.length && !programs.length) {
      result.innerHTML = V.empty({
        icon: '⌕', title: `Tidak ada hasil untuk “${term}”`,
        text: 'Coba kata yang lebih pendek, atau pastikan playlist dan EPG sudah dimuat.',
      });
      return;
    }

    result.innerHTML = `
      ${channels.length ? `
        <section class="row-block"><div class="section-head"><div><h2>Channel</h2><p>${channels.length} hasil</p></div></div>
        <div class="grid" id="search-grid"></div></section>` : ''}
      ${programs.length ? `
        <section class="row-block"><div class="section-head"><div><h2>Program</h2><p>${programs.length} hasil</p></div></div>
        <div class="prog-list">${progRows || '<p class="hint">Tidak ada program yang cocok.</p>'}</div></section>` : ''}`;

    if (channels.length) {
      V.grid(result.querySelector('#search-grid'), channels, ch => V.cardCh(ch, { showGroup: true }));
    }
  }

  return { render };
})();
window.SearchView = SearchView;
