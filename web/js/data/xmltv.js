/**
 * xmltv.js — parser XMLTV untuk file besar (5–50 MB).
 * - Atribut dibaca tanpa bergantung urutan (start/stop/channel).
 * - Entity & CDATA didekode.
 * - Waktu tanpa offset dianggap Asia/Jakarta (+0700).
 * - Indeks per channel + pencarian biner "sekarang".
 */
const XMLTV = (() => {
  const DEFAULT_OFFSET_MIN = 7 * 60;

  function parseTime(value) {
    if (!value) return null;
    const m = String(value).trim().match(
      /^(\d{4})(\d{2})(\d{2})(\d{2})?(\d{2})?(\d{2})?\s*(?:([+-])(\d{2}):?(\d{2}))?/
    );
    if (!m) return null;
    const y = +m[1], mo = +m[2] - 1, d = +m[3];
    const h = +(m[4] || 0), mi = +(m[5] || 0), s = +(m[6] || 0);
    let offset = DEFAULT_OFFSET_MIN;
    if (m[7]) {
      offset = (+m[8] * 60 + +m[9]) * (m[7] === '-' ? -1 : 1);
    }
    const utc = Date.UTC(y, mo, d, h, mi, s) - offset * 60000;
    const date = new Date(utc);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function attr(tag, name) {
    const re = new RegExp(`${name}\\s*=\\s*"([^"]*)"`, 'i');
    const m = tag.match(re);
    return m ? U.decodeEntities(m[1]) : '';
  }

  function tagText(block, tagName) {
    const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)</${tagName}>`, 'i');
    const m = block.match(re);
    return m ? U.stripTags(m[1]) : '';
  }

  function parse(text, { maxPrograms = 200000 } = {}) {
    const source = String(text || '');
    const channels = [];
    const programmes = [];
    const seenChannel = new Set();

    // ---- Channels ----
    let pos = 0;
    while (channels.length < 50000) {
      const start = source.indexOf('<channel', pos);
      if (start < 0) break;
      const tagEnd = source.indexOf('>', start);
      const close = source.indexOf('</channel>', tagEnd);
      if (tagEnd < 0 || close < 0) break;
      const openTag = source.slice(start, tagEnd + 1);
      const inner = source.slice(tagEnd + 1, close);
      const id = attr(openTag, 'id');
      if (id && !seenChannel.has(id)) {
        seenChannel.add(id);
        const names = [];
        const re = /<display-name(?:\s[^>]*)?>([\s\S]*?)<\/display-name>/gi;
        let m;
        while ((m = re.exec(inner)) !== null) {
          const name = U.stripTags(m[1]);
          if (name) names.push(name);
        }
        const iconMatch = inner.match(/<icon[^>]*\bsrc\s*=\s*"([^"]*)"/i);
        channels.push({ id, names, icon: iconMatch ? U.decodeEntities(iconMatch[1]) : '' });
      }
      pos = close + 10;
    }

    // ---- Programmes ----
    pos = 0;
    while (programmes.length < maxPrograms) {
      const start = source.indexOf('<programme', pos);
      if (start < 0) break;
      const tagEnd = source.indexOf('>', start);
      const close = source.indexOf('</programme>', tagEnd);
      if (tagEnd < 0 || close < 0) break;
      const openTag = source.slice(start, tagEnd + 1);
      const inner = source.slice(tagEnd + 1, close);

      const startAt = parseTime(attr(openTag, 'start'));
      const stopAt = parseTime(attr(openTag, 'stop'));
      const channelId = attr(openTag, 'channel');

      if (startAt && channelId) {
        const title = tagText(inner, 'title');
        if (title) {
          const desc = tagText(inner, 'desc').slice(0, 600);
          const categories = [];
          const cre = /<category(?:\s[^>]*)?>([\s\S]*?)<\/category>/gi;
          let cm;
          while ((cm = cre.exec(inner)) !== null) {
            const cat = U.stripTags(cm[1]);
            if (cat && categories.length < 3) categories.push(cat);
          }
          const epMatch = inner.match(/<episode-num[^>]*system="(?:xmltv_ns|onscreen)"[^>]*>([\s\S]*?)<\/episode-num>/i);
          const iconMatch = inner.match(/<icon[^>]*\bsrc\s*=\s*"([^"]*)"/i);
          programmes.push({
            c: channelId,
            s: startAt.getTime(),
            e: stopAt ? stopAt.getTime() : startAt.getTime() + 3600000,
            t: title,
            d: desc,
            g: categories,
            ep: epMatch ? U.stripTags(epMatch[1]) : '',
            i: iconMatch ? U.decodeEntities(iconMatch[1]) : '',
          });
        }
      }
      pos = close + 12;
    }

    programmes.sort((a, b) => a.s - b.s);
    return {
      channels,
      programmes,
      stats: {
        channels: channels.length,
        programmes: programmes.length,
        truncated: programmes.length >= maxPrograms,
      },
    };
  }

  function buildIndex(programmes) {
    const index = new Map();
    for (const p of programmes) {
      let arr = index.get(p.c);
      if (!arr) { arr = []; index.set(p.c, arr); }
      arr.push(p);
    }
    return index;
  }

  /** Program yang sedang tayang pada waktu tertentu (binary search). */
  function programAt(sorted, time) {
    if (!sorted || !sorted.length) return null;
    let lo = 0, hi = sorted.length - 1, found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid].s <= time) { found = mid; lo = mid + 1; }
      else hi = mid - 1;
    }
    if (found < 0) return null;
    for (let i = found; i >= Math.max(0, found - 2); i--) {
      if (sorted[i].s <= time && time < sorted[i].e) return sorted[i];
    }
    return null;
  }

  function nextAfter(sorted, time) {
    if (!sorted || !sorted.length) return null;
    let lo = 0, hi = sorted.length - 1, found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid].s > time) { found = mid; hi = mid - 1; }
      else lo = mid + 1;
    }
    return found >= 0 ? sorted[found] : null;
  }

  return { parse, parseTime, buildIndex, programAt, nextAfter };
})();
window.XMLTV = XMLTV;
