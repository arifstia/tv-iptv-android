/**
 * keys.js — satu pintu untuk semua tombol remote Samsung.
 * Navigasi wajib jalan tanpa mouse; tombol media didaftarkan ke tizen.tvinputdevice.
 */
const Keys = (() => {
  const CODES = {
    37: 'LEFT', 38: 'UP', 39: 'RIGHT', 40: 'DOWN',
    13: 'ENTER', 10009: 'BACK', 461: 'BACK', 8: 'BACK', 27: 'BACK',
    415: 'PLAY', 19: 'PAUSE', 179: 'PLAY_PAUSE', 10252: 'PLAY_PAUSE', 413: 'STOP',
    417: 'FF', 412: 'REW',
    427: 'CH_UP', 428: 'CH_DOWN',
    447: 'VOL_UP', 448: 'VOL_DOWN', 449: 'MUTE',
    33: 'PG_UP', 34: 'PG_DOWN',
    36: 'HOME', 35: 'END',
    403: 'RED', 404: 'GREEN', 405: 'YELLOW', 406: 'BLUE',
    457: 'INFO', 458: 'GUIDE', 10221: 'CAPTION',
  };
  // Nama tombol Tizen (ev.key) untuk remote yang tidak mengirim keyCode di atas.
  const KEY_NAMES = {
    ColorF0Red: 'RED', ColorF1Green: 'GREEN', ColorF2Yellow: 'YELLOW', ColorF3Blue: 'BLUE',
    Info: 'INFO', Guide: 'GUIDE', Caption: 'CAPTION',
  };
  for (let d = 0; d <= 9; d++) CODES[48 + d] = `DIGIT_${d}`;

  const TIZEN_KEYS = [
    'MediaPlay', 'MediaPause', 'MediaPlayPause', 'MediaStop',
    'MediaFastForward', 'MediaRewind', 'MediaTrackPrevious', 'MediaTrackNext',
    'ChannelUp', 'ChannelDown', 'VolumeUp', 'VolumeDown', 'VolumeMute',
    'Info', 'Guide', 'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue',
    'Search', 'Tools', 'Menu', 'Exit', 'Caption', 'PictureSize',
    '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
  ];

  const handlers = [];
  let registered = false;
  let suspended = 0;
  let lastActionAt = 0;

  function registerMediaKeys() {
    if (registered) return;
    if (typeof tizen === 'undefined' || !tizen.tvinputdevice) return;
    let ok = 0;
    for (const name of TIZEN_KEYS) {
      try { tizen.tvinputdevice.registerKey(name); ok++; } catch (e) { /* tombol tidak didukung */ }
    }
    registered = ok > 0;
    if (registered) console.log(`[Keys] ${ok} tombol media terdaftar`);
  }

  function toAction(ev) {
    if (ev.key === 'Enter') return 'ENTER';
    if (ev.key === 'Escape') return 'BACK';
    if (ev.key === 'ArrowLeft') return 'LEFT';
    if (ev.key === 'ArrowRight') return 'RIGHT';
    if (ev.key === 'ArrowUp') return 'UP';
    if (ev.key === 'ArrowDown') return 'DOWN';
    if (/^[0-9]$/.test(ev.key || '')) return `DIGIT_${ev.key}`;
    if (KEY_NAMES[ev.key]) return KEY_NAMES[ev.key];
    if (ev.keyCode === 10009) return 'BACK';
    return CODES[ev.keyCode] || null;
  }

  function onKeyDown(ev) {
    if (suspended > 0) return;
    const action = toAction(ev);
    if (!action) return;

    // Jangan bajak ketikan biasa saat pengguna mengisi input teks.
    // Kecuali tombol panah pada input modal: tetap diteruskan supaya fokus
    // bisa pindah ke tombol Simpan/Batal (input IME TV menelan panah).
    const tag = (ev.target && ev.target.tagName) || '';
    const editing = tag === 'INPUT' || tag === 'TEXTAREA' || (ev.target && ev.target.isContentEditable);
    const softInput = ev.target && ev.target.getAttribute && ev.target.getAttribute('data-tv-input') === 'true';
    const arrow = action === 'UP' || action === 'DOWN' || action === 'LEFT' || action === 'RIGHT';
    if (editing && action !== 'BACK' && !(softInput && arrow)) return;

    const payload = {
      action,
      key: ev.key,
      keyCode: ev.keyCode,
      repeat: !!ev.repeat,
      target: ev.target,
      original: ev,
    };

    let handled = false;
    for (const fn of handlers) {
      try {
        if (fn(payload) === true) { handled = true; break; }
      } catch (err) {
        console.error('[Keys] handler error:', err);
      }
    }
    if (handled) {
      ev.preventDefault();
      ev.stopPropagation();
      lastActionAt = Date.now();
    }
  }

  function init() {
    registerMediaKeys();
    window.addEventListener('keydown', onKeyDown, { capture: true });
    window.addEventListener('beforeunload', () => {
      if (registered && typeof tizen !== 'undefined' && tizen.tvinputdevice) {
        try { tizen.tvinputdevice.unregisterKey('MediaPlayPause'); } catch (e) { /* ignore */ }
      }
    });
  }

  function on(fn) { handlers.push(fn); return () => { const i = handlers.indexOf(fn); if (i >= 0) handlers.splice(i, 1); }; }
  function suspend() { suspended++; }
  function resume() { suspended = Math.max(0, suspended - 1); }
  function isRegistered() { return registered; }

  return { init, on, suspend, resume, isRegistered, LAST: () => lastActionAt };
})();
window.Keys = Keys;
