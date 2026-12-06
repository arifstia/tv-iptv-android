/**
 * common.js — komponen tampilan bersama untuk semua view.
 */
const V = (() => {
  const grids = new WeakMap();

  function esc(value) { return U.escapeHtml(value); }

  function view(name) { return document.getElementById(`view-${name}`); }

  function mount(root, html) {
    root.innerHTML = html;
    root.scrollTop = 0;
    return root;
  }

  // ---------------------------------------------------------------- ikon SVG
  // Satu set ikon garis supaya tampilan konsisten (bukan campuran emoji).
  const ICONS = {
    home: '<path d="M3.5 10.4 12 3.6l8.5 6.8V20a1.2 1.2 0 0 1-1.2 1.2h-4.6v-6.4H9.3v6.4H4.7A1.2 1.2 0 0 1 3.5 20z"/>',
    live: '<rect x="2.6" y="5.2" width="18.8" height="13.2" rx="2.6"/><path d="m10.2 9.4 4.8 2.6-4.8 2.6z" fill="currentColor" stroke="none"/><path d="M8.4 21.3h7.2"/>',
    movie: '<rect x="3" y="4.2" width="18" height="15.6" rx="2.6"/><path d="M7.4 4.2v15.6M16.6 4.2v15.6M3 9.4h4.4M3 14.6h4.4M16.6 9.4H21M16.6 14.6H21"/>',
    series: '<path d="m12 3.4 8.6 4.6-8.6 4.6-8.6-4.6z"/><path d="m3.4 12.2 8.6 4.6 8.6-4.6"/><path d="m3.4 16.4 8.6 4.6 8.6-4.6"/>',
    grid: '<rect x="3" y="3" width="7.6" height="7.6" rx="2"/><rect x="13.4" y="3" width="7.6" height="7.6" rx="2"/><rect x="3" y="13.4" width="7.6" height="7.6" rx="2"/><rect x="13.4" y="13.4" width="7.6" height="7.6" rx="2"/>',
    star: '<path d="m12 3.6 2.62 5.31 5.86.85-4.24 4.13 1 5.84L12 16.98l-5.24 2.75 1-5.84L3.52 9.76l5.86-.85z"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2.6"/><path d="M8 3.2v3.6M16 3.2v3.6M3 10h18"/><path d="M7.6 14.2h2M11 14.2h2M14.4 14.2h2M7.6 17.4h2M11 17.4h2"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20.2 20.2-3.9-3.9"/>',
    sliders: '<path d="M4 7h9M18.5 7H20M4 17h1.5M11 17h9"/><circle cx="15.6" cy="7" r="2.4"/><circle cx="8.2" cy="17" r="2.4"/>',
    list: '<path d="M8.5 6h12M8.5 12h12M8.5 18h12"/><circle cx="4" cy="6" r="1.3" fill="currentColor" stroke="none"/><circle cx="4" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="4" cy="18" r="1.3" fill="currentColor" stroke="none"/>',
    playlist: '<rect x="3" y="4" width="18" height="16" rx="2.6"/><path d="M8 9h8M8 13h8M8 17h5"/>',
    link: '<path d="M10.2 13.4a4.6 4.6 0 0 0 6.6 0l2-2a4.7 4.7 0 0 0-6.6-6.6l-1 1"/><path d="M13.8 10.6a4.6 4.6 0 0 0-6.6 0l-2 2a4.7 4.7 0 0 0 6.6 6.6l1-1"/>',
    tv: '<rect x="2.6" y="6.4" width="18.8" height="12.4" rx="2.4"/><path d="m9 3 3 3.4L15 3"/>',
    play: '<path d="M8.2 5.6v12.8L19 12z" fill="currentColor" stroke="none"/>',
    prev: '<path d="M18.4 5.4v13.2L8.6 12z" fill="currentColor" stroke="none"/><rect x="5" y="5.4" width="2.2" height="13.2" rx="1.1" fill="currentColor" stroke="none"/>',
    next: '<path d="M5.6 5.4v13.2L15.4 12z" fill="currentColor" stroke="none"/><rect x="16.8" y="5.4" width="2.2" height="13.2" rx="1.1" fill="currentColor" stroke="none"/>',
    volume: '<path d="M4 9.4h3.4L12 5.2v13.6L7.4 14.6H4z"/><path d="M15.4 9.2a4 4 0 0 1 0 5.6"/><path d="M18 6.6a7.4 7.4 0 0 1 0 10.8"/>',
    mute: '<path d="M4 9.4h3.4L12 5.2v13.6L7.4 14.6H4z"/><path d="m16 9.4 4.4 4.4M20.4 9.4 16 13.8"/>',
    headphones: '<path d="M4 14.4v-2.2a8 8 0 0 1 16 0v2.2"/><rect x="2.4" y="13.4" width="4.6" height="7.2" rx="2.1"/><rect x="17" y="13.4" width="4.6" height="7.2" rx="2.1"/>',
    expand: '<path d="M4 9.2V4h5.2M20 9.2V4h-5.2M4 14.8V20h5.2M20 14.8V20h-5.2"/>',
    close: '<path d="m6.2 6.2 11.6 11.6M17.8 6.2 6.2 17.8"/>',
    warning: '<path d="M12 4.2 2.9 20h18.2z"/><path d="M12 9.6v4.8M12 17.4v.2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="m4.8 12.6 4.6 4.6 9.8-10.4"/>',
    refresh: '<path d="M20 11.5a8 8 0 1 0-2.4 6.3"/><path d="M20 4.6v6.4h-6.4"/>',
    arrow: '<path d="m9 5.4 6.6 6.6L9 18.6"/>',
    sort: '<path d="M7 4.5v15M7 19.5 3.8 16.3M7 19.5l3.2-3.2M17 19.5v-15M17 4.5l-3.2 3.2M17 4.5l3.2 3.2"/>',
    clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.4V12l3.2 2"/>',
    film: '<rect x="3" y="4.2" width="18" height="15.6" rx="2.6"/><path d="M7.4 4.2v15.6M16.6 4.2v15.6M3 9.4h4.4M3 14.6h4.4M16.6 9.4H21M16.6 14.6H21"/>',
    trophy: '<path d="M8 4.2h8v4.6a4 4 0 0 1-8 0z"/><path d="M8 5.6H5.2v1.8a3.4 3.4 0 0 0 3.4 3.4M16 5.6h2.8v1.8a3.4 3.4 0 0 1-3.4 3.4"/><path d="M12 12.8v4M8.6 20h6.8M9.6 16.8h4.8"/>',
    kid: '<circle cx="12" cy="8" r="4"/><path d="M5 20.4a7 7 0 0 1 14 0"/><path d="M10.2 7.4v.2M13.8 7.4v.2"/>',
    news: '<rect x="3" y="5" width="18" height="14" rx="2.4"/><path d="M7 9h6M7 12.6h6M7 16.2h4"/><rect x="15" y="9" width="3" height="3.4" rx=".8"/>',
    music: '<circle cx="7" cy="17" r="2.8"/><circle cx="18" cy="15" r="2.8"/><path d="M9.8 17V7.2l11.2-2.4V15"/>',
    globe: '<circle cx="12" cy="12" r="8.6"/><path d="M3.4 12h17.2M12 3.4c2.4 2.3 3.6 5.2 3.6 8.6S14.4 18.3 12 20.6c-2.4-2.3-3.6-5.2-3.6-8.6S9.6 5.7 12 3.4z"/>',
    lock: '<rect x="4.4" y="10.4" width="15.2" height="10.4" rx="2.6"/><path d="M8.2 10.4V7.6a3.8 3.8 0 0 1 7.6 0v2.8"/>',
  };

  // Ikon kategori dipilih dari namanya, jadi grup hasil playlist ikut "berkarakter".
  const GROUP_ICONS = [
    [/(anak|kid|cartoon|kartun|family|keluarga)/i, 'kid'],
    [/(olahraga|sport|bola|football|basket|motogp|f1)/i, 'trophy'],
    [/(film|movie|cinema|bioskop|layar)/i, 'film'],
    [/(seri|series|drama|sinetron)/i, 'series'],
    [/(berita|news|info|politik)/i, 'news'],
    [/(musik|music|song|lagu|radio)/i, 'music'],
    [/(agama|religi|islam|kristen|hindu|buddha|tvri)/i, 'star'],
  ];
  function groupIcon(name) {
    const text = String(name || '');
    for (const [re, key] of GROUP_ICONS) if (re.test(text)) return key;
    return 'grid';
  }
  const EMPTY_ICONS = {
    '📺': 'tv', '🗓': 'calendar', '📋': 'list', '🔗': 'link', '⌕': 'search',
    '★': 'star', '🎬': 'movie', '🗂': 'grid', '📡': 'live',
  };

  /** Ikon garis 24×24. `name` bisa nama ikon atau emoji lama (dipetakan). */
  function icon(name, cls = '') {
    const key = EMPTY_ICONS[name] || name;
    const inner = ICONS[key] || ICONS.tv;
    return `<svg class="ico-svg ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  }

  function initials(name) {
    return `<span class="logo-fallback" style="background:${U.colorFor(name)}">${esc(U.initials(name))}</span>`;
  }

  function logo(item, { round = false, small = false } = {}) {
    const name = item.title || item.name || '';
    const url = item.logo || item.tvgLogo || '';
    const cls = `logo ${round ? 'round' : ''} ${small ? 'small' : ''}`;
    if (!url) return `<span class="${cls}">${initials(name)}</span>`;
    return `<span class="${cls}"><img src="${esc(url)}" alt="" loading="lazy" decoding="async"
      fetchpriority="low" data-fallback-name="${esc(name)}" onerror="this.remove()"><span class="logo-fallback hide">${esc(U.initials(name))}</span></span>`;
  }

  function epgTag(status) {
    const map = {
      ok: ['', ''],
      none: ['badge-dim', 'EPG belum diatur'],
      unmapped: ['badge-warn', 'EPG tidak tersedia'],
      empty: ['badge-dim', 'Tanpa info program'],
      updating: ['badge-info', 'Memperbarui EPG'],
    };
    const item = map[status] || map.empty;
    return item[1] ? `<span class="badge ${item[0]}">${esc(item[1])}</span>` : '';
  }

  function nowLine(ch) {
    const { now, next } = EPG.nowNext(ch.key);
    if (now) {
      const pct = U.clamp(((Date.now() - now.s) / Math.max(1, now.e - now.s)) * 100, 0, 100);
      return `<span class="ch-now"><span class="now-dot"></span>${esc(now.t)}
        <span class="now-bar"><i style="width:${pct}%"></i></span></span>`;
    }
    const status = EPG.statusFor(ch.key);
    if (status === 'none') return '';   // belum ada EPG: jangan ulangi teks di semua kartu
    if (status === 'updating') return '<span class="ch-now dim">EPG memperbarui…</span>';
    return `<span class="ch-now dim">${next ? 'Berikutnya: ' + esc(next.t) : 'Tanpa info program'}</span>`;
  }

  function resumeBar(ch) {
    const p = Store.getProgress(ch.key);
    if (!p || !p.dur || p.dur < 90 || p.pos < 15) return '';
    const pct = U.clamp((p.pos / p.dur) * 100, 0, 100);
    if (pct >= 96) return '';
    return `<span class="resume-bar" title="Sudah ditonton ${Math.round(pct)}%"><i style="width:${pct}%"></i></span>`;
  }

  function cardCh(ch, { list = false, poster = false, showGroup = false } = {}) {
    const fav = Store.isFavorite(ch.key);
    const locked = Library.isLocked(ch);
    return `
      <button class="ch-card ${list ? 'is-list' : ''} ${poster ? 'is-poster' : ''}"
        data-focusable="true" data-ch-key="${esc(ch.key)}" data-focus-id="ch-${esc(ch.key)}">
        <span class="ch-logo">${logo(ch)}${poster ? '<span class="poster-shine"></span>' : ''}</span>
        <span class="ch-body">
          <span class="ch-top">
            ${ch.chno ? `<span class="ch-no">${ch.chno}</span>` : ''}
            <span class="ch-name">${esc(ch.title)}</span>
            ${locked ? `<span class="ch-lock">${icon('lock')}</span>` : ''}
            ${fav ? `<span class="ch-fav">${icon('star')}</span>` : ''}
          </span>
          <span class="ch-sub">${esc(ch.group)}${ch.dup ? ' · <span class="dup">duplikat</span>' : ''}</span>
          <span class="ch-epg">${poster ? '' : nowLine(ch)}</span>
          ${resumeBar(ch)}
        </span>
        <span class="ch-play">${icon('play')}</span>
      </button>`;
  }

  /** Kartu "sedang tayang": channel + program yang berjalan sekarang. */
  function liveCard(ch, prog) {
    const pct = U.clamp(((Date.now() - prog.s) / Math.max(1, prog.e - prog.s)) * 100, 0, 100);
    return `
      <button class="live-card" data-focusable="true" data-ch-key="${esc(ch.key)}" data-focus-id="live-${esc(ch.key)}">
        <span class="live-card-top">
          <span class="live-pill"><i></i>LIVE</span>
          <span class="live-ch">${esc(ch.title)}</span>
          ${ch.chno ? `<span class="live-no">${esc(String(ch.chno))}</span>` : ''}
        </span>
        <span class="live-prog">${esc(prog.t)}</span>
        <span class="live-meta">
          <span>${U.fmtTime(new Date(prog.s))} – ${U.fmtTime(new Date(prog.e))}</span>
          <span class="live-bar"><i style="width:${pct}%"></i></span>
        </span>
        <span class="live-logo">${logo(ch)}</span>
      </button>`;
  }

  function cardGroup(group) {
    return `
      <button class="group-card" data-focusable="true" data-group="${esc(group.name)}" data-focus-id="grp-${esc(group.name)}">
        <span class="group-logo" style="--tile:${U.colorFor(group.name)}">${icon(groupIcon(group.name))}</span>
        <span class="group-body">
          <span class="group-name">${esc(group.name)}</span>
          <span class="group-meta">${group.count} channel${group.vod ? ` · ${group.vod} VOD` : ''}</span>
        </span>
        <span class="group-arrow">›</span>
      </button>`;
  }

  function empty({ icon: ico = 'tv', title, text = '', action = null, actionLabel = '' }) {
    return `<div class="empty">
      <div class="empty-ico">${icon(ico)}</div>
      <h3>${esc(title)}</h3>
      ${text ? `<p>${esc(text)}</p>` : ''}
      ${action ? `<button class="btn btn-primary" data-focusable="true" data-act="${esc(action)}">${esc(actionLabel)}</button>` : ''}
    </div>`;
  }

  function chip(label, { active = false, act = '', value = '', icon = '' } = {}) {
    return `<button class="chip ${active ? 'is-active' : ''}" data-focusable="true"
      ${act ? `data-act="${esc(act)}"` : ''} ${value ? `data-value="${esc(value)}"` : ''}>${icon ? `<span>${icon}</span>` : ''}${esc(label)}</button>`;
  }

  function sectionHead(title, sub = '', action = '') {
    return `<div class="section-head">
      <div><h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div>
      ${action}
    </div>`;
  }

  function row(title, body, { sub = '', action = '' } = {}) {
    return `<section class="row-block">
      ${sectionHead(title, sub, action)}
      <div class="row-scroll">${body}</div>
    </section>`;
  }

  function grid(host, items, renderFn, { batch = 60 } = {}) {
    const state = { items, renderFn, shown: 0, batch };
    grids.set(host, state);
    host.setAttribute('data-grid-host', '1');
    host.innerHTML = '';
    appendBatch(host);
    return state;
  }

  function appendBatch(host) {
    const st = grids.get(host);
    if (!st) return;
    const end = Math.min(st.items.length, st.shown + st.batch);
    const frag = document.createElement('div');
    frag.className = 'grid-fragment';
    frag.innerHTML = st.items.slice(st.shown, end).map(st.renderFn).join('');
    while (frag.firstChild) host.appendChild(frag.firstChild);
    st.shown = end;
  }

  document.addEventListener('focus:change', ev => {
    const host = ev.detail && ev.detail.el && ev.detail.el.closest('[data-grid-host]');
    if (!host) return;
    const st = grids.get(host);
    if (!st || st.shown >= st.items.length) return;
    const focusables = host.querySelectorAll('[data-focusable="true"]');
    const idx = Array.prototype.indexOf.call(focusables, ev.detail.el);
    if (idx >= focusables.length - 18) appendBatch(host);
  });

  // Ganti <img> rusak dengan inisial, sekali untuk semua view.
  document.addEventListener('error', ev => {
    const img = ev.target;
    if (!img || img.tagName !== 'IMG') return;
    const wrap = img.closest('.logo');
    if (wrap) {
      wrap.classList.add('no-img');
      const fb = wrap.querySelector('.logo-fallback');
      if (fb) fb.classList.remove('hide');
      try { img.remove(); } catch (e) { /* ignore */ }
    }
  }, true);

  function stickyHeader(html) { return `<div class="view-head">${html}</div>`; }

  function stat(label, value, note = '') {
    return `<div class="stat"><span class="stat-value">${esc(value)}</span><span class="stat-label">${esc(label)}</span>${note ? `<span class="stat-note">${esc(note)}</span>` : ''}</div>`;
  }

  return {
    esc, view, mount, logo, initials, epgTag, nowLine, cardCh, cardGroup, liveCard,
    empty, chip, sectionHead, row, grid, stickyHeader, stat, icon,
  };
})();
window.V = V;
