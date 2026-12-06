/**
 * home.js — beranda: lanjutkan menonton, favorit, kategori, status playlist.
 */
const HomeView = (() => {
  function render(root) {
    const counts = Library.counts();
    const playlists = Playlists.list();
    const recent = Library.recent().slice(0, 10);
    const favs = Library.favorites().slice(0, 12);
    const groups = Library.groups().slice(0, 14);
    const lastKey = Store.state.settings.lastChannel;
    const last = (lastKey && Library.get(lastKey)) || recent[0] || favs[0] || Library.all()[0] || null;

    if (!playlists.length) {
      V.mount(root, `
        <div class="hero hero-onboard">
          <div class="hero-glow"></div>
          <div class="hero-body">
            <span class="hero-badge">Selamat datang</span>
            <h1>TV IPTV samsung tizen</h1>
            <p class="dim">by ar_sep</p>
            <p>Tambahkan playlist M3U/M3U8 milikmu untuk mulai menonton. Aplikasi ini tidak
               membawa channel bawaan — semua isi berasal dari playlist dan EPG yang kamu masukkan.</p>
            <div class="hero-actions">
              <button class="btn btn-primary" data-focusable="true" data-act="open-playlists">Tambah Playlist</button>
              <button class="btn" data-focusable="true" data-act="open-settings">Pengaturan</button>
            </div>
            <div class="hero-steps">
              <span>1. Tambah playlist</span><span>2. Tambah EPG (opsional)</span><span>3. Tonton</span>
            </div>
          </div>
        </div>
        <div class="home-grid">
          <section class="panel">
            <h3>Panduan singkat</h3>
            <ul class="guide">
              <li><b>Playlist</b> — tempel URL M3U dari providermu.</li>
              <li><b>EPG</b> — tempel URL XMLTV agar jadwal program muncul.</li>
              <li><b>Remote</b> — panah untuk navigasi, OK untuk pilih, RETURN untuk kembali.</li>
            </ul>
          </section>
          <section class="panel">
            <h3>Status</h3>
            <div class="stats">
              ${V.stat('Playlist', String(playlists.length))}
              ${V.stat('Channel', String(counts.total))}
              ${V.stat('EPG', EPG.enabledSources().length ? `${EPG.enabledSources().length} sumber` : 'belum ada')}
            </div>
          </section>
        </div>`);
      bind(root);
      return;
    }

    const heroNow = last ? EPG.nowNext(last.key).now : null;
    const heroNext = last ? EPG.nowNext(last.key).next : null;

    const stats = [
      V.stat('Channel', String(counts.live)),
      V.stat('Film & Series', String(counts.movie + counts.series)),
      V.stat('Kategori', String(counts.groups)),
      V.stat('Playlist aktif', String(playlists.filter(p => p.enabled).length)),
    ].join('');

    const html = `
      ${last ? `
      <section class="hero" data-hero-key="${V.esc(last.key)}">
        <div class="hero-bg" style="background-image:linear-gradient(90deg,rgba(6,10,20,.96) 0%,rgba(6,10,20,.74) 46%,rgba(6,10,20,.35) 100%)"></div>
        <div class="hero-glow"></div>
        ${last.logo
          ? `<div class="hero-art"><img src="${V.esc(last.logo)}" alt=""></div>`
          : last.chno ? `<div class="hero-chno" aria-hidden="true">${V.esc(String(last.chno))}</div>` : ''}
        <div class="hero-body">
          <div class="hero-badge">${last.chno ? `CH ${last.chno}` : 'Siaran'} · ${V.esc(last.group)}</div>
          <h1>${V.esc(last.title)}</h1>
          ${heroNow ? `<p class="hero-now"><span class="live-dot"></span>${V.esc(heroNow.t)} <span class="dim">${U.fmtTime(new Date(heroNow.s))}–${U.fmtTime(new Date(heroNow.e))}</span></p>`
            : '<p class="hero-now dim">Belum ada informasi program</p>'}
          ${heroNext ? `<p class="hero-next">Berikutnya: ${V.esc(heroNext.t)} · ${U.fmtTime(new Date(heroNext.s))}</p>` : ''}
          <div class="hero-actions">
            <button class="btn btn-primary btn-play" data-focusable="true" data-ch-key="${V.esc(last.key)}">
              ${V.icon('play', 'btn-ico')} Tonton sekarang
            </button>
            <button class="btn" data-focusable="true" data-view="live">Semua channel</button>
          </div>
          <div class="hero-stats">${stats}</div>
        </div>
      </section>` : ''}

      ${liveRail()}

      ${recent.length ? V.row('Lanjutkan menonton', recent.map(ch => V.cardCh(ch, { list: true, showGroup: true })).join(''),
        { sub: 'Channel yang terakhir kamu buka' }) : ''}

      ${favs.length ? V.row('Favorit', favs.map(ch => V.cardCh(ch)).join(''),
        { action: `<button class="link-btn" data-focusable="true" data-view="favorites">Lihat semua</button>` }) : ''}

      ${groups.length ? V.row('Kategori', groups.map(g => V.cardGroup(g)).join(''),
        { action: `<button class="link-btn" data-focusable="true" data-view="categories">Lihat semua</button>` }) : ''}

      <section class="row-block">
        ${V.sectionHead('Playlist', `${playlists.filter(p => p.enabled).length} aktif · ${counts.total} channel`,
          `<button class="link-btn" data-focusable="true" data-act="open-playlists">Kelola</button>`)}
        <div class="mini-grid">
          ${playlists.map(p => `
            <button class="mini-card" data-focusable="true" data-act="open-playlists">
              <span class="mini-title">${V.esc(p.name)}</span>
              <span class="mini-meta">${p.channelCount || 0} channel · ${p.status === 'error' ? '<b class="bad">gagal</b>' : p.status === 'ok' ? 'siap' : 'belum dimuat'}</span>
              <span class="mini-sub">${p.lastRefresh ? 'Diperbarui ' + U.fmtDate(new Date(p.lastRefresh)) : 'Belum pernah diperbarui'}</span>
            </button>`).join('')}
        </div>
      </section>`;

    V.mount(root, html);
    bind(root);
  }

  /** Deretan program yang sedang tayang sekarang (butuh EPG). */
  function liveRail() {
    if (!EPG.enabledSources().length) return '';
    const now = Date.now();
    const cards = [];
    let scanned = 0;
    for (const ch of Library.filter({ kind: 'live', sort: 'number' })) {
      if (++scanned > 320 || cards.length >= 12) break;   // batasi kerja saat EPG jarang
      const info = EPG.nowNext(ch.key, now);
      if (!info.now) continue;
      cards.push(V.liveCard(ch, info.now));
    }
    if (!cards.length) return '';
    return V.row('Sedang tayang', cards.join(''), { sub: 'Program live yang berjalan sekarang' });
  }

  function bind(root) {
    root.onclick = ev => {
      const view = ev.target.closest('[data-view]');
      if (view) { App.go(view.dataset.view); return; }
      const act = ev.target.closest('[data-act]');
      if (act) {
        const name = act.dataset.act;
        if (name === 'open-playlists') App.go('playlists');
        else if (name === 'open-settings') App.go('settings');
        return;
      }
      const ch = ev.target.closest('[data-ch-key]');
      if (ch) {
        const key = ch.dataset.chKey;
        const item = Library.get(key);
        if (item) {
          const list = Library.filter({ kind: item.kind || 'live', sort: 'number' });
          App.playKey(key, list.length ? list : [item]);
        }
      }
    };
  }

  return { render };
})();
window.HomeView = HomeView;
