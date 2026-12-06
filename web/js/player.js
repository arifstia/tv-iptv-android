/**
 * player.js — pemutar video IPTV.
 * TV Samsung: AVPlay (mendukung HLS/TS/RTSP, hardware decoding).
 * Browser: fallback <video> seadanya untuk uji UI.
 *
 * Fitur: nomor channel (remote 0–9), panel jadwal EPG, pilihan audio/subtitle,
 * profil buffering, dan resume film/series.
 *
 * Catatan jujur: AVPlay bisa menerima User-Agent kustom (setStreamingProperty),
 * tetapi TIDAK bisa Referer/header lain. Channel yang mewajibkan Referer
 * khusus tidak bisa diputar di TV ini.
 */
const Player = (() => {
  const root = () => document.getElementById('player');
  const $ = sel => root().querySelector(sel);

  let backend = null;
  let current = null;
  let list = [];            // konteks daftar untuk zapping
  let listIndex = -1;
  let active = false;
  let overlayTimer = null;
  let hideTimer = null;
  let retryCount = 0;
  let starting = false;
  let lastTick = 0;
  let progressMark = 0;
  let playGen = 0;          // penanda sesi putar; callback sesi lama diabaikan
  let volume = Store.state.settings.volume;
  let muted = !!Store.state.settings.muted;
  const REFS = {};

  // panel samping & input nomor
  let epgOpen = false;
  let epgBrowse = null;     // channel yang jadwalnya sedang dilihat
  let trkOpen = false;
  let numBuf = '';
  let numTimer = null;
  let subsOn = false;
  let textSel = -1;
  let audioSel = -1;
  let userPicked = false;
  let subTimer = null;
  let lastTuning = [];
  let clockTimer = null;
  let infoTimer = null;

  // ------------------------------------------------------------- profil buffer
  // play/resume dalam detik; 0 = pakai bawaan TV (±10 dtk). Minimum aman ±4 dtk.
  const BUFFER_PROFILES = {
    fast:   { label: 'Cepat',  note: 'Mulai lebih cepat; rawan tersendat di koneksi lemah', play: 4,  resume: 6,  timeout: 15, prepareMs: 15000 },
    normal: { label: 'Normal', note: 'Bawaan TV, seimbang',                                  play: 0,  resume: 0,  timeout: 20, prepareMs: 22000 },
    stable: { label: 'Stabil', note: 'Buffer besar; lebih lama mulai tapi minim tersendat',  play: 12, resume: 18, timeout: 40, prepareMs: 40000 },
  };
  const QUALITIES = {
    lowest:  { label: 'Terendah',  value: 'LOWEST',  note: 'Mulai cepat lalu naik sendiri; hemat kuota' },
    average: { label: 'Otomatis',  value: 'AVERAGE', note: 'Bawaan TV' },
    highest: { label: 'Tertinggi', value: 'HIGHEST', note: 'Langsung kualitas terbaik; butuh koneksi kuat' },
  };

  // ------------------------------------------------------------------ bahasa
  // [kunci, nama, kode-kode yang dikenal (ISO 639-1/2)]
  const LANGS = [
    ['id', 'Indonesia', ['id', 'ind', 'in']], ['en', 'English', ['en', 'eng']],
    ['ja', 'Jepang', ['ja', 'jpn']], ['ko', 'Korea', ['ko', 'kor']],
    ['zh', 'Mandarin', ['zh', 'zho', 'chi', 'cmn']], ['ar', 'Arab', ['ar', 'ara']],
    ['hi', 'Hindi', ['hi', 'hin']], ['ms', 'Melayu', ['ms', 'msa', 'may']],
    ['th', 'Thai', ['th', 'tha']], ['es', 'Spanyol', ['es', 'spa']],
    ['fr', 'Prancis', ['fr', 'fra', 'fre']], ['de', 'Jerman', ['de', 'deu', 'ger']],
    ['pt', 'Portugis', ['pt', 'por']], ['ru', 'Rusia', ['ru', 'rus']],
    ['tr', 'Turki', ['tr', 'tur']], ['it', 'Italia', ['it', 'ita']],
    ['nl', 'Belanda', ['nl', 'nld', 'dut']], ['vi', 'Vietnam', ['vi', 'vie']],
    ['tl', 'Filipino', ['tl', 'fil', 'tgl']],
  ];

  function langKey(code) {
    const c = String(code || '').toLowerCase().trim().split(/[-_]/)[0];
    if (!c || c === 'und' || c === 'unk' || c === 'mis' || c === 'zxx') return '';
    const hit = LANGS.find(l => l[2].includes(c));
    return hit ? hit[0] : c;
  }
  function langName(code) {
    const key = langKey(code);
    if (!key) return '';
    const hit = LANGS.find(l => l[0] === key);
    return hit ? hit[1] : key.toUpperCase();
  }

  /** Baca satu field dari extra_info AVPlay (string JSON, kadang JSON longgar). */
  function kv(extra, key) {
    if (extra == null) return '';
    if (typeof extra === 'object') return extra[key] != null ? String(extra[key]) : '';
    const text = String(extra);
    try {
      const obj = JSON.parse(text);
      if (obj && obj[key] != null) return String(obj[key]);
    } catch (e) { /* lanjut ke regex */ }
    const m = new RegExp(`"?${key}"?\\s*[:=]\\s*"?([^",}]*)`, 'i').exec(text);
    return m ? m[1].trim() : '';
  }

  // ---------------------------------------------------------------- backends
  function AvBackend() {
    const av = webapis.avplay;
    let listener = {};

    /** Setiap pengaturan dicoba sendiri-sendiri: model TV lama boleh menolak sebagian. */
    function tune({ userAgent, profile, quality }) {
      const applied = [];
      const attempt = (label, fn) => {
        try { fn(); applied.push(label); }
        catch (e) { console.warn('[Player] pengaturan ditolak TV:', label, e && e.message); }
      };
      if (userAgent) attempt('USER_AGENT', () => av.setStreamingProperty('USER_AGENT', userAgent));
      attempt(`STARTBITRATE=${quality}`, () => av.setStreamingProperty('ADAPTIVE_INFO', `STARTBITRATE=${quality}`));
      if (profile.play) {
        attempt(`buffer ${profile.play}/${profile.resume}s`, () => {
          av.setBufferingParam('PLAYER_BUFFER_FOR_PLAY', 'PLAYER_BUFFER_SIZE_IN_SECOND', profile.play);
          av.setBufferingParam('PLAYER_BUFFER_FOR_RESUME', 'PLAYER_BUFFER_SIZE_IN_SECOND', profile.resume);
        });
      }
      attempt(`timeout ${profile.timeout}s`, () => av.setTimeoutForBuffering(profile.timeout));
      return applied;
    }

    return {
      name: 'AVPlay',
      open(url, opts = {}) {
        av.open(url);
        av.setDisplayRect(0, 0, window.innerWidth, window.innerHeight);
        av.setListener({
          onbufferingstart: () => listener.onbuffering && listener.onbuffering(true),
          onbufferingprogress: pct => listener.onprogress && listener.onprogress(pct),
          onbufferingcomplete: () => listener.onbuffering && listener.onbuffering(false),
          oncurrentplaytime: ms => listener.ontime && listener.ontime(ms / 1000),
          onstreamcompleted: () => listener.onended && listener.onended(),
          onerror: (code, msg) => listener.onerror && listener.onerror(code, msg),
          onevent: (type, data) => listener.onevent && listener.onevent(type, data),
          onsubtitlechange: (duration, text) => listener.onsubtitle && listener.onsubtitle(duration, text),
        });
        // Harus setelah open() dan sebelum prepare() (state IDLE).
        lastTuning = tune({
          userAgent: opts.userAgent || '',
          profile: opts.profile || BUFFER_PROFILES.normal,
          quality: opts.quality || 'AVERAGE',
        });
      },
      prepare: (timeoutMs = 22000) => new Promise((resolve, reject) => {
        let settled = false;
        const done = fn => value => { if (settled) return; settled = true; clearTimeout(timer); fn(value); };
        // Jangan biarkan prepareAsync menggantung tanpa batas.
        const timer = setTimeout(() => done(reject)(new Error('Server tidak merespons (prepare timeout)')), timeoutMs);
        try {
          av.prepareAsync(done(resolve), err => done(reject)(
            new Error(`Prepare gagal (${err && err.code ? err.code : '?'})`)
          ));
        } catch (e) { done(reject)(e); }
      }),
      play: () => av.play(),
      pause: () => av.pause(),
      stop: () => { try { av.stop(); } catch (e) { /* ignore */ } },
      close: () => {
        try { av.stop(); } catch (e) { /* ignore */ }
        try { av.close(); } catch (e) { /* ignore */ }
      },
      seek: sec => { try { av.seekTo(Math.max(0, Math.round(sec * 1000))); } catch (e) { /* ignore */ } },
      time: () => { try { return av.getCurrentTime() / 1000; } catch (e) { return 0; } },
      duration: () => { try { return av.getDuration() / 1000; } catch (e) { return 0; } },
      state: () => { try { return av.getState(); } catch (e) { return 'IDLE'; } },
      aspect(mode) {
        try {
          const map = {
            fit: 'PLAYER_DISPLAY_MODE_LETTER_BOX',
            fill: 'PLAYER_DISPLAY_MODE_CROPPED_FULL',
            '16:9': 'PLAYER_DISPLAY_MODE_LETTER_BOX',
            '4:3': 'PLAYER_DISPLAY_MODE_LETTER_BOX',
          };
          av.setDisplayMethod(map[mode] || 'PLAYER_DISPLAY_MODE_LETTER_BOX');
        } catch (e) { /* ignore */ }
      },
      /** Daftar trek audio & teks. Hanya valid saat state READY/PLAYING/PAUSED. */
      tracks() {
        const out = { supported: true, audio: [], text: [], currentAudio: -1 };
        try {
          const all = av.getTotalTrackInfo() || [];
          all.forEach(t => {
            if (!t) return;
            const lang = kv(t.extra_info, 'track_lang') || kv(t.extra_info, 'language');
            const entry = { index: Number(t.index), lang: langKey(lang), name: langName(lang) };
            if (t.type === 'AUDIO') {
              entry.codec = kv(t.extra_info, 'fourCC');
              entry.channels = kv(t.extra_info, 'channels');
              out.audio.push(entry);
            } else if (t.type === 'TEXT') {
              out.text.push(entry);
            }
          });
          const cur = (av.getCurrentStreamInfo() || []).find(c => c && c.type === 'AUDIO');
          if (cur) out.currentAudio = Number(cur.index);
        } catch (e) { console.warn('[Player] gagal membaca trek:', e && e.message); }
        return out;
      },
      selectTrack(type, index) {
        try { av.setSelectTrack(type, index); return true; }
        catch (e) { console.warn('[Player] gagal pilih trek:', type, index, e && e.message); return false; }
      },
      setSubtitles(on) { try { av.setSilentSubtitle(!on); } catch (e) { /* ignore */ } },
      streamInfo() {
        const out = { backend: 'AVPlay', width: '', height: '', fps: '', bitrate: '', buffer: '', dropped: '', codec: '' };
        try {
          const all = av.getCurrentStreamInfo() || [];
          const video = all.find(t => t && t.type === 'VIDEO');
          if (video) {
            const extra = video.extra_info;
            out.width = kv(extra, 'width');
            out.height = kv(extra, 'height');
            out.fps = kv(extra, 'framerate') || kv(extra, 'frame_rate') || kv(extra, 'fps');
            out.bitrate = kv(extra, 'bitrate');
            out.codec = kv(extra, 'fourCC') || kv(extra, 'codec');
          }
          // Sebagian model TV menyediakan rentang buffer; kalau tidak ada, biarkan kosong.
          if (typeof av.getBufferedTimeRange === 'function') {
            const range = av.getBufferedTimeRange();
            if (range) {
              const end = Number(range.end != null ? range.end : range.endTime);
              const cur = Number(av.getCurrentTime ? av.getCurrentTime() : 0) / 1000;
              if (isFinite(end)) out.buffer = Math.max(0, end - cur).toFixed(1);
            }
          }
        } catch (e) { /* info hanya pelengkap */ }
        return out;
      },
      on(fn, cb) { listener['on' + fn] = cb; },
    };
  }

  function Html5Backend() {
    let video = null;
    let listener = {};
    let lastQuality = null;
    let lastQualityAt = 0;
    return {
      name: 'HTML5',
      open(url) {
        video = document.createElement('video');
        video.className = 'player-video-el';
        video.playsInline = true;
        video.preload = 'auto';
        video.src = url;
        document.getElementById('player-stage').appendChild(video);
        video.addEventListener('waiting', () => listener.onbuffering && listener.onbuffering(true));
        video.addEventListener('playing', () => listener.onbuffering && listener.onbuffering(false));
        video.addEventListener('timeupdate', () => listener.ontime && listener.ontime(video.currentTime));
        video.addEventListener('ended', () => listener.onended && listener.onended());
        video.addEventListener('error', () => {
          const code = video.error ? video.error.code : 0;
          const text = video.error && video.error.message ? video.error.message : 'Video tidak bisa diputar';
          listener.onerror && listener.onerror(code, text);
        });
      },
      prepare: () => Promise.resolve(),
      play: () => video.play(),
      pause: () => video.pause(),
      stop: () => { try { video.pause(); } catch (e) { /* ignore */ } },
      close: () => { try { video.pause(); video.removeAttribute('src'); video.load(); video.remove(); } catch (e) { /* ignore */ } },
      seek: sec => { try { video.currentTime = Math.max(0, sec); } catch (e) { /* ignore */ } },
      time: () => (video ? video.currentTime : 0),
      duration: () => (video && isFinite(video.duration) ? video.duration : 0),
      state: () => (video ? (video.paused ? 'PAUSED' : 'PLAYING') : 'IDLE'),
      aspect(mode) {
        if (!video) return;
        video.style.objectFit = mode === 'fill' ? 'cover' : 'contain';
      },
      tracks: () => ({ supported: false, audio: [], text: [], currentAudio: -1 }),
      selectTrack: () => false,
      setSubtitles() { /* tidak ada trek teks di mode browser */ },
      streamInfo() {
        const out = { backend: 'HTML5', width: '', height: '', fps: '', bitrate: '', buffer: '', dropped: '', codec: '' };
        if (!video) return out;
        out.width = video.videoWidth || '';
        out.height = video.videoHeight || '';
        try {
          if (typeof video.getVideoPlaybackQuality === 'function') {
            const q = video.getVideoPlaybackQuality();
            out.dropped = q.droppedVideoFrames;
            const now = performance.now();
            if (lastQuality && now - lastQualityAt > 500) {
              const frames = q.totalVideoFrames - lastQuality.totalVideoFrames;
              const seconds = (now - lastQualityAt) / 1000;
              if (frames >= 0 && seconds > 0) out.fps = Math.round(frames / seconds);
            }
            lastQuality = q;
            lastQualityAt = now;
          }
          const b = video.buffered;
          const t = video.currentTime;
          let ahead = 0;
          for (let i = 0; i < b.length; i++) {
            if (b.start(i) <= t + 0.3 && b.end(i) >= t) ahead = Math.max(ahead, b.end(i) - t);
          }
          if (ahead > 0) out.buffer = ahead.toFixed(1);
        } catch (e) { /* ignore */ }
        return out;
      },
      on(fn, cb) { listener['on' + fn] = cb; },
    };
  }

  /**
   * AndroidBackend — video diputar native oleh ExoPlayer (lihat MainActivity.java).
   * WebView hanya menggambar overlay kontrol, jadi tampilan tetap sama dengan TV.
   */
  function AndroidBackend() {
    const bridge = window.AndroidPlayer;
    let listener = {};
    let state = 'IDLE';
    let posMs = 0;
    let durMs = 0;
    let readyResolve = null;
    let readyReject = null;
    let readyTimer = null;

    window.AndroidPlayerEvents = {
      ready() {
        state = 'READY';
        clearTimeout(readyTimer);
        const fn = readyResolve;
        readyResolve = null; readyReject = null;
        if (fn) fn();
        if (listener.onbuffering) listener.onbuffering(false);
      },
      time(pos, dur, st) {
        posMs = Math.max(0, Number(pos) || 0) * 1000;
        durMs = Math.max(0, Number(dur) || 0) * 1000;
        if (st) state = st;
        if (listener.ontime) listener.ontime(posMs / 1000);
      },
      buffering(on) {
        if (on) state = 'BUFFERING';
        else if (state === 'BUFFERING') state = 'READY';
        if (listener.onbuffering) listener.onbuffering(!!on);
      },
      error(code, message) {
        clearTimeout(readyTimer);
        const reject = readyReject;
        readyResolve = null; readyReject = null;
        state = 'IDLE';
        if (reject) reject(new Error(message || 'Stream tidak bisa diputar'));
        else if (listener.onerror) listener.onerror(code, message);
      },
      ended() { if (listener.onended) listener.onended(); },
      videoSize() { /* ukuran dibaca lewat streamInfo() */ },
    };

    return {
      name: 'ExoPlayer',
      open(url) {
        state = 'BUFFERING';
        posMs = 0; durMs = 0;
        const headers = (current && current.headers) || {};
        bridge.play(url, JSON.stringify(headers));
      },
      prepare(timeoutMs = 22000) {
        return new Promise((resolve, reject) => {
          if (state === 'READY' || state === 'PLAYING' || state === 'PAUSED') { resolve(); return; }
          readyResolve = resolve;
          readyReject = reject;
          clearTimeout(readyTimer);
          readyTimer = setTimeout(() => {
            const fn = readyReject;
            readyResolve = null; readyReject = null;
            if (fn) fn(new Error('Server tidak merespons (prepare timeout)'));
          }, timeoutMs);
        });
      },
      play: () => bridge.resume(),
      pause: () => bridge.pause(),
      stop: () => { try { bridge.stop(); } catch (e) { /* ignore */ } },
      close: () => { try { bridge.stop(); } catch (e) { /* ignore */ } },
      seek: sec => { try { bridge.seek(Math.max(0, sec)); } catch (e) { /* ignore */ } },
      time: () => posMs / 1000,
      duration: () => durMs / 1000,
      state: () => state,
      aspect: mode => { try { bridge.setAspect(mode); } catch (e) { /* ignore */ } },
      tracks() {
        try { return JSON.parse(bridge.tracks() || '{}'); }
        catch (e) { return { supported: false, audio: [], text: [], currentAudio: -1 }; }
      },
      selectTrack(type, index) {
        try { return !!bridge.selectTrack(type, index); } catch (e) { return false; }
      },
      setSubtitles(on) { try { bridge.setSubtitles(!!on); } catch (e) { /* ignore */ } },
      setVolume(v, isMuted) {
        try { bridge.setVolume(v); bridge.setMuted(!!isMuted); } catch (e) { /* ignore */ }
      },
      streamInfo() {
        try {
          const info = JSON.parse(bridge.streamInfo() || '{}');
          return {
            backend: 'ExoPlayer',
            width: info.width || '', height: info.height || '',
            fps: info.fps || '', bitrate: info.bitrate || '',
            buffer: info.buffer || '',
            dropped: info.dropped != null ? info.dropped : '',
            codec: info.codec || '',
          };
        } catch (e) {
          return { backend: 'ExoPlayer', width: '', height: '', fps: '', bitrate: '', buffer: '', dropped: '', codec: '' };
        }
      },
      on(fn, cb) { listener['on' + fn] = cb; },
    };
  }

  function createBackend() {
    if (window.AndroidPlayer) return AndroidBackend();
    if (typeof webapis !== 'undefined' && webapis.avplay) return AvBackend();
    return Html5Backend();
  }

  // ------------------------------------------------------------------- boot
  function init() {
    REFS.stage = $('#player-stage');
    REFS.loading = $('#player-loading');
    REFS.err = $('#player-error');
    REFS.errMsg = $('#player-error-message');
    REFS.info = $('#player-info');
    REFS.controls = $('#player-controls');
    REFS.title = $('#pi-title');
    REFS.chno = $('#pi-number');
    REFS.logo = $('#pi-logo');
    REFS.now = $('#pi-now');
    REFS.next = $('#pi-next');
    REFS.bar = $('#pi-progress-bar');
    REFS.clock = $('#pi-clock');
    REFS.topClock = $('#player-clock');
    REFS.streamInfo = $('#stream-info');
    REFS.quality = $('#pi-quality');
    REFS.zap = $('#zap-overlay');
    REFS.zapList = $('#zap-list');
    REFS.vol = $('#volume-indicator');
    REFS.epg = $('#epg-panel');
    REFS.trk = $('#track-panel');
    REFS.sub = $('#subtitle-layer');
    REFS.num = document.getElementById('chno-entry');

    root().addEventListener('click', onClick);
    // Layar sentuh: tap di area kosong untuk memunculkan / menyembunyikan kontrol.
    root().addEventListener('pointerup', ev => {
      if (ev.pointerType !== 'touch' || !active) return;
      if (ev.target.closest('[data-player-action], .player-controls, .player-info, .side-panel, .zap-overlay, .player-error, .stream-info, .player-clock')) return;
      setOverlay(!root().classList.contains('overlay-on'));
    });
    applyAspect(Store.state.settings.aspect);
    applySubtitleStyle();
    volume = U.clamp(Store.state.settings.volume, 0, 100);
    muted = !!Store.state.settings.muted;
  }

  // -------------------------------------------------------------- play/stop
  function markWatched(ch) {
    if (!ch) return;
    const isEpisode = ch.x && ch.x.t === 'ep';
    Store.touchRecent(isEpisode ? ch.x.series : ch.key);
    if (!isEpisode) Store.patchSettings({ lastChannel: ch.key });
  }

  /** Posisi lanjut untuk film/series; channel live selalu mulai dari awal. */
  function resumePosition(ch) {
    if (!ch || (ch.kind !== 'movie' && ch.kind !== 'series')) return 0;
    const prog = Store.getProgress(ch.key);
    if (!prog || prog.pos <= 20) return 0;
    if (prog.dur && prog.pos >= prog.dur - 30) return 0;
    return prog.pos;
  }

  async function open(channel, { contextList = null, startAt = null, silent = false } = {}) {
    if (!channel || !channel.url) return;
    if (Library.isLocked(channel)) {
      const ok = await App.requirePin(`Channel "${channel.title}" terkunci`);
      if (!ok) return;
    }
    current = channel;
    updateClock();
    list = Array.isArray(contextList) && contextList.length ? contextList : [channel];
    listIndex = list.findIndex(c => c.key === channel.key);
    retryCount = 0;
    markWatched(channel);
    App.enterPlayer();
    await startPlayback(startAt, silent);
  }

  /** Pindah ke channel lain dengan tetap menghormati kunci parental. */
  async function switchTo(target, pool = null) {
    if (!target || !target.url) return;
    if (Library.isLocked(target)) {
      const ok = await App.requirePin(`Channel "${target.title}" terkunci`);
      if (!ok) return;
    }
    if (Array.isArray(pool) && pool.length) list = pool;
    closePanels();
    current = target;
    retryCount = 0;
    markWatched(target);
    startPlayback();
  }

  async function startPlayback(startAt = null, silent = false) {
    const gen = ++playGen;
    stopPlayback({ keepOverlay: true });
    closePanels();
    active = true;
    starting = true;
    showLoading(true);
    hideError();
    hideSubtitle();
    subsOn = false; textSel = -1; audioSel = -1; userPicked = false;
    setOverlay(true, { autoHide: false });
    renderInfo();
    updateFavoriteBtn();

    const mine = createBackend();
    backend = mine;
    // Callback dari sesi/backend lama tidak boleh memengaruhi sesi yang sedang berjalan.
    const own = fn => (...args) => { if (backend === mine && gen === playGen) fn(...args); };
    root().classList.toggle('html5-mode', mine.name === 'HTML5');
    // Android: buat WebView transparan supaya video ExoPlayer di belakangnya terlihat.
    document.documentElement.classList.toggle('android-playing', mine.name === 'ExoPlayer');
    if (mine.name === 'HTML5') {
      showNotice('Mode browser: dukungan stream terbatas (HLS/TS biasanya gagal). Di TV memakai AVPlay.');
    }
    mine.on('buffering', own(b => showLoading(b && !isPlayingReady())));
    mine.on('progress', () => { /* persen buffer tidak ditampilkan */ });
    mine.on('time', own(onTime));
    mine.on('ended', own(onEnded));
    mine.on('error', own((code, msg) => { if (!starting) onError(code, msg); }));
    mine.on('subtitle', own(showSubtitle));

    const settings = Store.state.settings;
    const profile = BUFFER_PROFILES[settings.bufferProfile] || BUFFER_PROFILES.normal;
    const quality = (QUALITIES[settings.startQuality] || QUALITIES.average).value;
    const ua = current.headers && (current.headers['User-Agent'] || current.headers['user-agent']);

    try {
      mine.open(current.url, { userAgent: ua || '', profile, quality });
      await mine.prepare(profile.prepareMs);
      if (gen !== playGen) return;
      await mine.play();
      if (gen !== playGen) return;
      starting = false;
      showLoading(false);
      applyAspect(settings.aspect);
      setVolume(volume, { persist: false });
      setMuted(muted, { persist: false });

      const seekTo = startAt != null ? startAt : resumePosition(current);
      if (seekTo > 0) {
        setTimeout(() => { if (gen === playGen) { try { mine.seek(seekTo); } catch (e) { /* ignore */ } } }, 600);
        toast(`Melanjutkan dari ${U.fmtClock(seekTo)}`);
      }
      scheduleTrackPrefs(gen);
      scheduleOverlayHide();
      App.renderPlayerContext(current);
    } catch (err) {
      if (gen !== playGen) return;
      starting = false;
      onError('prepare', err && err.message ? err.message : 'Stream tidak bisa disiapkan');
    }
  }

  function isPlayingReady() {
    try { return backend && backend.state() === 'PLAYING'; } catch (e) { return false; }
  }

  function stopPlayback({ keepOverlay = false } = {}) {
    clearTimeout(overlayTimer);
    clearTimeout(hideTimer);
    if (backend) {
      try { backend.stop(); } catch (e) { /* ignore */ }
      try { backend.close(); } catch (e) { /* ignore */ }
      backend = null;
    }
    if (!keepOverlay) {
      active = false;
      playGen++;
      showLoading(false);
    }
  }

  function close() {
    saveProgress(true);
    cancelNumber();
    stopPlayback();
    closePanels();
    closeZap();
    hideSubtitle();
    hideError(true);
    toggleStreamInfo(false);
    setOverlay(false);
    App.exitPlayer();
    current = null;
    active = false;
    root().classList.remove('html5-mode');
    document.documentElement.classList.remove('android-playing');
  }

  function onEnded() {
    saveProgress(true);
    if (current && current.kind !== 'live') {
      // Episode series: lanjut otomatis ke episode berikutnya.
      const idx = list.findIndex(c => c.key === current.key);
      if (current.x && current.x.t === 'ep' && idx >= 0 && idx < list.length - 1) {
        toast('Episode berikutnya…');
        switchTo(list[idx + 1]);
        return;
      }
      toast('Selesai diputar');
      close();
    } else if (list.length < 2) {
      startPlayback();
    } else {
      zap(1);
    }
  }

  function onError(code, message) {
    starting = false;
    showLoading(false);
    const gen = playGen;
    const settings = Store.state.settings;
    if (settings.autoReconnect && retryCount < (settings.retryCount || 2)) {
      retryCount++;
      showLoading(true, `Mencoba ulang (${retryCount}/${settings.retryCount})…`);
      setTimeout(() => { if (active && gen === playGen) startPlayback(); }, 1800 * retryCount);
      return;
    }
    const hint = backend && backend.name === 'AVPlay'
      ? 'Server menolak, stream mati, atau format tidak didukung.'
      : 'Di browser, HLS/TS umumnya tidak didukung. Uji di TV.';
    showError(`Tidak bisa memutar "${current ? current.title : 'stream'}".`, `${message || 'Kesalahan stream'} — ${hint} (kode ${code || '?'})`);
  }

  // --------------------------------------------------------------- overlay
  function setOverlay(show, { autoHide = true } = {}) {
    const el = root();
    if (!el) return;
    el.classList.toggle('overlay-on', show);
    if (show) {
      renderInfo();
      if (Focus.getScope() !== REFS.controls) Focus.push(REFS.controls);
      if (autoHide) scheduleOverlayHide();
    } else {
      if (Focus.getScope() === REFS.controls) Focus.pop();
      clearTimeout(overlayTimer);
    }
    el.classList.toggle('sub-raised', show);
  }

  function scheduleOverlayHide() {
    clearTimeout(overlayTimer);
    overlayTimer = setTimeout(() => {
      if (starting || UI.isOpen() || !active || epgOpen || trkOpen) return;
      if (Focus.getScope() === REFS.controls) setOverlay(false);
    }, 6000);
  }

  function toggleOverlay() {
    const on = root().classList.contains('overlay-on');
    setOverlay(!on);
    if (!on) scheduleOverlayHide();
  }

  function showLoading(show, text = 'Memuat siaran…') {
    if (!REFS.loading) return;
    REFS.loading.classList.toggle('hidden', !show);
    const label = REFS.loading.querySelector('.loading-text');
    if (label) label.textContent = text;
  }

  function showError(title, message) {
    setOverlay(false);
    REFS.err.classList.remove('hidden');
    REFS.err.querySelector('h3').textContent = title;
    REFS.errMsg.textContent = message;
    Focus.push(REFS.err);
    const retry = REFS.err.querySelector('[data-player-action="retry"]');
    if (retry) Focus.focus(retry, { scroll: false });
  }

  function hideError(force = false) {
    if (Focus.getScope() === REFS.err) Focus.pop();
    REFS.err.classList.add('hidden');
  }

  function showNotice(message) {
    const node = document.createElement('div');
    node.className = 'player-notice';
    node.textContent = message;
    root().appendChild(node);
    setTimeout(() => node.classList.add('out'), 5000);
    setTimeout(() => node.remove(), 5600);
  }

  function renderInfo() {
    if (!current) return;
    REFS.title.textContent = current.title;
    REFS.chno.textContent = current.chno ? String(current.chno) : '';
    REFS.chno.classList.toggle('hidden', !current.chno);
    if (current.logo) {
      REFS.logo.innerHTML = `<img src="${U.escapeHtml(current.logo)}" alt="" onerror="this.parentNode.classList.add('no-logo');this.remove()">`;
      REFS.logo.classList.remove('no-logo');
    } else {
      REFS.logo.innerHTML = `<span class="ph" style="background:${U.colorFor(current.title)}">${U.escapeHtml(U.initials(current.title))}</span>`;
    }

    const { now, next } = EPG.nowNext(current.key);
    if (now) {
      REFS.now.innerHTML = `<span class="pi-now-title">${U.escapeHtml(now.t)}</span>
        <span class="pi-now-time">${U.fmtTime(new Date(now.s))}–${U.fmtTime(new Date(now.e))}</span>`;
      const pct = U.clamp(((Date.now() - now.s) / Math.max(1, now.e - now.s)) * 100, 0, 100);
      REFS.bar.style.width = `${pct}%`;
      REFS.next.textContent = next ? `Selanjutnya: ${next.t} (${U.fmtTime(new Date(next.s))})` : '';
    } else {
      REFS.now.innerHTML = `<span class="pi-now-title">${EPG.statusFor(current.key) === 'none' ? 'EPG belum diatur' : 'Tidak ada info program'}</span>`;
      REFS.bar.style.width = '0%';
      REFS.next.textContent = '';
    }
    updateClock();
    REFS.quality.textContent = backend ? backend.name : '';
  }

  function onTime(sec) {
    const now = Date.now();
    if (now - lastTick < 500) return;
    lastTick = now;
    if (current) {
      const { now: prog } = EPG.nowNext(current.key);
      if (prog) {
        const pct = U.clamp(((now - prog.s) / Math.max(1, prog.e - prog.s)) * 100, 0, 100);
        if (REFS.bar) REFS.bar.style.width = `${pct}%`;
      }
    }
    if (current && current.kind !== 'live' && now - progressMark > 10000) {
      progressMark = now;
      saveProgress();
    }
  }

  function saveProgress(force = false) {
    if (!current || current.kind === 'live' || !backend) return;
    try {
      const pos = backend.time();
      const dur = backend.duration();
      if (pos > 5 && (!dur || pos < dur - 15)) Store.setProgress(current.key, pos, dur);
      else if (force) Store.clearProgress(current.key);
    } catch (e) { /* ignore */ }
  }

  // -------------------------------------------------------------- controls
  function togglePlay() {
    if (!backend) return;
    try {
      if (backend.state() === 'PLAYING') { backend.pause(); toast('Jeda'); }
      else { backend.play(); toast('Lanjut'); }
    } catch (e) { /* ignore */ }
    scheduleOverlayHide();
  }

  function zap(direction) {
    if (list.length < 2) return;
    let idx = list.findIndex(c => current && c.key === current.key);
    if (idx < 0) idx = 0;
    // Lewati item tanpa URL (mis. series yang belum dipilih episodenya).
    for (let i = 0; i < list.length; i++) {
      idx = (idx + direction + list.length) % list.length;
      if (list[idx].url) break;
    }
    switchTo(list[idx]);
  }

  function changeVolume(delta) {
    setVolume(U.clamp(volume + delta, 0, 100));
    showVolume();
    scheduleOverlayHide();
  }

  function setVolume(value, { persist = true } = {}) {
    volume = U.clamp(Math.round(value), 0, 100);
    try {
      if (typeof tizen !== 'undefined' && tizen.tvaudiocontrol) tizen.tvaudiocontrol.setVolume(volume);
    } catch (e) { /* ignore */ }
    if (backend && typeof backend.setVolume === 'function') {
      backend.setVolume(volume / 100, muted);
    } else if (backend && backend.name === 'HTML5') {
      const v = document.querySelector('.player-video-el');
      if (v) v.volume = volume / 100;
    }
    if (persist) Store.patchSettings({ volume });
  }

  function setMuted(value, { persist = true } = {}) {
    muted = !!value;
    try {
      if (typeof tizen !== 'undefined' && tizen.tvaudiocontrol) tizen.tvaudiocontrol.setMute(muted);
    } catch (e) { /* ignore */ }
    if (backend && typeof backend.setVolume === 'function') {
      backend.setVolume(volume / 100, muted);
    } else if (backend && backend.name === 'HTML5') {
      const v = document.querySelector('.player-video-el');
      if (v) v.muted = muted;
    }
    if (persist) Store.patchSettings({ muted });
    const btn = $('#btn-mute');
    if (btn) btn.classList.toggle('is-on', muted);
  }

  function showVolume() {
    const el = REFS.vol;
    if (!el) return;
    el.classList.add('show');
    el.innerHTML = `${V.icon(muted ? 'mute' : 'volume')} <span>${muted ? 'Bisu' : volume}</span>`;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => el.classList.remove('show'), 1600);
  }

  function applyAspect(mode) {
    if (backend) backend.aspect(mode);
    root() && root().setAttribute('data-aspect', mode || 'fit');
  }

  // ------------------------------------------------------------------- zap
  /** Jadwal sekarang + berikutnya untuk satu baris daftar channel. */
  function zapSchedule(ch) {
    const info = EPG.nowNext(ch.key);
    if (!info.now) {
      const st = EPG.statusFor(ch.key);
      const text = st === 'none' ? 'EPG belum diatur'
        : st === 'unmapped' ? 'EPG tidak tersedia'
        : st === 'updating' ? 'EPG memperbarui…'
        : 'Tanpa info program';
      return `<span class="zap-now is-empty">${U.escapeHtml(text)}</span>`;
    }
    const pct = U.clamp(((Date.now() - info.now.s) / Math.max(1, info.now.e - info.now.s)) * 100, 0, 100);
    const nextLine = info.next
      ? `<span class="zap-next">Berikutnya ${U.fmtTime(new Date(info.next.s))} · ${U.escapeHtml(info.next.t)}</span>`
      : '';
    return `
      <span class="zap-now">
        <i class="zap-dot"></i>
        <span class="zap-now-time">${U.fmtTime(new Date(info.now.s))}–${U.fmtTime(new Date(info.now.e))}</span>
        <span class="zap-now-title">${U.escapeHtml(info.now.t)}</span>
        <span class="zap-bar"><i style="width:${pct}%"></i></span>
      </span>${nextLine}`;
  }

  function openZap() {
    if (!list.length) return;
    closeEpg(); closeTracks();
    REFS.zapList.innerHTML = list.map((ch, i) => `
      <button class="zap-item ${current && ch.key === current.key ? 'is-current' : ''}"
        data-focusable="true" data-zap-key="${U.escapeHtml(ch.key)}" data-focus-id="zap-${i}">
        <span class="zap-no">${ch.chno || ''}</span>
        <span class="zap-logo">${ch.logo ? `<img src="${U.escapeHtml(ch.logo)}" alt="">` : U.escapeHtml(U.initials(ch.title))}</span>
        <span class="zap-body">
          <span class="zap-name">${U.escapeHtml(ch.title)}</span>
          ${zapSchedule(ch)}
        </span>
      </button>`).join('');
    REFS.zap.classList.remove('hidden');
    Focus.push(REFS.zapList);
    const cur = REFS.zapList.querySelector('.is-current');
    if (cur) Focus.focus(cur);
    clearTimeout(overlayTimer);
  }

  function closeZap() {
    if (!REFS.zap || REFS.zap.classList.contains('hidden')) return;
    REFS.zap.classList.add('hidden');
    if (Focus.getScope() === REFS.zapList) Focus.pop();
    if (active) scheduleOverlayHide();
  }

  function pickZap(key) {
    const target = list.find(c => c.key === key);
    if (!target) return;
    closeZap();
    if (current && target.key === current.key) return;
    switchTo(target);
  }

  // --------------------------------------------------------- nomor channel
  const livePool = () => Library.filter({ kind: 'live', sort: 'number' });

  function resolveNumber(n) {
    const inContext = active ? list.find(c => c.kind === 'live' && c.url && c.chno === n) : null;
    return inContext || livePool().find(c => c.chno === n) || null;
  }

  function renderNumber() {
    if (!REFS.num) return;
    const n = parseInt(numBuf, 10);
    const ch = numBuf ? resolveNumber(n) : null;
    REFS.num.querySelector('.chno-num').textContent = numBuf;
    REFS.num.querySelector('.chno-name').textContent = ch ? ch.title : 'Tidak ada channel';
    REFS.num.classList.toggle('is-miss', !ch);
    REFS.num.classList.remove('hidden');
  }

  function numberKey(digit) {
    if (UI.isOpen() || !/^\d$/.test(String(digit))) return;
    clearTimeout(numTimer);
    if (numBuf.length >= 4) numBuf = '';
    numBuf += String(digit);
    renderNumber();
    if (numBuf.length >= 4) { commitNumber(); return; }
    numTimer = setTimeout(commitNumber, 1800);
  }

  function commitNumber() {
    clearTimeout(numTimer);
    const buf = numBuf;
    cancelNumber();
    if (!buf) return;
    const n = parseInt(buf, 10);
    const ch = resolveNumber(n);
    if (!ch) { toast(`Channel ${n} tidak ada`); return; }
    if (active) {
      if (current && ch.key === current.key) return;
      // Kalau channel ada di daftar yang sedang dipakai, daftar tetap; kalau tidak, pakai semua live.
      switchTo(ch, list.some(c => c.key === ch.key) ? null : livePool());
    } else {
      open(ch, { contextList: livePool() });
    }
  }

  function cancelNumber() {
    clearTimeout(numTimer);
    numBuf = '';
    if (REFS.num) REFS.num.classList.add('hidden');
  }

  const hasNumberEntry = () => numBuf.length > 0;

  // -------------------------------------------------------- panel samping
  function closePanels() {
    closeEpg();
    closeTracks();
  }

  function focusAfterRender(panel, preferred) {
    const el = (preferred && panel.querySelector(preferred)) || panel.querySelector('[data-focusable="true"]');
    if (el) Focus.focus(el, { force: true });
  }

  // ---- jadwal EPG
  const epgPool = () => {
    const live = list.filter(c => c.kind === 'live' && c.url);
    return live.length ? live : (current ? [current] : []);
  };

  function dayLabel(ms) {
    const key = U.dayKey(new Date(ms));
    if (key === U.dayKey(new Date())) return 'Hari ini';
    if (key === U.dayKey(new Date(Date.now() + 86400000))) return 'Besok';
    return U.fmtDate(new Date(ms));
  }

  function renderEpg() {
    const ch = epgBrowse;
    if (!ch) return;
    const pool = epgPool();
    const pos = pool.findIndex(c => c.key === ch.key);
    const isOther = !current || ch.key !== current.key;
    const now = Date.now();
    const status = EPG.statusFor(ch.key);
    const all = EPG.programsFor(ch.key) || [];
    const programs = all.filter(p => p.e > now && p.s < now + 30 * 3600000).slice(0, 40);

    let body = '';
    if (!programs.length) {
      const msg = status === 'none' ? 'Belum ada sumber EPG. Tambahkan di Pengaturan › Sumber EPG.'
        : status === 'unmapped' ? 'Channel ini belum terpetakan ke data EPG.'
          : status === 'updating' ? 'EPG sedang diperbarui…'
            : 'Tidak ada jadwal ke depan untuk channel ini.';
      body = `<div class="side-empty">${U.escapeHtml(msg)}</div>`;
    } else {
      let lastDay = '';
      body = programs.map(p => {
        const label = dayLabel(p.s < now ? now : p.s);
        const head = label !== lastDay ? `<div class="side-day">${U.escapeHtml(label)}</div>` : '';
        lastDay = label;
        const live = p.s <= now && now < p.e;
        const pct = live ? U.clamp(((now - p.s) / Math.max(1, p.e - p.s)) * 100, 0, 100) : 0;
        return `${head}
          <button class="side-item epg-item ${live ? 'is-now' : ''}" data-focusable="true" data-epg-item="1">
            <span class="epg-time">${U.fmtTime(new Date(p.s))}<small>${U.fmtTime(new Date(p.e))}</small></span>
            <span class="epg-main">
              <span class="epg-title">${U.escapeHtml(p.t)}${live ? ' <span class="badge badge-info">Sekarang</span>' : ''}</span>
              ${live ? `<span class="epg-bar"><i style="width:${pct}%"></i></span>` : ''}
              ${p.d ? `<span class="epg-desc">${U.escapeHtml(p.d)}</span>` : ''}
            </span>
          </button>`;
      }).join('');
    }

    REFS.epg.innerHTML = `
      <div class="side-head">
        <div class="side-nav">
          <button class="side-arrow" data-focusable="true" data-epg-nav="-1" aria-label="Channel sebelumnya">‹</button>
          <div class="side-title">
            <h2>${ch.chno ? `<span class="side-no">${ch.chno}</span>` : ''}${U.escapeHtml(ch.title)}</h2>
            <p>Jadwal siaran${pool.length > 1 && pos >= 0 ? ` · ${pos + 1} dari ${pool.length}` : ''}</p>
          </div>
          <button class="side-arrow" data-focusable="true" data-epg-nav="1" aria-label="Channel berikutnya">›</button>
          <button class="side-close" data-focusable="true" data-epg-close="1" aria-label="Tutup">✕</button>
        </div>
        ${isOther
          ? '<button class="btn btn-primary btn-sm side-watch" data-focusable="true" data-epg-watch="1">▶ Tonton channel ini</button>'
          : '<div class="side-playing">● Sedang ditonton</div>'}
        <p class="side-hint">◀ ▶ ganti channel · ▲ ▼ gulir · OK perluas deskripsi · RETURN tutup</p>
      </div>
      <div class="side-body">${body}</div>`;
  }

  function openEpg() {
    if (!current || epgOpen) return;
    closeZap(); closeTracks();
    setOverlay(false);
    epgBrowse = current;
    renderEpg();
    REFS.epg.classList.remove('hidden');
    epgOpen = true;
    Focus.push(REFS.epg, { autoFocus: false });
    focusAfterRender(REFS.epg, '.epg-item.is-now, .epg-item');
    clearTimeout(overlayTimer);
  }

  function closeEpg() {
    if (!epgOpen) return;
    epgOpen = false;
    epgBrowse = null;
    REFS.epg.classList.add('hidden');
    if (Focus.getScope() === REFS.epg) Focus.pop();
    if (active) scheduleOverlayHide();
  }

  function epgStep(dir) {
    const pool = epgPool();
    if (pool.length < 2 || !epgBrowse) return;
    let idx = pool.findIndex(c => c.key === epgBrowse.key);
    if (idx < 0) idx = 0;
    epgBrowse = pool[(idx + dir + pool.length) % pool.length];
    renderEpg();
    focusAfterRender(REFS.epg, '[data-epg-watch], .epg-item.is-now, .epg-item');
  }

  // ---- audio & subtitle
  function trackLabel(kind, t, n) {
    const base = t.name || (kind === 'AUDIO' ? `Audio ${n + 1}` : `Teks ${n + 1}`);
    if (kind !== 'AUDIO') return { label: base, note: '' };
    const ch = { 1: 'Mono', 2: 'Stereo', 6: '5.1', 8: '7.1' }[Number(t.channels)] || '';
    const codec = t.codec && t.codec.length <= 6 ? t.codec.toUpperCase() : '';
    return { label: base, note: [codec, ch].filter(Boolean).join(' · ') };
  }

  function trackItem(type, index, label, note, selected) {
    return `<button class="side-item ${selected ? 'is-current' : ''}" data-focusable="true"
      data-track-type="${type}" data-track-index="${index}">
      <span class="side-check">${selected ? '✓' : ''}</span>
      <span class="side-label">${U.escapeHtml(label)}</span>
      <span class="side-note">${U.escapeHtml(note)}</span>
    </button>`;
  }

  function renderTracks() {
    if (!backend) return;
    const info = backend.tracks();
    const curAudio = audioSel >= 0 ? audioSel : info.currentAudio;
    const audioHtml = info.audio.length
      ? info.audio.map((t, i) => {
        const { label, note } = trackLabel('AUDIO', t, i);
        return trackItem('AUDIO', t.index, label, note, t.index === curAudio);
      }).join('')
      : '<div class="side-empty">Stream ini hanya punya satu jalur audio.</div>';
    const textHtml = trackItem('TEXT', -1, 'Mati', '', !subsOn)
      + (info.text.length
        ? info.text.map((t, i) => {
          const { label } = trackLabel('TEXT', t, i);
          return trackItem('TEXT', t.index, label, '', subsOn && t.index === textSel);
        }).join('')
        : '<div class="side-empty">Tidak ada subtitle di stream ini.</div>');

    REFS.trk.innerHTML = `
      <div class="side-head">
        <div class="side-nav">
          <div class="side-title"><h2>Audio &amp; Teks</h2><p>Pilihan disimpan sebagai bahasa utama</p></div>
          <button class="side-close" data-focusable="true" data-track-close="1" aria-label="Tutup">✕</button>
        </div>
      </div>
      <div class="side-body">
        <div class="side-day">Audio</div>${audioHtml}
        <div class="side-day">Subtitle</div>${textHtml}
      </div>`;
  }

  function openTracks() {
    if (!active || !backend || trkOpen) return;
    const info = backend.tracks();
    if (!info.supported) { toast('Pilihan audio/subtitle hanya tersedia di TV (AVPlay)'); return; }
    if (starting) { toast('Tunggu sampai siaran mulai'); return; }
    if (!info.audio.length && !info.text.length) { toast('Stream ini tidak punya jalur audio/subtitle tambahan'); return; }
    closeZap(); closeEpg();
    setOverlay(false);
    renderTracks();
    REFS.trk.classList.remove('hidden');
    trkOpen = true;
    Focus.push(REFS.trk, { autoFocus: false });
    focusAfterRender(REFS.trk, '.side-item.is-current, .side-item');
    clearTimeout(overlayTimer);
  }

  function closeTracks() {
    if (!trkOpen) return;
    trkOpen = false;
    REFS.trk.classList.add('hidden');
    if (Focus.getScope() === REFS.trk) Focus.pop();
    if (active) scheduleOverlayHide();
  }

  function chooseTrack(type, index) {
    if (!backend) return;
    userPicked = true;
    const info = backend.tracks();
    if (type === 'AUDIO') {
      if (!backend.selectTrack('AUDIO', index)) { toast('Gagal mengganti audio'); return; }
      audioSel = index;
      const t = info.audio.find(a => a.index === index);
      if (t && t.lang) Store.patchSettings({ audioLang: t.lang });
      toast(`Audio: ${t && t.name ? t.name : `Jalur ${index + 1}`}`);
    } else if (index < 0) {
      subsOn = false; textSel = -1;
      backend.setSubtitles(false);
      hideSubtitle();
      Store.patchSettings({ subLang: 'off' });
      toast('Subtitle dimatikan');
    } else {
      if (!backend.selectTrack('TEXT', index)) { toast('Gagal mengganti subtitle'); return; }
      subsOn = true; textSel = index;
      backend.setSubtitles(true);
      const t = info.text.find(x => x.index === index);
      Store.patchSettings({ subLang: t && t.lang ? t.lang : 'on' });
      toast(`Subtitle: ${t && t.name ? t.name : `Teks ${index + 1}`}`);
    }
    renderTracks();
    focusAfterRender(REFS.trk, `[data-track-type="${type}"][data-track-index="${index}"]`);
  }

  /**
   * Terapkan bahasa audio/subtitle pilihan pengguna. Trek HLS kadang baru muncul
   * beberapa detik setelah mulai, jadi dicoba dua kali.
   */
  function scheduleTrackPrefs(gen) {
    const run = final => {
      if (gen !== playGen || !backend || userPicked) return true;
      const info = backend.tracks();
      if (!info.supported) return true;
      const s = Store.state.settings;
      if (!info.audio.length && !info.text.length) return final;   // belum muncul
      if (s.audioLang && info.audio.length > 1) {
        const want = info.audio.find(a => a.lang === langKey(s.audioLang));
        if (want && want.index !== info.currentAudio && backend.selectTrack('AUDIO', want.index)) audioSel = want.index;
      }
      if (s.subLang && s.subLang !== 'off' && info.text.length) {
        const want = s.subLang === 'on' ? info.text[0] : info.text.find(t => t.lang === langKey(s.subLang));
        if (want && backend.selectTrack('TEXT', want.index)) {
          subsOn = true; textSel = want.index;
          backend.setSubtitles(true);
          return true;
        }
      }
      subsOn = false;
      backend.setSubtitles(false);
      return true;
    };
    setTimeout(() => { if (!run(false)) setTimeout(() => run(true), 3000); }, 1200);
  }

  function showSubtitle(duration, text) {
    if (!subsOn || !REFS.sub) return;
    const clean = String(text || '').replace(/<[^>]*>/g, '').replace(/\\N/gi, '\n').trim();
    clearTimeout(subTimer);
    if (!clean) { hideSubtitle(); return; }
    REFS.sub.textContent = clean;
    REFS.sub.classList.add('has-text');
    const ms = Number(duration);
    subTimer = setTimeout(hideSubtitle, ms > 0 ? Math.min(ms, 15000) : 4000);
  }

  function hideSubtitle() {
    clearTimeout(subTimer);
    if (!REFS.sub) return;
    REFS.sub.textContent = '';
    REFS.sub.classList.remove('has-text');
  }

  function applySubtitleStyle() {
    if (!REFS.sub) return;
    const size = Store.state.settings.subSize || 'md';
    REFS.sub.classList.remove('sub-sm', 'sub-md', 'sub-lg');
    REFS.sub.classList.add(`sub-${['sm', 'md', 'lg'].includes(size) ? size : 'md'}`);
  }

  // ------------------------------------------------------------------ keys
  function handleKey({ action }) {
    if (!active) return false;
    // Dialog (mis. PIN) memegang remote; biarkan navigasi dialog yang bekerja.
    if (UI.isOpen()) return false;

    const overlayOn = root().classList.contains('overlay-on');
    const zapOpen = !REFS.zap.classList.contains('hidden');
    const errOpen = !REFS.err.classList.contains('hidden');

    // Nomor channel: angka mengumpulkan, OK memastikan, RETURN membatalkan.
    if (/^DIGIT_\d$/.test(action)) { numberKey(action.slice(6)); return true; }
    if (numBuf) {
      if (action === 'ENTER') { commitNumber(); return true; }
      if (action === 'BACK') { cancelNumber(); return true; }
    }

    if (action === 'BACK') {
      if (trkOpen) { closeTracks(); return true; }
      if (epgOpen) { closeEpg(); return true; }
      if (zapOpen) { closeZap(); return true; }
      if (errOpen) { close(); return true; }
      if (overlayOn) { setOverlay(false); return true; }
      close();
      return true;
    }

    // Error: tombol di kartu error memakai navigasi fokus biasa.
    if (errOpen) {
      if (action === 'ENTER') { Focus.activate(); return true; }
      return false;
    }

    if (action === 'PLAY_PAUSE' || action === 'PLAY' || action === 'PAUSE') { togglePlay(); return true; }
    if (action === 'CH_UP') { zap(1); return true; }
    if (action === 'CH_DOWN') { zap(-1); return true; }
    if (action === 'VOL_UP') { changeVolume(2); return true; }
    if (action === 'VOL_DOWN') { changeVolume(-2); return true; }
    if (action === 'MUTE') { setMuted(!muted); showVolume(); return true; }
    if (action === 'FF') { if (backend) backend.seek(backend.time() + 30); scheduleOverlayHide(); return true; }
    if (action === 'REW') { if (backend) backend.seek(backend.time() - 30); scheduleOverlayHide(); return true; }

    // Tombol pintas: INFO = panel info, GUIDE/hijau = jadwal, CAPTION/kuning = audio & teks,
    // BIRU = kartu info stream.
    if (action === 'BLUE') { toggleStreamInfo(); return true; }
    if (action === 'INFO') { if (!zapOpen && !epgOpen && !trkOpen) toggleOverlay(); return true; }
    if (action === 'GUIDE' || action === 'GREEN') { if (epgOpen) closeEpg(); else openEpg(); return true; }
    if (action === 'CAPTION' || action === 'YELLOW') { if (trkOpen) closeTracks(); else openTracks(); return true; }

    if (trkOpen) {
      if (action === 'ENTER') { Focus.activate(); return true; }
      return false;
    }
    if (epgOpen) {
      if (action === 'LEFT') { epgStep(-1); return true; }
      if (action === 'RIGHT') { epgStep(1); return true; }
      if (action === 'ENTER') { Focus.activate(); return true; }
      return false;
    }

    // Daftar channel: panah dikelola fokus, OK mengaktifkan item.
    if (zapOpen) {
      if (action === 'ENTER') { Focus.activate(); return true; }
      return false;
    }

    // Panel kontrol tampil: panah hanya menggerakkan fokus antar tombol.
    // Jangan pernah ganti channel dari kiri/kanan — itu bikin salah pencet.
    if (overlayOn) {
      if (action === 'LEFT' || action === 'RIGHT' || action === 'UP' || action === 'DOWN') {
        scheduleOverlayHide();          // jangan sembunyi saat sedang dipakai
      }
      if (action === 'ENTER') { Focus.activate(); return true; }
      if (action === 'LEFT' || action === 'RIGHT') { Focus.move(action); return true; }
      if (action === 'UP') { openZap(); return true; }
      if (action === 'DOWN') { setOverlay(false); return true; }
      return false;
    }

    if (action === 'ENTER') { setOverlay(true); return true; }
    if (action === 'UP' || action === 'DOWN') { openZap(); return true; }
    if (action === 'LEFT' || action === 'RIGHT') {
      // Live: kiri/kanan sengaja tidak mengganti channel (pakai CH+/− atau daftar).
      // Film/series: tetap berfungsi sebagai mundur/maju 10 detik.
      if (current && current.kind !== 'live' && backend && backend.duration() > 0) {
        const dir = action === 'LEFT' ? -1 : 1;
        backend.seek(U.clamp(backend.time() + dir * 10, 0, backend.duration() - 2));
        toast(dir > 0 ? 'Maju 10 detik' : 'Mundur 10 detik');
        scheduleOverlayHide();
      }
      return true;
    }

    return false;
  }

  // ------------------------------------------------------------------ click
  function onClick(ev) {
    const target = ev.target.closest('[data-zap-key]');
    if (target) { pickZap(target.dataset.zapKey); return; }

    // Panel jadwal
    const nav = ev.target.closest('[data-epg-nav]');
    if (nav) { epgStep(Number(nav.dataset.epgNav)); return; }
    if (ev.target.closest('[data-epg-close]')) { closeEpg(); return; }
    if (ev.target.closest('[data-epg-watch]')) {
      const dest = epgBrowse;
      closeEpg();
      if (dest) switchTo(dest);
      return;
    }
    const prog = ev.target.closest('[data-epg-item]');
    if (prog) { prog.classList.toggle('is-open'); return; }

    // Panel audio/teks
    if (ev.target.closest('[data-track-close]')) { closeTracks(); return; }
    const track = ev.target.closest('[data-track-type]');
    if (track) { chooseTrack(track.dataset.trackType, Number(track.dataset.trackIndex)); return; }

    const action = ev.target.closest('[data-player-action]');
    if (!action) return;
    const name = action.dataset.playerAction;
    if (name === 'toggle') togglePlay();
    else if (name === 'prev') zap(-1);
    else if (name === 'next') zap(1);
    else if (name === 'mute') { setMuted(!muted); showVolume(); }
    else if (name === 'favorite') toggleFavorite();
    else if (name === 'list') openZap();
    else if (name === 'epg') openEpg();
    else if (name === 'tracks') openTracks();
    else if (name === 'retry') { hideError(); retryCount = 0; startPlayback(); }
    else if (name === 'close') close();
    else if (name === 'info') toggleStreamInfo();
    else if (name === 'aspect') {
      const order = ['fit', 'fill', '16:9'];
      const next = order[(order.indexOf(Store.state.settings.aspect) + 1) % order.length];
      Store.patchSettings({ aspect: next });
      applyAspect(next);
      toast(`Rasio: ${next}`);
    }
    scheduleOverlayHide();
  }

  /** Kartu info stream: independen dari overlay, update tiap detik. */
  function toggleStreamInfo(force) {
    if (!REFS.streamInfo) return;
    const show = force == null ? REFS.streamInfo.classList.contains('hidden') : !!force;
    REFS.streamInfo.classList.toggle('hidden', !show);
    REFS.streamInfo.setAttribute('aria-hidden', show ? 'false' : 'true');
    clearInterval(infoTimer);
    infoTimer = null;
    if (show) {
      renderStreamInfo();
      infoTimer = setInterval(renderStreamInfo, 1000);
    }
  }

  function fmtBitrate(value) {
    const n = Number(value);
    if (!isFinite(n) || n <= 0) return value && !/^\d+$/.test(String(value)) ? String(value) : '';
    if (n >= 1000000) return `${(n / 1000000).toFixed(1)} Mbps`;
    if (n >= 1000) return `${Math.round(n / 1000)} kbps`;
    return `${Math.round(n)} bps`;
  }

  function fmtCodec(value) {
    const key = String(value || '').toLowerCase();
    const map = {
      avc1: 'H.264', avc3: 'H.264', h264: 'H.264',
      hvc1: 'H.265', hev1: 'H.265', h265: 'H.265',
      vp09: 'VP9', vp9: 'VP9', av01: 'AV1', av1: 'AV1', mpeg2: 'MPEG-2',
    };
    return map[key] || String(value || '');
  }

  function renderStreamInfo() {
    if (!REFS.streamInfo || REFS.streamInfo.classList.contains('hidden')) return;
    const info = backend && typeof backend.streamInfo === 'function'
      ? backend.streamInfo()
      : { backend: backend ? backend.name : '—' };
    const put = (id, value) => {
      const el = document.getElementById(id);
      if (el) el.textContent = value || '—';
    };
    put('si-backend', info.backend || (backend ? backend.name : ''));
    put('si-res', info.width && info.height ? `${info.width}×${info.height}` : '');
    put('si-codec', fmtCodec(info.codec));
    put('si-bitrate', fmtBitrate(info.bitrate));
    put('si-fps', info.fps ? `${Math.round(Number(info.fps))} fps` : '');
    put('si-buffer', info.buffer ? `${info.buffer} s` : '');
    put('si-drop', info.dropped !== '' && info.dropped != null ? String(info.dropped) : '');
  }

  function toggleFavorite() {
    if (!current) return;
    const added = Store.toggleList('favorites', current.key);
    toggleFavoriteBtn(added);
    Pinned.refresh();
    toast(added ? 'Ditambahkan ke favorit' : 'Dihapus dari favorit');
  }

  function updateFavoriteBtn() {
    if (!current) return;
    toggleFavoriteBtn(Store.isFavorite(current.key));
  }

  function toggleFavoriteBtn(on) {
    const btn = $('#btn-fav');
    if (!btn) return;
    btn.classList.toggle('is-on', on);
  }

  function toast(msg) { UI.toast(msg); }

  // ------------------------------------------------------------------- misc
  const isActive = () => active;
  const getCurrent = () => current;
  const setList = next => { list = Array.isArray(next) ? next : list; };

  function updateClock() {
    const text = U.fmtHourMinute();
    if (REFS.clock) REFS.clock.textContent = text;
    if (REFS.topClock) REFS.topClock.textContent = text;
  }

  /**
   * Selaraskan pergantian menit: timer hanya bangun sekali per menit,
   * bukan tiap detik. Hemat CPU TV dan jam tidak pernah telat.
   */
  function startClock() {
    updateClock();
    const tick = () => {
      updateClock();
      clockTimer = setTimeout(tick, 60000 - (Date.now() % 60000) + 60);
    };
    clearTimeout(clockTimer);
    clockTimer = setTimeout(tick, 60000 - (Date.now() % 60000) + 60);
  }

  return {
    init, startClock, open, close, handleKey, isActive, getCurrent, setList,
    zap, togglePlay, setVolume, setMuted, applyAspect, getVolume: () => volume,
    isMuted: () => muted, backendName: () => (backend ? backend.name : '-'),
    numberKey, commitNumber, cancelNumber, hasNumberEntry,
    applySubtitleStyle, lastTuning: () => lastTuning.slice(),
    BUFFER_PROFILES, QUALITIES, LANGS, langName,
  };
})();
window.Player = Player;

/* Pinned: channel terakhir agar Home bisa menampilkan "Lanjutkan". */
const Pinned = {
  channel(ch) {
    try { Store.patchSettings({ lastChannel: ch.key }); } catch (e) { /* ignore */ }
  },
  refresh() { document.dispatchEvent(new CustomEvent('library:changed')); },
};
