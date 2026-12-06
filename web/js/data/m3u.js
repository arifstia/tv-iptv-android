/**
 * m3u.js — parser M3U/M3U8 yang toleran terhadap variasi provider.
 *
 * Didukung:
 *  - #EXTM3U, #EXTINF (atribut quoted, judul boleh mengandung koma)
 *  - #EXTGRP
 *  - #EXTVLCOPT:http-user-agent= / http-referrer=
 *  - #EXTHTTP:{"User-Agent":"..."} (Xtream)
 *  - URL dengan akhiran |User-Agent=...&Referer=...
 *  - tvg-id, tvg-name, tvg-logo, tvg-chno, group-title
 * Duplikat hanya DITANDAI, tidak dihapus.
 */
const M3U = (() => {
  const ATTR_RE = /([A-Za-z][\w-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

  function parseAttrs(text) {
    const attrs = {};
    ATTR_RE.lastIndex = 0;
    let m;
    while ((m = ATTR_RE.exec(text)) !== null) {
      attrs[m[1].toLowerCase()] = (m[2] != null ? m[2] : m[3]) || '';
    }
    return attrs;
  }

  function titleAfterComma(line) {
    let quote = null;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quote) { if (ch === quote) quote = null; }
      else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === ',') return line.slice(i + 1).trim();
    }
    return '';
  }

  function splitPipeHeaders(url) {
    const idx = url.indexOf('|');
    if (idx < 0) return { url, headers: null };
    const base = url.slice(0, idx);
    const tail = url.slice(idx + 1);
    const headers = {};
    tail.split('&').forEach(pair => {
      if (!pair) return;
      const eq = pair.indexOf('=');
      if (eq < 0) return;
      const key = decodeURIComponent(pair.slice(0, eq)).trim();
      const value = decodeURIComponent(pair.slice(eq + 1)).trim();
      if (/user-agent/i.test(key)) headers['User-Agent'] = value;
      else if (/referer|referrer/i.test(key)) headers.Referer = value;
      else headers[key] = value;
    });
    return { url: base, headers };
  }

  function isPlaylist(text) {
    return /^#EXTM3U/m.test(text.slice(0, 2048)) || /^#EXTINF/m.test(text.slice(0, 4096));
  }

  function parse(text, { playlistId = 'pl' } = {}) {
    const channels = [];
    const groups = new Set();
    const seenUrls = new Map();
    const seenNames = new Map();

    let pending = null;       // extinf
    let pendingGroup = null;   // EXTGRP
    let headers = null;        // EXTVLCOPT/EXTHTTP menempel ke channel berikutnya
    let index = 0;
    let epgUrls = [];

    const lines = String(text).replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);

    for (let li = 0; li < lines.length; li++) {
      const raw = lines[li];
      const line = raw.trim();
      if (!line) continue;

      // Header #EXTM3U kadang membawa alamat EPG (x-tvg-url / url-tvg).
      if (/^#EXTM3U\b/i.test(line) && !epgUrls.length) {
        const attrs = parseAttrs(line);
        const value = attrs['x-tvg-url'] || attrs['url-tvg'] || attrs['tvg-url'] || '';
        epgUrls = String(value).split(',').map(s => s.trim()).filter(s => U.isHttp(s));
        continue;
      }

      if (line.startsWith('#EXTINF:')) {
        const attrs = parseAttrs(line);
        pending = {
          title: titleAfterComma(line) || attrs['tvg-name'] || '',
          tvgId: attrs['tvg-id'] || '',
          tvgName: attrs['tvg-name'] || '',
          logo: attrs['tvg-logo'] || '',
          group: attrs['group-title'] || '',
          chno: attrs['tvg-chno'] || attrs['channel-number'] || '',
          duration: parseFloat((line.match(/^#EXTINF:\s*(-?[\d.]+)/) || [])[1] || '-1') || -1,
          attrs,
        };
        continue;
      }

      if (/^#EXTGRP:/i.test(line)) {
        pendingGroup = line.slice(line.indexOf(':') + 1).trim();
        continue;
      }

      if (/^#EXTVLCOPT:/i.test(line)) {
        const opt = line.slice(line.indexOf(':') + 1);
        const eq = opt.indexOf('=');
        if (eq > 0) {
          const key = opt.slice(0, eq).trim().toLowerCase();
          const value = opt.slice(eq + 1).trim();
          if (/user-agent/.test(key)) { headers = headers || {}; headers['User-Agent'] = value; }
          else if (/referrer|referer/.test(key)) { headers = headers || {}; headers.Referer = value; }
        }
        continue;
      }

      if (/^#EXTHTTP:/i.test(line)) {
        try {
          const json = JSON.parse(line.slice(line.indexOf(':') + 1));
          headers = headers || {};
          Object.keys(json).forEach(k => {
            if (/user-agent/i.test(k)) headers['User-Agent'] = json[k];
            else if (/referer/i.test(k)) headers.Referer = json[k];
          });
        } catch (e) { /* JSON rusak, abaikan */ }
        continue;
      }

      if (line[0] === '#') continue;   // direktif lain

      // Stream URL
      if (!/^(https?|rtmp|rtsp|mms|udp):\/\//i.test(line) && !/^\//.test(line)) continue;
      if (!pending) continue;   // URL tanpa EXTINF bukan channel

      const piped = splitPipeHeaders(line);
      const mergedHeaders = Object.assign({}, headers, piped.headers || {});
      const group = pending.group || pendingGroup || 'Lainnya';
      const title = (pending.title || pending.tvgName || 'Tanpa Nama').replace(/\s+/g, ' ').trim();

      const dupOf = seenUrls.get(piped.url);
      const nameKey = `${U.normalizeName(title)}|${U.normalizeName(group)}`;
      const nameDup = seenNames.get(nameKey);

      const channel = {
        idx: index++,
        id: `${playlistId}:${index}`,
        title,
        name: title,
        tvgId: pending.tvgId,
        tvgName: pending.tvgName,
        logo: pending.logo,
        group,
        chno: pending.chno ? parseInt(pending.chno, 10) || 0 : 0,
        url: piped.url,
        duration: pending.duration,
        headers: Object.keys(mergedHeaders).length ? mergedHeaders : null,
        isVod: pending.duration > 0,
        dup: dupOf != null,
        dupName: nameDup != null && dupOf == null,
      };

      if (dupOf == null) seenUrls.set(piped.url, channel.id);
      if (nameDup == null) seenNames.set(nameKey, channel.id);

      channels.push(channel);
      groups.add(group);
      pending = null;
      pendingGroup = null;
      headers = null;
    }

    const groupList = [...groups].sort((a, b) => a.localeCompare(b, 'id'));
    const counts = {};
    channels.forEach(c => { counts[c.group] = (counts[c.group] || 0) + 1; });

    return {
      channels,
      groups: groupList,
      counts,
      epgUrl: epgUrls[0] || '',
      epgUrls,
      stats: {
        total: channels.length,
        groups: groupList.length,
        duplicates: channels.filter(c => c.dup).length,
        nameDuplicates: channels.filter(c => c.dupName).length,
        vod: channels.filter(c => c.isVod).length,
      },
    };
  }

  return { parse, isPlaylist, parseAttrs };
})();
window.M3U = M3U;
