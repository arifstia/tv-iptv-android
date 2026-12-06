/**
 * net.js — XHR dengan timeout, abort, dan pesan error yang bisa dibaca manusia.
 * Widget Tizen memakai <access origin="*"> sehingga lintas-origin diizinkan.
 */
const Net = (() => {
  let active = new Set();

  function request(url, { timeout = 45000, responseType = 'text', onProgress = null, headers = null } = {}) {
    return new Promise((resolve, reject) => {
      if (!U.isHttp(url)) { reject(new Error('URL tidak valid (harus http/https)')); return; }
      const xhr = new XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.timeout = timeout;
      xhr.responseType = responseType;
      if (headers) {
        Object.keys(headers).forEach(k => {
          try { xhr.setRequestHeader(k, headers[k]); } catch (e) { /* header ditolak */ }
        });
      }
      active.add(xhr);

      if (onProgress && xhr.upload == null) {
        xhr.onprogress = ev => {
          onProgress({ loaded: ev.loaded, total: ev.lengthComputable ? ev.total : 0 });
        };
      }
      xhr.onload = () => {
        active.delete(xhr);
        if (xhr.status >= 200 && xhr.status < 300 || (xhr.status === 0 && xhr.response)) {
          resolve({ data: xhr.response, status: xhr.status, url: xhr.responseURL || url });
        } else {
          reject(new Error(httpMessage(xhr.status)));
        }
      };
      xhr.onerror = () => { active.delete(xhr); reject(new Error('Gagal terhubung ke server')); };
      xhr.ontimeout = () => { active.delete(xhr); reject(new Error('Waktu habis — server tidak merespons')); };
      xhr.onabort = () => { active.delete(xhr); reject(new Error('Dibatalkan')); };

      try { xhr.send(); } catch (e) {
        active.delete(xhr);
        reject(new Error('Permintaan gagal dikirim'));
      }
    });
  }

  function httpMessage(status) {
    if (status === 401) return 'HTTP 401 — butuh login/kredensial';
    if (status === 403) return 'HTTP 403 — akses ditolak server';
    if (status === 404) return 'HTTP 404 — alamat tidak ditemukan';
    if (status === 429) return 'HTTP 429 — terlalu banyak permintaan';
    if (status >= 500) return `HTTP ${status} — server bermasalah`;
    return `HTTP ${status}`;
  }

  const text = (url, opts) => request(url, { ...opts, responseType: 'text' })
    .then(r => ({ ...r, text: typeof r.data === 'string' ? r.data : '' }));

  /** GET lalu parse JSON; pesan error jelas bila server membalas HTML/teks. */
  const json = (url, opts) => request(url, { ...opts, responseType: 'text' }).then(r => {
    const raw = typeof r.data === 'string' ? r.data.replace(/^\uFEFF/, '').trim() : '';
    if (!raw) return null;
    try { return JSON.parse(raw); }
    catch (e) { throw new Error('Respons server bukan JSON — periksa alamat server dan port'); }
  });

  async function probe(url, timeout = 15000) {
    const started = Date.now();
    const res = await text(url, { timeout });
    return { ok: true, ms: Date.now() - started, bytes: res.text.length, status: res.status };
  }

  function abortAll() {
    active.forEach(xhr => { try { xhr.abort(); } catch (e) { /* ignore */ } });
    active.clear();
  }

  return { request, text, json, probe, abortAll };
})();
window.Net = Net;
