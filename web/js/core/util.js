/**
 * util.js — helper kecil yang dipakai semua modul.
 */
const U = (() => {
  const HTML_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function decodeEntities(value) {
    if (!value) return '';
    return String(value)
      .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, body) => {
        if (body[0] === '#') {
          const hex = body[1] === 'x' || body[1] === 'X';
          const code = parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
          return Number.isFinite(code) ? String.fromCodePoint(code) : m;
        }
        const key = body.toLowerCase();
        return HTML_ENTITIES[key] != null ? HTML_ENTITIES[key] : m;
      })
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  }

  function stripTags(value) {
    return decodeEntities(String(value || '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
  }

  /** Nama untuk pencocokan: huruf kecil, hanya alfanumerik. */
  function normalizeName(value) {
    return String(value || '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/&/g, 'and')
      .replace(/[^a-z0-9]+/g, '')
      .trim();
  }

  /** Buang akhiran kualitas umum: "RCTI HD" -> "rcti". */
  function baseName(value) {
    return normalizeName(
      String(value || '')
        .replace(/\((?:hd|fhd|uhd|sd|sports?|news?|backup|alt)\)/gi, '')
        .replace(/\b(fhd|uhd|4k|8k|hd|sd|hevc|h\.?264|h\.?265)\b/gi, '')
    );
  }

  const TZ = 'Asia/Jakarta';
  const timeFmt = new Intl.DateTimeFormat('id-ID', {
    timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false,
  });
  const timeFmtEn = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const dateFmt = new Intl.DateTimeFormat('id-ID', {
    timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long',
  });
  const dateFmtEn = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long',
  });
  const dayKeyFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  });

  function fmtTime(date) {
    if (!date) return '';
    const en = window.I18n && I18n.current() === 'en';
    return (en ? timeFmtEn : timeFmt).format(date);
  }
  function fmtDate(date) {
    if (!date) return '';
    const en = window.I18n && I18n.current() === 'en';
    return (en ? dateFmtEn : dateFmt).format(date);
  }

  // Jam dinding HH:MM (tanpa detik) — dipakai jam di layar tonton.
  const hhmmFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  function fmtHourMinute(date = new Date()) { return hhmmFmt.format(date); }

  function dayStart(date = new Date()) {
    // Tengah malam waktu Asia/Jakarta, dikembalikan sebagai Date UTC.
    const parts = dayKeyFmt.formatToParts(date);
    const y = +parts.find(p => p.type === 'year').value;
    const m = +parts.find(p => p.type === 'month').value;
    const d = +parts.find(p => p.type === 'day').value;
    return new Date(Date.UTC(y, m - 1, d) - 7 * 3600 * 1000);
  }

  function addDays(date, n) { return new Date(date.getTime() + n * 86400000); }

  function fmtDuration(seconds) {
    const s = Math.max(0, Math.round(seconds || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (h > 0) return `${h}j ${String(m).padStart(2, '0')}m`;
    return `${m}m`;
  }

  function fmtClock(seconds) {
    const s = Math.max(0, Math.floor(seconds || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return (h > 0 ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + `:${String(sec).padStart(2, '0')}`;
  }

  function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function debounce(fn, wait = 200) {
    let t = null;
    return function debounced(...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), wait);
    };
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  }

  function deepClone(value) {
    try { return structuredClone(value); } catch (e) { return JSON.parse(JSON.stringify(value)); }
  }

  function bytesLabel(n) {
    if (n < 1024) return `${n} B`;
    if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / 1048576).toFixed(1)} MB`;
  }

  function initials(name) {
    const words = String(name || '?').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return '?';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
  }

  /** Warna stabil dari nama, untuk placeholder logo. */
  function colorFor(name) {
    let h = 0;
    const s = String(name || '');
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
    return `hsl(${h} 55% 38%)`;
  }

  function isHttp(url) { return /^https?:\/\//i.test(String(url || '')); }

  /**
   * Buang alamat lengkap dari teks bebas (pesan error, toast, log tampilan).
   * Token langganan di query string tidak boleh muncul di layar TV.
   */
  function redact(value) {
    return String(value == null ? '' : value).replace(/https?:\/\/[^\s'"<>]+/gi, match => {
      try {
        const u = new URL(match.replace(/[.,;)]+$/, ''));
        return `${u.protocol}//${u.hostname}${u.port ? ':' + u.port : ''}/…`;
      } catch (e) {
        return 'URL disembunyikan';
      }
    });
  }

  /** Label aman untuk URL tersimpan: tidak pernah menampilkan path/token. */
  function hiddenUrl(url) {
    return isHttp(url) ? 'URL disembunyikan' : '—';
  }

  /** Hash pendek & stabil untuk kunci channel yang tahan refresh playlist. */
  function hash(value) {
    let h = 5381;
    const s = String(value || '');
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }

  return {
    escapeHtml, decodeEntities, stripTags, normalizeName, baseName,
    fmtTime, fmtDate, fmtHourMinute, dayStart, addDays, dayKey: d => dayKeyFmt.format(d),
    fmtDuration, fmtClock, clamp, pad2, debounce, uid, deepClone, bytesLabel,
    initials, colorFor, isHttp, hash, redact, hiddenUrl, TZ,
  };
})();
window.U = U;
