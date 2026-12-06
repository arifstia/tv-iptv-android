/**
 * ui.js — toast, modal, konfirmasi, prompt teks (pakai IME TV), dan dialog pilihan.
 * Semua dialog memakai Focus.push/pop supaya remote tetap terkendali.
 */
const UI = (() => {
  let layer = null;
  let active = null;       // { resolve, root, onClose, prevSuspended }
  const queue = [];

  function init() {
    layer = document.createElement('div');
    layer.className = 'modal-layer hidden';
    layer.id = 'modal-layer';
    layer.innerHTML = '<div class="modal-backdrop"></div><div class="modal-host" id="modal-host"></div>';
    document.body.appendChild(layer);

    const toastHost = document.createElement('div');
    toastHost.className = 'toast-host';
    toastHost.id = 'toast-host';
    document.body.appendChild(toastHost);

    Keys.on(payload => {
      if (!active) return false;
      const action = payload.action;
      if (action === 'BACK') { close(null); return true; }

      // Navigasi keluar/masuk kolom teks: panah tidak boleh "hilang" di input.
      const modal = active.root;
      const focused = Focus.getCurrent();
      const field = modal.querySelector('input, textarea, select');
      const buttons = Array.from(modal.querySelectorAll('[data-action-index], [data-choice]'));
      if (field && action === 'DOWN' && focused === field) {
        const target = buttons.find(b => b.classList.contains('btn-primary')) || buttons[0];
        if (target) { Focus.focus(target, { scroll: false }); return true; }
      }
      if (field && action === 'UP' && focused !== field && buttons.includes(focused)) {
        Focus.focus(field, { scroll: false });
        setTimeout(() => { try { field.focus(); } catch (e) { /* ignore */ } }, 60);
        return true;
      }
      if (field && action === 'DOWN' && buttons.includes(focused)) {
        Focus.focus(field, { scroll: false });
        setTimeout(() => { try { field.focus(); } catch (e) { /* ignore */ } }, 60);
        return true;
      }
      if (field && action === 'UP' && focused === field) {
        const target = buttons.find(b => b.classList.contains('btn-primary')) || buttons[0];
        if (target) { Focus.focus(target, { scroll: false }); return true; }
      }
      return false;
    });
  }

  function toast(message, { type = 'info', ms = 2600 } = {}) {
    const host = document.getElementById('toast-host');
    if (!host) return;
    const node = document.createElement('div');
    node.className = `toast toast-${type}`;
    node.innerHTML = `<span class="toast-dot"></span><span>${U.escapeHtml(message)}</span>`;
    host.appendChild(node);
    requestAnimationFrame(() => node.classList.add('show'));
    setTimeout(() => {
      node.classList.remove('show');
      setTimeout(() => node.remove(), 260);
    }, ms);
  }

  function open({ title = '', subtitle = '', html = '', actions = [], width = '560px', onMount = null, input = null, dismissible = true }) {
    return new Promise(resolve => {
      const run = () => {
        layer.classList.remove('hidden');
        const host = document.getElementById('modal-host');
        const actionHtml = actions.map((a, i) => `
          <button class="btn ${a.primary ? 'btn-primary' : ''} ${a.danger ? 'btn-danger' : ''}"
            data-focusable="true" data-action-index="${i}">${U.escapeHtml(a.label)}</button>`).join('');
        host.innerHTML = `
          <div class="modal" role="dialog" aria-modal="true" style="width:min(${width},92vw)">
            ${title ? `<div class="modal-head"><h2>${U.escapeHtml(title)}</h2>${subtitle ? `<p>${U.escapeHtml(subtitle)}</p>` : ''}</div>` : ''}
            <div class="modal-body">${html}</div>
            ${actions.length ? `<div class="modal-actions">${actionHtml}</div>` : ''}
          </div>`;

        const modal = host.firstElementChild;
        const prevScope = Focus.getScope();
        Focus.push(modal, { autoFocus: false });

        const buttons = Array.from(modal.querySelectorAll('[data-action-index]'));
        const finish = value => {
          if (!active) return;
          active = null;
          layer.classList.add('hidden');
          host.innerHTML = '';
          Focus.pop();
          if (prevScope && document.contains(prevScope)) Focus.setScope(prevScope, { autoFocus: false });
          resolve(value);
          document.dispatchEvent(new CustomEvent('ui:closed'));
        };

        const field = modal.querySelector('input, textarea, select');
        if (field) {
          field.setAttribute('data-focusable', 'true');
          field.setAttribute('data-tv-input', 'true');
          // Jangan auto-fokus ke input: IME TV akan muncul dan menghabisi tombol OK.
          // Fokus ke tombol primer; user tekan BAWAH untuk masuk ke input.
          const primaryBtn = buttons.find(b => b.classList.contains('btn-primary')) || buttons[0];
          if (primaryBtn) Focus.focus(primaryBtn, { scroll: false });
          const doFinish = () => {
            // Lepaskan native focus dari input dulu supaya keyboard TV tutup
            // sebelum dialog ditutup dan langkah berikutnya dibuka.
            try { field.blur(); } catch (e) { /* ignore */ }
            const primary = actions.findIndex(a => a.primary);
            const value = readValue(modal, input);
            finish({ action: primary >= 0 ? actions[primary].value : (actions[0] && actions[0].value), value });
          };
          field.addEventListener('keydown', ev => {
            if (ev.key === 'Enter' || ev.keyCode === 13) {
              ev.preventDefault();
              ev.stopPropagation();
              doFinish();
            }
          });
          field.addEventListener('keypress', ev => {
            if (ev.key === 'Enter' || ev.keyCode === 13) {
              ev.preventDefault();
              ev.stopPropagation();
              doFinish();
            }
          });
          field.addEventListener('keyup', ev => {
            if (ev.key === 'Enter' || ev.keyCode === 13) {
              ev.preventDefault();
              ev.stopPropagation();
              doFinish();
            }
          });
        } else {
          const first = buttons.find(b => b.classList.contains('btn-primary')) || buttons[0];
          if (first) Focus.focus(first, { scroll: false });
        }

        buttons.forEach((btn, i) => {
          const runAction = () => {
            const action = actions[i];
            const value = readValue(modal, input);
            finish({ action: action.value, value });
          };
          btn.addEventListener('click', () => {
            try { field.blur(); } catch (e) { /* ignore */ }
            runAction();
          });
          btn.addEventListener('keydown', ev => {
            if (ev.key === 'Enter' || ev.keyCode === 13) {
              ev.preventDefault();
              ev.stopPropagation();
              try { field.blur(); } catch (e) { /* ignore */ }
              runAction();
            }
          });
        });

        // Fallback: OK/Enter dari remote apa pun di dalam modal memicu tombol primer.
        modal.addEventListener('keydown', ev => {
          if ((ev.key === 'Enter' || ev.keyCode === 13) && active) {
            const primary = actions.findIndex(a => a.primary);
            const action = primary >= 0 ? actions[primary] : actions[0];
            if (action) {
              ev.preventDefault();
              ev.stopPropagation();
              const value = readValue(modal, input);
              finish({ action: action.value, value });
            }
          }
        });
        modal.addEventListener('keyup', ev => {
          if ((ev.key === 'Enter' || ev.keyCode === 13) && active) {
            const primary = actions.findIndex(a => a.primary);
            const action = primary >= 0 ? actions[primary] : actions[0];
            if (action) {
              const value = readValue(modal, input);
              finish({ action: action.value, value });
            }
          }
        });

        modal.querySelectorAll('[data-choice]').forEach(btn => {
          btn.addEventListener('click', () => finish({ action: 'choice', value: +btn.dataset.choice }));
        });

        const backdrop = layer.querySelector('.modal-backdrop');
        if (backdrop) backdrop.onclick = () => { if (dismissible) close(null); };

        active = { resolve: finish, root: modal, input };
        if (onMount) onMount(modal);
      };

      if (active) queue.push(run);
      else run();
    });
  }

  function readValue(modal, input) {
    if (!modal) return null;
    const field = modal.querySelector('input, textarea, select');
    if (!field) return null;
    if (input && input.transform) return input.transform(field.value);
    return field.value;
  }

  function close(value) {
    if (!active) return;
    active.resolve(value);
    const next = queue.shift();
    if (next) setTimeout(next, 40);
  }

  function confirm({ title = 'Konfirmasi', message = '', okText = 'Ya', cancelText = 'Batal', danger = false, extra = null }) {
    return open({
      title,
      html: `<p class="modal-text">${U.escapeHtml(message)}</p>${extra ? `<div class="modal-extra">${extra}</div>` : ''}`,
      actions: [
        { label: cancelText, value: false },
        { label: okText, value: true, primary: !danger, danger },
      ],
      width: '520px',
    }).then(res => !!(res && res.action));
  }

  function prompt({ title = 'Input', subtitle = '', label = '', value = '', placeholder = '', type = 'text', okText = 'Simpan', password = false, hint = '' }) {
    return open({
      title,
      subtitle,
      html: `
        ${label ? `<label class="field-label">${U.escapeHtml(label)}</label>` : ''}
        <input class="field-input" type="${password ? 'password' : type}" value="${U.escapeHtml(value)}"
          placeholder="${U.escapeHtml(placeholder)}" ${type === 'number' || password ? 'inputmode="numeric"' : ''} />
        ${hint ? `<p class="field-hint">${U.escapeHtml(hint)}</p>` : ''}`,
      actions: [
        { label: 'Batal', value: null },
        { label: okText, value: 'ok', primary: true },
      ],
      width: '560px',
    }).then(res => (res && res.action === 'ok' ? String(res.value == null ? '' : res.value) : null));
  }

  function choice({ title = 'Pilih', subtitle = '', items = [], width = '520px' }) {
    const html = `<div class="choice-list">${items.map((it, i) => `
      <button class="choice-item" data-focusable="true" data-choice="${i}">
        <span class="choice-label">${U.escapeHtml(it.label)}</span>
        ${it.note ? `<span class="choice-note">${U.escapeHtml(it.note)}</span>` : ''}
      </button>`).join('')}</div>`;
    return open({ title, subtitle, html, width, actions: [{ label: 'Tutup', value: null }] })
      .then(res => (res && res.action === 'choice' && items[res.value] ? items[res.value].value : null));
  }

  function busy(text = 'Memproses…') {
    const node = document.createElement('div');
    node.className = 'busy-layer';
    node.innerHTML = `<div class="busy-box"><div class="spinner"></div><div>${U.escapeHtml(text)}</div></div>`;
    document.body.appendChild(node);
    return () => node.remove();
  }

  function isOpen() { return !!active; }

  return { init, toast, open, confirm, prompt, close, choice, busy, isOpen };
})();
window.UI = UI;
