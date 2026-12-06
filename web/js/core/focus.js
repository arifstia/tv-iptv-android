/**
 * focus.js — navigasi spasial untuk remote TV.
 * Fokus ditandai class .is-focused (bukan hanya :focus) supaya tampil konsisten.
 */
const Focus = (() => {
  let scope = null;
  let current = null;
  let stack = [];
  const memory = new WeakMap();   // scope element -> last focused element
  let onChange = null;

  function visible(el) {
    if (!el || el.disabled) return false;
    if (el.getAttribute('aria-hidden') === 'true') return false;
    if (el.closest('[data-focus-skip="true"]')) return false;
    // Cek kotak dulu (murah); getComputedStyle baru dipakai kalau perlu.
    if (!el.getClientRects().length) return false;
    const style = getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  }

  /*
   * Daftar fokus di-cache. Tanpa cache, setiap tekan panah menghitung ulang
   * getComputedStyle + rect untuk SEMUA kartu (ribuan di playlist besar),
   * dan itulah yang membuat navigasi terasa berat di TV.
   * Cache dibuang saat DOM berubah lewat MutationObserver; perubahan class
   * milik Focus sendiri dibuang dengan takeRecords supaya tidak memicu
   * perhitungan ulang tiap kali fokus berpindah.
   */
  let cache = { root: null, list: null };
  let observer = null;

  function watchDom() {
    if (observer || typeof MutationObserver === 'undefined' || !document.body) return;
    observer = new MutationObserver(records => {
      let drop = false;
      for (const r of records) {
        if (r.type !== 'childList' || r.removedNodes.length) { drop = true; break; }
        // Penambahan kartu (grid bertahap): cukup sambungkan ke cache,
        // jangan hitung ulang seluruh daftar fokus.
        if (cache.list) {
          r.addedNodes.forEach(node => {
            if (!node || node.nodeType !== 1) return;
            const list = node.matches && node.matches('[data-focusable="true"]')
              ? [node]
              : Array.from(node.querySelectorAll ? node.querySelectorAll('[data-focusable="true"]') : []);
            for (const el of list) {
              if (!cache.list.includes(el) && visible(el)) cache.list.push(el);
            }
          });
        }
        navMap.clear();
      }
      if (drop) { cache.list = null; navMap.clear(); }
    });
    observer.observe(document.body, {
      childList: true, subtree: true,
      attributes: true, attributeFilter: ['class', 'hidden', 'style', 'aria-hidden'],
    });
  }
  function dropSelfMutations() { if (observer) observer.takeRecords(); }

  function items(root = scope) {
    if (!root) return [];
    if (cache.list && cache.root === root) return cache.list;
    const list = Array.from(root.querySelectorAll('[data-focusable="true"]')).filter(visible);
    cache = { root, list };
    return list;
  }

  function setScope(root, { autoFocus = true, prefer = null } = {}) {
    if (!root) return false;
    watchDom();
    if (scope && current && scope.contains(current)) memory.set(scope, current);
    scope = root;
    const keep = prefer || memory.get(root);
    const list = items(root);
    if (!list.length) { current = null; return false; }
    // Hanya satu elemen yang boleh terlihat fokus. View lama bisa menyimpan
    // kelas is-focused saat disembunyikan; bersihkan dulu supaya tidak
    // muncul dua sorotan ketika view itu dibuka lagi.
    document.querySelectorAll('.is-focused').forEach(el => el.classList.remove('is-focused'));
    current = null;
    return focus(keep && list.includes(keep) ? keep : list[0], { scroll: autoFocus });
  }

  function push(root, opts = {}) {
    stack.push({ scope, current });
    return setScope(root, opts);
  }

  function pop() {
    const saved = stack.pop();
    if (!saved) return false;
    if (scope && current) memory.set(scope, current);
    scope = saved.scope;
    if (saved.current && visible(saved.current)) {
      if (current) current.classList.remove('is-focused');
      current = saved.current;
      current.classList.add('is-focused');
      dropSelfMutations();
      ensureVisible(current);
      return true;
    }
    return setScope(scope);
  }

  function focus(el, { force = false, scroll = true } = {}) {
    if (!el) return false;
    watchDom();
    if (!visible(el)) return false;
    if (current === el && !force) {
      if (scroll) ensureVisible(el);
      return true;
    }
    if (current) current.classList.remove('is-focused');
    current = el;
    el.classList.add('is-focused');
    dropSelfMutations();
    if (scroll) ensureVisible(el);
    if (scope && scope.contains(el)) memory.set(scope, el);
    if (onChange) onChange(el);
    document.dispatchEvent(new CustomEvent('focus:change', { detail: { el } }));
    return true;
  }

  function centerOf(el) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, r };
  }

  /* ---------------------------------------------------------------- peta grid
   * Untuk daftar besar (ratusan/ribuan channel), navigasi spasial dengan
   * getBoundingClientRect untuk semua kartu terlalu mahal di TV. Peta baris
   * dihitung sekali per render, lalu panah cukup lompat per indeks.
   * Posisi baris tidak berubah saat di-scroll, jadi peta tetap valid.
   */
  let navMap = new Map();   // host element -> { cols, index:Map, rowStart:[] }

  function buildNav(host, list) {
    const nodes = list.filter(el => host.contains(el));
    if (nodes.length < 24) return null;
    const rects = nodes.map(el => el.getBoundingClientRect());
    let tol = 0;
    for (const r of rects) { if (r.height) { tol = Math.max(10, r.height * 0.45); break; } }
    if (!tol) tol = 12;

    const rowStart = [];
    let lastTop = null;
    rects.forEach((r, i) => {
      const top = Math.round(r.top);
      if (lastTop === null || Math.abs(top - lastTop) > tol) { rowStart.push(i); lastTop = top; }
    });
    const cols = rowStart.length > 1 ? rowStart[1] : nodes.length;
    const index = new Map();
    nodes.forEach((el, i) => index.set(el, i));
    return { cols, index, rowStart, nodes };
  }

  function navFor(host, list) {
    const cached = navMap.get(host);
    if (cached && cached.size === list.length) return cached.nav;
    const nav = buildNav(host, list);
    navMap.set(host, { size: list.length, nav });
    return nav;
  }

  function moveByGrid(direction, host, list) {
    const nav = navFor(host, list);
    if (!nav) return null;
    const i = nav.index.get(current);
    if (i == null) return null;
    const { cols, rowStart } = nav;

    const rowOf = idx => {
      let lo = 0, hi = rowStart.length - 1, found = 0;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (rowStart[mid] <= idx) { found = mid; lo = mid + 1; } else hi = mid - 1;
      }
      return found;
    };
    const total = nav.nodes.length;
    const row = rowOf(i);
    const col = i - rowStart[row];
    const rowSize = k => (k + 1 < rowStart.length ? rowStart[k + 1] : total) - rowStart[k];

    let target = -1;
    if (direction === 'LEFT') {
      if (col > 0) target = i - 1;
      else return null;                        // tepi kiri: pakai jalur geometri
    } else if (direction === 'RIGHT') {
      if (col < rowSize(row) - 1) target = i + 1;
      else return null;
    } else if (direction === 'UP') {
      if (row > 0) {
        const up = row - 1;
        target = rowStart[up] + Math.min(col, rowSize(up) - 1);
      } else {
        return null;                           // baris pertama: pakai jalur geometri
      }
    } else if (direction === 'DOWN') {
      if (row + 1 < rowStart.length) {
        const down = row + 1;
        target = rowStart[down] + Math.min(col, rowSize(down) - 1);
      } else {
        return null;
      }
    }

    if (target < 0 || target >= nav.nodes.length) return null;
    const el = nav.nodes[target];
    if (!el) return null;
    return focus(el) ? true : null;
  }

  function move(direction) {
    const list = items();
    if (!list.length) return false;
    if (!current || !visible(current) || !list.includes(current)) {
      return focus(list[0]);
    }

    // Daftar besar di dalam grid: lompat per indeks (murah & presisi).
    const host = current.closest('[data-grid-host]');
    if (host && list.length > 180) {
      const res = moveByGrid(direction, host, list);
      if (res !== null) return res;
    }

    const c = centerOf(current);
    let best = null;
    let bestScore = Infinity;

    for (const el of list) {
      if (el === current) continue;
      const n = centerOf(el);
      const dx = n.x - c.x;
      const dy = n.y - c.y;

      const primary = direction === 'LEFT' ? -dx
        : direction === 'RIGHT' ? dx
        : direction === 'UP' ? -dy
        : dy;
      if (primary < 2) continue;

      const cross = (direction === 'LEFT' || direction === 'RIGHT') ? Math.abs(dy) : Math.abs(dx);
      // Utamakan yang sejajar; hukuman besar kalau sudutnya terlalu melebar.
      const skew = cross / (primary + 1);
      let score = primary + cross * 2.4;
      if (skew > 1.6) score += 900;
      if (skew > 4) score += 5000;
      if (score < bestScore) { bestScore = score; best = el; }
    }

    if (!best) return false;
    return focus(best);
  }

  function ensureVisible(el) {
    let p = el.parentElement;
    while (p && p !== document.body) {
      const st = getComputedStyle(p);
      const canY = /(auto|scroll)/.test(st.overflowY) && p.scrollHeight > p.clientHeight + 2;
      const canX = /(auto|scroll)/.test(st.overflowX) && p.scrollWidth > p.clientWidth + 2;
      if (canY || canX) {
        const er = el.getBoundingClientRect();
        const pr = p.getBoundingClientRect();
        const padTop = parseFloat(st.scrollPaddingTop) || 12;
        if (canY) {
          if (er.top < pr.top + padTop) p.scrollTop -= (pr.top + padTop - er.top);
          else if (er.bottom > pr.bottom - padTop) p.scrollTop += (er.bottom - pr.bottom + padTop);
        }
        if (canX) {
          if (er.left < pr.left + 12) p.scrollLeft -= (pr.left + 12 - er.left);
          else if (er.right > pr.right - 12) p.scrollLeft += (er.right - pr.right + 12);
        }
      }
      p = p.parentElement;
    }
  }

  function activate() {
    if (!current) return false;
    const el = current;
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
    return true;
  }

  function focusFirst(root) {
    const list = items(root);
    return list.length ? focus(list[0]) : false;
  }

  function invalidate() { cache.list = null; navMap.clear(); }

  function getCurrent() { return current; }
  function getScope() { return scope; }
  function clear() {
    if (current) current.classList.remove('is-focused');
    current = null;
    scope = null;
    stack = [];
  }
  function detach() {
    if (current) current.classList.remove('is-focused');
    current = null;
  }
  function setOnChange(fn) { onChange = fn; }
  function refresh() {
    invalidate();
    const list = items();
    if (!list.length) { detach(); return; }
    if (!current || !list.includes(current)) focus(list[0]);
  }

  return {
    setScope, push, pop, focus, move, activate, refresh, clear, detach,
    focusFirst, getCurrent, getScope, ensureVisible, setOnChange, invalidate,
  };
})();
window.Focus = Focus;
