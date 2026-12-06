/**
 * reminder.js — pengingat acara dari EPG.
 * Peringatan 5 menit sebelum mulai, lalu dialog saat acara dimulai.
 * Pengingat hanya hidup selama aplikasi terbuka (batasan aplikasi TV).
 */
const Reminder = (() => {
  const NS = 'reminders';
  const WARN_AHEAD = 5 * 60000;
  const KEEP_AFTER = 60 * 60000;
  let timer = null;
  let prompting = false;

  const list = () => (Store.state.reminders || (Store.state.reminders = []));
  const same = (r, key, start) => r.channelKey === key && Number(r.start) === Number(start);

  function save() { Store.save(NS); }

  function has(channelKey, start) {
    return list().some(r => same(r, channelKey, start));
  }

  function add({ channelKey, channel, title, start, stop }) {
    if (!channelKey || !start) return false;
    const rows = list().filter(r => !same(r, channelKey, start));
    rows.push({
      channelKey,
      channel: channel || '',
      title: title || '',
      start: Number(start),
      stop: Number(stop) || 0,
      warned: false,
      at: Date.now(),
    });
    rows.sort((a, b) => a.start - b.start);
    Store.state.reminders = rows.slice(0, 40);
    save();
    return true;
  }

  function remove(channelKey, start) {
    const before = list().length;
    Store.state.reminders = list().filter(r => !same(r, channelKey, start));
    save();
    return Store.state.reminders.length !== before;
  }

  function toggle(info) {
    if (has(info.channelKey, info.start)) {
      remove(info.channelKey, info.start);
      return false;
    }
    add(info);
    return true;
  }

  function earliestDue(now) {
    return list()
      .filter(r => now >= r.start && now <= r.start + 3 * 60000)
      .sort((a, b) => a.start - b.start)[0] || null;
  }

  function showPrompt(item) {
    const ch = Library.get(item.channelKey);
    if (!ch) { remove(item.channelKey, item.start); return; }
    prompting = true;
    UI.open({
      title: 'Pengingat acara',
      subtitle: `${ch.title} · ${U.fmtTime(new Date(item.start))}`,
      html: `<p class="modal-text"><b>${U.escapeHtml(item.title || 'Program')}</b> ${U.escapeHtml(I18n.current() === 'en' ? 'is starting now.' : 'mulai sekarang.')}</p>`,
      actions: [
        { label: 'Nanti', value: null },
        { label: 'Tonton sekarang', value: 'watch', primary: true },
      ],
      width: '560px',
    }).then(res => {
      prompting = false;
      remove(item.channelKey, item.start);
      if (res && res.action === 'watch') App.playKey(item.channelKey);
    }).catch(() => { prompting = false; remove(item.channelKey, item.start); });
  }

  function check() {
    if (!window.Library || !window.UI || !window.App) return;
    const now = Date.now();

    // 5 menit sebelum mulai (sekali saja).
    list().forEach(r => {
      if (!r.warned && now >= r.start - WARN_AHEAD && now < r.start) {
        r.warned = true;
        save();
        UI.toast(`5 menit lagi: ${r.title || 'Program'}`, { ms: 7000 });
      }
    });

    if (!UI.isOpen() && !prompting) {
      const due = earliestDue(now);
      if (due) showPrompt(due);
    }

    // Buang pengingat yang sudah lewat / channel-nya hilang.
    const ready = !!(App.isLibraryReady && App.isLibraryReady());
    const kept = list().filter(r => {
      if (r.start < now - KEEP_AFTER) return false;
      if (ready && !Library.get(r.channelKey)) return false;
      return true;
    });
    if (kept.length !== list().length) {
      Store.state.reminders = kept;
      save();
    }
  }

  function start() {
    if (timer) return;
    check();
    timer = setInterval(check, 20000);
  }

  function stop() {
    clearInterval(timer);
    timer = null;
  }

  return { start, stop, check, add, remove, toggle, has, list };
})();
window.Reminder = Reminder;
