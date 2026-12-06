/**
 * theme.js — palet warna & ukuran teks.
 * Nilai disimpan di Store supaya pilihan tetap sama setelah aplikasi ditutup.
 */
const Theme = (() => {
  const LIST = [
    { id: 'aurora',   name: 'Aurora',   note: 'Coral hangat',    c1: '#ff4d6d', c2: '#ff9f45' },
    { id: 'ocean',    name: 'Ocean',    note: 'Biru tenang',     c1: '#35a7ff', c2: '#2fe0c8' },
    { id: 'emerald',  name: 'Emerald',  note: 'Hijau segar',     c1: '#2fd98b', c2: '#a3e635' },
    { id: 'violet',   name: 'Violet',   note: 'Ungu malam',      c1: '#9b6bff', c2: '#ef6bd8' },
    { id: 'sunset',   name: 'Sunset',   note: 'Oranye senja',    c1: '#ff8a3d', c2: '#ffd166' },
    { id: 'graphite', name: 'Graphite', note: 'Netral & kalem',  c1: '#b8c1d6', c2: '#7d879c' },
  ];
  const IDS = new Set(LIST.map(t => t.id));

  const TEXT_SIZES = [
    { id: 'sm', scale: 0.93, label: 'Kecil',        note: 'Lebih banyak konten di layar' },
    { id: 'md', scale: 1.00, label: 'Normal',       note: 'Ukuran bawaan' },
    { id: 'lg', scale: 1.10, label: 'Besar',        note: 'Lebih mudah dibaca dari jauh' },
    { id: 'xl', scale: 1.20, label: 'Sangat besar', note: 'Untuk mata yang butuh teks besar' },
  ];
  const SIZE_IDS = new Set(TEXT_SIZES.map(s => s.id));
  const SIZE_SCALE = Object.fromEntries(TEXT_SIZES.map(s => [s.id, s.scale]));

  const settings = () => (window.Store ? Store.state.settings : {});
  const isTheme = id => IDS.has(id);
  const isSize = id => SIZE_IDS.has(id);

  function currentTheme() {
    const value = settings().theme;
    return isTheme(value) ? value : 'aurora';
  }
  function currentSize() {
    const value = settings().textSize;
    return isSize(value) ? value : 'md';
  }

  function applyTheme(id, { persist = false } = {}) {
    const theme = isTheme(id) ? id : 'aurora';
    document.documentElement.dataset.theme = theme;
    if (persist && window.Store) Store.patchSettings({ theme });
    return theme;
  }

  /** Ukuran teks memakai root font-size; semua ukuran rem ikut menyesuaikan. */
  function applyTextSize(id, { persist = false } = {}) {
    const size = isSize(id) ? id : 'md';
    const px = Math.round(16 * SIZE_SCALE[size]);
    document.documentElement.style.fontSize = `${px}px`;
    if (persist && window.Store) Store.patchSettings({ textSize: size });
    return size;
  }

  function label(id) {
    const item = LIST.find(t => t.id === id);
    return item ? item.name : 'Aurora';
  }
  function sizeLabel(id) {
    const item = TEXT_SIZES.find(s => s.id === id);
    return item ? item.label : 'Normal';
  }

  function init() {
    applyTheme(currentTheme());
    applyTextSize(currentSize());
  }

  // Terapkan seawal mungkin supaya splash tidak berkedip warna lama.
  try { init(); } catch (e) { /* Store belum siap */ }

  return {
    LIST, TEXT_SIZES, init,
    currentTheme, currentSize, applyTheme, applyTextSize,
    label, sizeLabel, isTheme, isSize,
  };
})();
window.Theme = Theme;
