/**
 * epg.js (view) — timeline program per channel, jendela 3 jam, navigasi hari.
 */
const EpgView = (() => {
  const state = { anchor: null, group: null, showAll: false };

  function withEpgChannels() {
    return Library.all().filter(ch => !Store.isHidden(ch.key) && EPG.getMapping(ch.key));
  }

  function visibleChannels() {
    let list = state.showAll ? Library.filter({ sort: 'number' }) : withEpgChannels();
    if (state.group) list = list.filter(ch => ch.group === state.group);
    return list.sort((a, b) => (a.chno || 99999) - (b.chno || 99999) || a.title.localeCompare(b.title, 'id'));
  }

  function windowStart() {
    const hours = Store.state.settings.epgGridHours || 3;
    if (state.anchor != null) return state.anchor;
    const now = Date.now();
    const step = 30 * 60000;
    const start = Math.floor((now - 30 * 60000) / step) * step;
    return start;
  }

  function groupNames() {
    const names = new Set(Library.all().map(ch => ch.group));
    return [...names].sort((a, b) => a.localeCompare(b, 'id'));
  }

  function ruler(startMs, hours) {
    const ticks = [];
    const total = hours * 60;
    for (let m = 0; m <= total; m += 15) {
      const d = new Date(startMs + m * 60000);
      const major = m % 60 === 0;
      ticks.push(`<span class="tick ${major ? 'major' : ''}" style="left:${(m / total) * 100}%">${major ? U.fmtTime(d) : ''}</span>`);
    }
    return `<div class="epg-ruler"><span class="ruler-label">Program</span>${ticks.join('')}</div>`;
  }

  function render(root) {
    const sources = EPG.enabledSources();
    if (!sources.length) {
      V.mount(root, `
        ${V.stickyHeader('<div><h1>EPG Guide</h1><p>Jadwal program dari sumber XMLTV</p></div>')}
        ${V.empty({
          icon: '🗓',
          title: 'EPG belum diatur',
          text: 'Tambahkan sumber XMLTV di Pengaturan → EPG. Tanpa EPG, daftar channel tetap bisa ditonton, hanya jadwal program yang tidak muncul.',
          action: 'open-epg-settings',
          actionLabel: 'Atur EPG',
        })}`);
      root.onclick = ev => { if (ev.target.closest('[data-act="open-epg-settings"]')) App.go('settings'); };
      return;
    }

    const hours = Store.state.settings.epgGridHours || 3;
    const start = windowStart();
    const end = start + hours * 3600000;
    const list = visibleChannels();
    const total = Library.count();
    const groups = groupNames();
    const nowPct = ((Date.now() - start) / (end - start)) * 100;

    const rowsHtml = list.slice(0, 120).map(ch => {
        const progs = EPG.dayPrograms(ch.key, start, hours);
        const blocks = progs.map(p => {
          const s = Math.max(p.s, start);
          const e = Math.min(p.e, end);
          const left = ((s - start) / (end - start)) * 100;
          const width = Math.max(((e - s) / (end - start)) * 100, 0.6);
          const live = p.s <= Date.now() && Date.now() < p.e;
          const reminded = p.s > Date.now() && window.Reminder && Reminder.has(ch.key, p.s);
          return `<button class="epg-prog ${live ? 'is-live' : ''} ${reminded ? 'has-reminder' : ''}" data-focusable="true"
            data-prog="${V.esc(ch.key)}|${p.s}" style="left:${left}%;width:${width}%"
            data-focus-id="prog-${V.esc(ch.key)}-${p.s}">
            <span class="p-title">${V.esc(p.t)}</span>
            <span class="p-time">${U.fmtTime(new Date(p.s))}</span>
          </button>`;
        }).join('');
        return `<div class="epg-row">
          <button class="epg-ch" data-focusable="true" data-ch-key="${V.esc(ch.key)}" data-focus-id="epgch-${V.esc(ch.key)}">
            <span class="epg-ch-logo">${V.logo(ch, { small: true })}</span>
            <span class="epg-ch-text"><span class="epg-ch-name">${V.esc(ch.title)}</span>
              <span class="epg-ch-no">${ch.chno ? 'CH ' + ch.chno : V.esc(ch.group)}</span></span>
          </button>
          <div class="epg-track">
            ${blocks || '<span class="epg-noprog">Tidak ada info program</span>'}
          </div>
        </div>`;
      }).join('');

    const chips = [
      V.chip('Semua', { active: !state.group, act: 'epg-group', value: '' }),
      ...groups.slice(0, 14).map(g => V.chip(g, { active: state.group === g, act: 'epg-group', value: g })),
    ].join('');

    V.mount(root, `
      ${V.stickyHeader(`
        <div><h1>EPG Guide</h1><p>${U.fmtDate(new Date(start))} · ${U.fmtTime(new Date(start))}–${U.fmtTime(new Date(end))}</p></div>
        <div class="head-actions">
          <button class="tool-btn" data-focusable="true" data-act="epg-prev">‹ Sebelumnya</button>
          <button class="tool-btn" data-focusable="true" data-act="epg-now">Sekarang</button>
          <button class="tool-btn" data-focusable="true" data-act="epg-next">Berikutnya ›</button>
          <button class="tool-btn" data-focusable="true" data-act="epg-refresh"><span class="ico">⟳</span>EPG</button>
        </div>`)}
      <div class="chips epg-chips">
        ${chips}
        <button class="chip ${state.showAll ? 'is-active' : ''}" data-focusable="true" data-act="epg-all">Semua channel (${total})</button>
      </div>
      ${list.length ? `
      <div class="epg-table" style="--hours:${hours}">
        ${ruler(start, hours)}
        <div class="epg-body" id="epg-body">
          ${rowsHtml}
          ${nowPct >= 0 && nowPct <= 100 ? `<span class="epg-now" style="left:calc(200px + (100% - 200px) * ${nowPct / 100})"></span>` : ''}
        </div>
      </div>
      ${list.length > 120 ? `<p class="hint">Menampilkan 120 dari ${list.length} channel untuk menjaga performa.</p>` : ''}
      ${!withEpgChannels().length ? `<p class="hint">Belum ada channel yang terpetakan ke EPG. Buka Pengaturan → EPG → Pemetaan untuk mencocokkan manual.</p>` : ''}
      ` : V.empty({ icon: '🗓', title: 'Tidak ada channel', text: 'Kategori ini belum punya channel dengan EPG.' })}`);

    root.onclick = onClick;
    if (list.length) {
      const current = root.querySelector('.epg-prog.is-live');
      if (current) Focus.focus(current, { scroll: false });
    }
  }

  function onClick(ev) {
    const act = ev.target.closest('[data-act]');
    if (act) {
      const name = act.dataset.act;
      if (name === 'epg-prev' || name === 'epg-next') {
        const hours = Store.state.settings.epgGridHours || 3;
        state.anchor = windowStart() + (name === 'epg-next' ? 1 : -1) * hours * 3600000;
        render(ev.currentTarget || document.getElementById('view-epg'));
        Focus.focus(document.querySelector('[data-act="epg-next"]'));
        return;
      }
      if (name === 'epg-now') {
        state.anchor = null;
        render(document.getElementById('view-epg'));
        Focus.focus(document.querySelector('[data-act="epg-now"]'));
        return;
      }
      if (name === 'epg-group') {
        state.group = act.dataset.value || null;
        render(document.getElementById('view-epg'));
        const chip = document.querySelector(`[data-act="epg-group"][data-value="${CSS.escape(act.dataset.value || '')}"]`);
        if (chip) Focus.focus(chip);
        return;
      }
      if (name === 'epg-all') {
        state.showAll = !state.showAll;
        render(document.getElementById('view-epg'));
        Focus.focus(document.querySelector('[data-act="epg-all"]'));
        return;
      }
      if (name === 'epg-refresh') {
        const close = UI.busy('Memperbarui EPG…');
        EPG.refreshAll().then(() => {
          close();
          Library.load().then(() => { render(document.getElementById('view-epg')); UI.toast('EPG diperbarui'); });
        }).catch(err => { close(); UI.toast(err.message, { type: 'error' }); });
        return;
      }
    }

    const ch = ev.target.closest('[data-ch-key]');
    if (ch) {
      const list = visibleChannels();
      App.playKey(ch.dataset.chKey, list);
      return;
    }

    const prog = ev.target.closest('[data-prog]');
    if (prog) {
      const [key, start] = prog.dataset.prog.split('|');
      showProgram(key, +start);
    }
  }

  function showProgram(channelKey, startMs) {
    const ch = Library.get(channelKey);
    if (!ch) return;
    const programs = EPG.programsFor(channelKey) || [];
    const p = programs.find(x => x.s === startMs);
    if (!p) return;
    const status = p.e < Date.now() ? 'Sudah lewat' : p.s > Date.now() ? 'Akan datang' : 'Sedang tayang';
    const upcoming = p.s > Date.now();
    const hasReminder = upcoming && Reminder.has(channelKey, p.s);
    UI.open({
      title: p.t,
      subtitle: `${ch.title} · ${U.fmtDate(new Date(p.s))}`,
      html: `
        <div class="prog-detail">
          <div class="prog-meta"><span class="badge">${U.fmtTime(new Date(p.s))}–${U.fmtTime(new Date(p.e))}</span>
            <span class="badge badge-info">${status}</span>
            ${p.g && p.g.length ? `<span class="badge">${V.esc(p.g.join(', '))}</span>` : ''}
            ${p.ep ? `<span class="badge">Ep. ${V.esc(p.ep)}</span>` : ''}</div>
          <p class="prog-desc">${V.esc(p.d || 'Tidak ada deskripsi program.')}</p>
        </div>`,
      actions: [
        { label: 'Tutup', value: null },
        ...(upcoming ? [{ label: hasReminder ? 'Batalkan pengingat' : 'Ingatkan', value: 'remind' }] : []),
        { label: 'Tonton channel', value: 'watch', primary: true },
      ],
      width: '640px',
    }).then(res => {
      if (!res) return;
      if (res.action === 'watch') { App.playKey(channelKey, visibleChannels()); return; }
      if (res.action !== 'remind') return;

      const added = Reminder.toggle({
        channelKey,
        channel: ch.title,
        title: p.t,
        start: p.s,
        stop: p.e,
      });
      markReminder(channelKey, p.s, added);
      if (added) UI.toast(`Pengingat diset untuk ${U.fmtTime(new Date(p.s))}`, { ms: 4000 });
      else UI.toast('Pengingat dibatalkan');
    });
  }

  /** Tandai blok program tanpa render ulang seluruh grid. */
  function markReminder(channelKey, startMs, on) {
    document.querySelectorAll('#view-epg [data-prog]').forEach(el => {
      const [key, start] = String(el.dataset.prog || '').split('|');
      if (key === channelKey && Number(start) === Number(startMs)) {
        el.classList.toggle('has-reminder', !!on);
      }
    });
  }

  return { render };
})();
window.EpgView = EpgView;
