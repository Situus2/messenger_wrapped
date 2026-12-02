/*
 * Messenger Wrapped: karty podsumowania i odtwarzacz w stylu stories.
 * Samodzielny plik: używa go aplikacja i wyeksportowany plik HTML.
 * WrappedStories.mount(element, stats, { onClose, onAnother, onShare, onExport, standalone })
 */
(function () {
  'use strict';

  /* ---------------- Formatowanie po polsku ---------------- */
  const NF = new Map();
  function fmt(n, d = 0) {
    const key = d;
    if (!NF.has(key)) NF.set(key, new Intl.NumberFormat('pl-PL', { maximumFractionDigits: d, minimumFractionDigits: d }));
    return NF.get(key).format(n);
  }
  function plural(n, one, few, many) {
    const v = Math.abs(Math.round(n));
    if (v === 1) return one;
    const t = v % 10;
    const h = v % 100;
    if (t >= 2 && t <= 4 && (h < 12 || h > 14)) return few;
    return many;
  }
  const pct = (x) => Math.round(x * 100);
  const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
  const MONTHS_GEN = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
  const MONTH_INI = ['S', 'L', 'M', 'K', 'M', 'C', 'L', 'S', 'W', 'P', 'L', 'G'];
  const MONTH_SHORT = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
  const WD_IN = ['w poniedziałki', 'we wtorki', 'w środy', 'w czwartki', 'w piątki', 'w soboty', 'w niedziele'];
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  function toDate(v) {
    if (v instanceof Date) return v;
    if (typeof v === 'number') return new Date(v);
    const [y, m, d] = String(v).split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  function dayLabel(v, withYear) {
    const d = toDate(v);
    return `${d.getDate()} ${MONTHS_GEN[d.getMonth()]}${withYear ? ' ' + d.getFullYear() : ''}`;
  }
  function rangeLabel(a, b, withYear) {
    const da = toDate(a);
    const db = toDate(b);
    const y = withYear ? ` ${db.getFullYear()}` : '';
    if (da.getMonth() === db.getMonth() && da.getFullYear() === db.getFullYear()) return `${da.getDate()}–${db.getDate()} ${MONTHS_GEN[db.getMonth()]}${y}`;
    if (da.getFullYear() !== db.getFullYear()) return `${dayLabel(da, true)} – ${dayLabel(db, true)}`;
    return `${dayLabel(da)} – ${dayLabel(db)}${y}`;
  }
  function timeLabel(ts) {
    const d = new Date(ts);
    return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  function durShort(sec) {
    if (sec == null) return 'brak';
    if (sec < 60) return `${Math.round(sec)} s`;
    if (sec < 3600) {
      const m = Math.floor(sec / 60);
      const s = Math.round(sec % 60);
      return m < 10 && s ? `${m} min ${s} s` : `${Math.round(sec / 60)} min`;
    }
    const h = Math.floor(sec / 3600);
    const m = Math.round((sec % 3600) / 60);
    return m ? `${h} godz. ${m} min` : `${h} godz.`;
  }
  function durLong(ms) {
    const sec = ms / 1000;
    const days = Math.floor(sec / 86400);
    const hours = Math.floor((sec % 86400) / 3600);
    if (days >= 1) return `${days} ${plural(days, 'dzień', 'dni', 'dni')}${hours && days < 7 ? ` ${hours} godz.` : ''}`;
    return durShort(sec);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function words(text, baseDelay) {
    return esc(text).split(/(\s+)/).map((w, i) => (w.trim() ? `<span class="w" style="--i:${i >> 1}">${w}</span>` : w)).join('');
  }
  function counter(n, opts = {}) {
    const d = opts.dec || 0;
    const final = (opts.prefix || '') + fmt(n, d) + (opts.suffix || '');
    return `<div class="hero ${opts.cls || ''}" data-a="${opts.a || 'stretch'}" style="--d:${opts.d || 0}ms;--chars:${final.length}" data-count="${n}" data-dec="${d}" data-suffix="${esc(opts.suffix || '')}" data-prefix="${esc(opts.prefix || '')}">${esc(final)}</div>`;
  }

  /* ---------------- Tło: rozmyte aury (wygląd zależy od palety karty) ---------------- */
  function deco(i) {
    const v = `v${i % 4}`;
    return `<i class="aura aura--a ${v}"><b></b></i><i class="aura aura--b ${v}"><b></b></i>`;
  }
  const LW = (s) => Math.max(1, ...String(s).split(/\s+/).map((w) => [...w].length)); // najdłuższe słowo (do dopasowania wielkości)
  const D0 = 380; // karta najpierw wjeżdża (to samo co --d0 w CSS)
  const ICON = {
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>',
    pause: '<svg class="i-pause" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6.5" y="5" width="3.6" height="14" rx="1.2"/><rect x="13.9" y="5" width="3.6" height="14" rx="1.2"/></svg><svg class="i-play" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2z"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
    up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
    soundOn: '<svg class="i-on" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
    soundOff: '<svg class="i-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M16 10l5 5M21 10l-5 5"/></svg>',
    note: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9 17.5a3 3 0 1 1-2-2.83V5.6a1 1 0 0 1 .76-.97l10-2.5A1 1 0 0 1 19 3.1v11.4a3 3 0 1 1-2-2.83V7.3l-8 2z"/></svg>',
  };

  /* ---------------- Muzyka z rozmów ----------------
   * Piosenki z linków (Spotify, YouTube, Apple Music) są szukane dopiero, gdy ktoś włączy dźwięk:
   * tytuł z oEmbed Spotify / YouTube, 30-sekundowy fragment i okładka z wyszukiwarki iTunes.
   * Bez włączenia dźwięku strona nie łączy się z żadną z tych usług. */
  const Music = (() => {
    const cache = new Map();
    const norm = (s) => String(s || '').toLowerCase().replace(/ł/g, 'l').normalize('NFKD').replace(/[̀-ͯ]/g, '')
      .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\s[-–—]\s.*$/, '').replace(/\s(?:feat|ft)\.?\s.*$/, '')
      .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    // Wersje dla dzieci, karaoke, covery „w stylu”: prawie nigdy nie o to chodzi
    const BAD = /karaoke|lullab|tribute|kidz bop|rockabye|instrumental|made famous|in the style of|piano version|8-bit|workout|sleep|remix/i;
    // Inne wersje tego samego utworu: (Live), (Mandarin Version), [Sped Up]…
    const VER = /[([][^)\]]*\b(?:version|versi[oó]n|remix|live|acoustic|edit|mix|mandarin|spanish|english|sped|slowed|demo|remaster\w*)\b/i;
    async function getJSON(url, ms) {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), ms || 8000);
      try {
        const r = await fetch(url, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
        if (!r.ok) throw new Error(String(r.status));
        return await r.json();
      } finally { clearTimeout(t); }
    }
    async function toDataUrl(url) {
      const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!r.ok) throw new Error(String(r.status));
      const blob = await r.blob();
      return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob); });
    }
    const search = (q) => `https://itunes.apple.com/search?media=music&entity=song&limit=15&country=PL&term=${encodeURIComponent(q)}`;
    const art = (u) => (u ? u.replace(/\/\d+x\d+bb\./, '/400x400bb.') : null);
    function pick(results, title, artist, minRepeat) {
      const nt = norm(title);
      const na = norm(artist);
      const cands = [];
      (results || []).forEach((r, i) => {
        if (!r || !r.previewUrl || r.kind !== 'song') return;
        const rt = norm(r.trackName);
        const ra = norm(r.artistName);
        let ts = 0;
        if (rt === nt) ts = 4; else if (nt && (rt.startsWith(nt) || nt.startsWith(rt))) ts = 2; else if (nt && (rt.includes(nt) || nt.includes(rt))) ts = 1;
        let as = 0;
        if (na) { if (ra === na) as = 3; else if (ra.includes(na) || na.includes(ra)) as = 2; else if (na.split(' ').some((w) => w.length > 2 && ra.includes(w))) as = 1; }
        const bad = BAD.test(`${r.trackName} ${r.artistName} ${r.collectionName}`) && !BAD.test(title || '');
        const ver = VER.test(r.trackName) && !VER.test(title || '');
        cands.push({ r, i, ts, as, ra, bad, ver, s: ts + as - (bad ? 3 : 0) - (ver ? 1.5 : 0) - i * 0.01 });
      });
      if (!cands.length) return null;
      if (!na) {
        // Bez wykonawcy: oryginał zwykle ma kilka wydań (album, deluxe, składanka), covery po jednym
        let exact = cands.filter((x) => x.ts === 4 && !x.bad && !x.ver);
        if (!exact.length) exact = cands.filter((x) => x.ts === 4 && !x.bad);
        if (exact.length) {
          const cnt = new Map();
          exact.forEach((x) => cnt.set(x.ra, (cnt.get(x.ra) || 0) + 1));
          const [top, times] = [...cnt.entries()].sort((a, b) => b[1] - a[1] || exact.findIndex((x) => x.ra === a[0]) - exact.findIndex((x) => x.ra === b[0]))[0];
          if (times < (minRepeat || 1)) return null; // każdy wykonawca po razie: nie wiadomo, który to ten
          const hit = exact.find((x) => x.ra === top);
          return { r: hit.r, s: 4 };
        }
        if (minRepeat > 1) return null;
      }
      return cands.sort((a, b) => b.s - a.s)[0];
    }
    /* Okładka jako mały obrazek 12×12: ta sama okładka w Spotify i iTunes daje prawie te same kolory */
    async function coverVec(src) {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = 12;
      c.height = 12;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, 12, 12);
      return g.getImageData(0, 0, 12, 12).data;
    }
    function coverSim(a, b) {
      let d = 0;
      for (let i = 0; i < a.length; i += 4) d += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
      return 1 - d / ((a.length / 4) * 3 * 255);
    }
    async function coverMatch(results, title, spVec) {
      const nt = norm(title);
      const cands = (results || []).filter((r) => r && r.previewUrl && r.kind === 'song' && r.artworkUrl100 && (norm(r.trackName) === nt || norm(r.trackName).startsWith(nt))).slice(0, 6);
      let best = null;
      for (const r of cands) {
        try {
          const v = await coverVec(await toDataUrl(r.artworkUrl100));
          const sim = coverSim(spVec, v);
          if (!best || sim > best.sim) best = { r, sim };
        } catch (err) { /* okładka się nie wczytała */ }
      }
      return best && best.sim >= 0.86 ? best.r : null;
    }
    const fromItunes = (r) => ({ title: r.trackName, artist: r.artistName, cover: art(r.artworkUrl100), preview: r.previewUrl });
    async function resolveOne(song) {
      const src = song.k.slice(0, 2);
      const id = song.k.slice(3);
      let out = null;
      if (src === 'am') {
        const j = await getJSON(`https://itunes.apple.com/lookup?id=${encodeURIComponent(id)}&entity=song&country=PL`);
        const r = (j.results || []).find((x) => x.previewUrl);
        if (r) out = fromItunes(r);
      } else if (src === 'sp' || src === 'sl') {
        // Link do konkretnego utworu: gra dokładnie on (oficjalny odtwarzacz Spotify), iTunes tylko jako zapas
        let spId = src === 'sp' ? id : null;
        let title = null;
        let artist = null;
        let cover = null;
        if (song.t) { const p = song.t.split(/\s[·•–—-]\s/); title = p[0]; artist = p[1] || null; }
        try {
          const link = src === 'sp' ? `https://open.spotify.com/track/${id}` : `https://spotify.link/${id}`;
          const o = await getJSON(`https://open.spotify.com/oembed?url=${encodeURIComponent(link)}`);
          if (o.title) title = o.title;
          cover = o.thumbnail_url || null;
          const m = /\/embed\/track\/([A-Za-z0-9]{22})/.exec(`${o.iframe_url || ''} ${o.html || ''}`);
          if (m) spId = m[1];
          else if (src === 'sl') return null; // skrócony link do albumu albo playlisty
        } catch (err) { /* bez tytułu ze Spotify zostaje podgląd linku */ }
        if (!title || !spId) return null;
        // Spotify nie podaje przeglądarce wykonawcy. Bierzemy go z iTunes tylko wtedy, gdy na pewno chodzi o ten sam utwór:
        // okładka wygląda tak samo albo ten sam wykonawca ma ten tytuł w kilku wydaniach. Inaczej wykonawcy nie pokazujemy.
        let fb = null;
        let coverData = null;
        try { if (cover) coverData = await toDataUrl(cover); } catch (err) { coverData = null; }
        try {
          const j = await getJSON(search(artist ? `${title} ${artist}` : title));
          if (coverData) { try { fb = await coverMatch(j.results, title, await coverVec(coverData)); } catch (err) { fb = null; } }
          if (!fb) { const b = pick(j.results, title, artist, artist ? 1 : 2); if (b && b.s >= 2) fb = b.r; }
        } catch (err) { /* bez iTunes */ }
        out = {
          title,
          artist: artist || (fb ? fb.artistName : ''),
          cover: coverData || cover || (fb ? art(fb.artworkUrl100) : null),
          preview: fb ? fb.previewUrl : null,
          sp: spId,
        };
      } else if (src === 'yt') {
        const o = await getJSON(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`);
        let title = String(o.title || '');
        let artist = String(o.author_name || '').replace(/\s*-\s*topic$/i, '').replace(/vevo$/i, '').trim();
        const m = title.match(/^(.+?)\s[-–—|]\s(.+)$/);
        if (m) { artist = m[1]; title = m[2]; }
        title = title.replace(/\([^)]*\)|\[[^\]]*\]|【[^】]*】/g, ' ').replace(/\s[|｜].*$/, '').replace(/\s+/g, ' ').trim();
        const bare = title.replace(/\s(?:m\/v|mv|official|oficjaln\w*|lyrics?|teledysk|visuali[sz]er|4k|hd)\b.*$/i, '').trim();
        if (bare.length >= 2) title = bare;
        if (!title) return null;
        const j = await getJSON(search(`${artist} ${title}`));
        const b = pick(j.results, title, artist);
        if (b && b.s >= 5) out = fromItunes(b.r); // tylko gdy zgadza się i tytuł, i wykonawca: to na pewno piosenka
      }
      if (out && out.cover && /^https:\/\//.test(out.cover)) {
        try { out.cover = await toDataUrl(out.cover); } catch (err) { /* zostaje adres */ }
      }
      return out;
    }
    async function resolve(songs) {
      const out = new Array(songs.length).fill(null);
      let next = 0;
      const run = async () => {
        while (next < songs.length) {
          const k = next++;
          const s = songs[k];
          if (!cache.has(s.k)) {
            let r = null;
            try { r = await resolveOne(s); } catch (err) { r = null; }
            cache.set(s.k, r);
          }
          out[k] = cache.get(s.k);
        }
      };
      await Promise.all([run(), run(), run()]);
      return out;
    }
    return { resolve };
  })();

  const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
  function makePlayer(onState) {
    /* Dwa tory <audio> pozwalają płynnie wyciszyć poprzedni utwór, gdy wchodzi kolejny (equal-power crossfade). */
    const mkDeck = () => {
      const el = new Audio();
      el.preload = 'auto';
      return { el, vol: 0, raf: 0, fadingEnd: false };
    };
    const decks = [mkDeck(), mkDeck()];
    let activeDeck = 0;
    let pendingDeck = null;
    const canVol = (() => {
      try {
        const el = decks[0].el;
        const prev = el.volume;
        el.volume = 0.5;
        const ok = Math.abs(el.volume - 0.5) < 0.05;
        el.volume = prev;
        return ok;
      } catch (err) { return false; }
    })();

    let list = [];
    let order = [];
    let pos = -1;
    let pendingPos = -1;
    let wanted = false;
    let mode = '';
    let fails = 0;
    let txId = 0;
    let spStopTimer = 0;

    const setVol = (d, v) => {
      const clamped = Math.max(0, Math.min(1, v));
      d.vol = clamped;
      try { d.el.volume = clamped; } catch (err) { /* iOS: głośność tylko przyciskami */ }
    };
    function rampDeck(d, to, dur, curve, onDone) {
      cancelAnimationFrame(d.raf);
      d.raf = 0;
      const from = d.vol;
      if (!canVol || !dur || Math.abs(to - from) < 0.005) {
        setVol(d, to);
        if (onDone) onDone();
        return;
      }
      const t0 = performance.now();
      const step = (now) => {
        const p = Math.min(1, Math.max(0, (now - t0) / dur));
        const k = curve === 'in' ? Math.sin(p * Math.PI * 0.5)
          : curve === 'out' ? 1 - Math.cos(p * Math.PI * 0.5)
          : p * p * (3 - 2 * p);
        setVol(d, from + (to - from) * k);
        if (p < 1) d.raf = requestAnimationFrame(step);
        else { d.raf = 0; if (onDone) onDone(); }
      };
      d.raf = requestAnimationFrame(step);
    }
    function stopDeck(d) {
      cancelAnimationFrame(d.raf);
      d.raf = 0;
      d.fadingEnd = false;
      d.el.pause();
      setVol(d, 0);
    }

    /* Spotify: oficjalny odtwarzacz (embed) w ukrytej ramce, sterowany tymi samymi wiadomościami co ich iFrame API.
     * Gra dokładnie utwór z linku: 30 s bez logowania, cały, gdy ktoś jest zalogowany do Spotify w tej przeglądarce.
     * Przy zmianie utworu nowy ładuje się w tle, a poprzedni gra aż nowy ruszy — bez ciszy między kartami. */
    let sf = null;
    let sfNext = null;
    let msgBound = false;
    function sfSend(inst, cmd) {
      if (!inst) return;
      if (inst.ready) { try { inst.el.contentWindow.postMessage({ command: cmd }, '*'); } catch (err) { /* nic */ } }
      else inst.q.push(cmd);
    }
    function sfDestroy(inst) {
      if (!inst) return;
      clearTimeout(inst.timer);
      try { inst.el.contentWindow.postMessage({ command: 'pause' }, '*'); } catch (err) { /* nic */ }
      inst.el.remove();
    }
    function sfSpawn(s, i, tx) {
      if (!msgBound) { window.addEventListener('message', onMsg); msgBound = true; }
      const el = document.createElement('iframe');
      el.setAttribute('allow', 'autoplay; encrypted-media');
      el.setAttribute('aria-hidden', 'true');
      el.setAttribute('tabindex', '-1');
      el.title = 'Spotify';
      el.style.cssText = 'position:fixed;left:-10000px;top:0;width:300px;height:152px;border:0;opacity:0;pointer-events:none';
      document.body.appendChild(el);
      const inst = { el, ready: false, q: ['play'], ok: false, end: false, timer: 0, track: s, idx: i, tx };
      el.src = `https://open.spotify.com/embed/track/${s.sp}?utm_source=iframe-api`;
      return inst;
    }
    function onMsg(e) {
      if (!e.data) return;
      const inst = sfNext && e.source === sfNext.el.contentWindow ? sfNext
        : sf && e.source === sf.el.contentWindow ? sf : null;
      if (!inst) return;
      const d = e.data;
      if (d.type === 'ready') {
        inst.ready = true;
        try { inst.el.contentWindow.postMessage({ command: 'load_complete_ack' }, '*'); } catch (err) { /* nic */ }
        const q = inst.q;
        inst.q = [];
        q.forEach((cmd) => sfSend(inst, cmd));
      }
      if (d.type === 'playback_update' && d.payload) {
        const p = d.payload;
        if (inst === sfNext) {
          if (!inst.ok && !p.isPaused && !p.isBuffering && p.position > 0) {
            if (!wanted || inst.tx !== txId) { sfDestroy(sfNext); sfNext = null; return; }
            inst.ok = true;
            fails = 0;
            clearTimeout(inst.timer);
            const prevSf = sf;
            const prevMode = mode;
            const prevDeck = decks[activeDeck];
            sf = sfNext;
            sfNext = null;
            mode = 'sp';
            pos = inst.idx;
            pendingPos = -1;
            if (prevSf) sfDestroy(prevSf);
            if (prevMode === 'au' && !prevDeck.el.paused) {
              rampDeck(prevDeck, 0, 800, 'out', () => stopDeck(prevDeck));
            }
            onState('on', inst.track, inst.idx);
          }
          return;
        }
        // Koniec utworu: pozycja dobiegła końca albo odtwarzacz sam się zatrzymał na początku
        if (inst === sf && mode === 'sp' && wanted && inst.ok && !inst.end && p.duration > 0 && (p.position >= p.duration - 1200 || (p.isPaused && p.position === 0))) {
          inst.end = true;
          const curSf = sf;
          setTimeout(() => { if (wanted && mode === 'sp' && sf === curSf && !sfNext) next(); }, 700);
        }
      }
    }

    function playAudio(s, i, tx) {
      const outIdx = activeDeck;
      const outDeck = decks[outIdx];
      const wasAu = mode === 'au' && !outDeck.el.paused;
      const inIdx = wasAu ? 1 - outIdx : outIdx;
      const inDeck = decks[inIdx];
      stopDeck(inDeck);
      pendingDeck = inDeck;
      inDeck.el.src = s.preview;
      setVol(inDeck, 0);
      let started = false;
      const begin = () => {
        if (started) return;
        if (!wanted) { stopDeck(inDeck); return; }
        if (tx !== txId) return;
        started = true;
        inDeck.el.removeEventListener('playing', begin);
        fails = 0;
        const prevSf = sf;
        const prevMode = mode;
        activeDeck = inIdx;
        pendingDeck = null;
        mode = 'au';
        pos = i;
        pendingPos = -1;
        inDeck.fadingEnd = false;
        if (wasAu) {
          if (canVol) {
            rampDeck(inDeck, 0.9, 1100, 'in');
            rampDeck(outDeck, 0, 1100, 'out', () => stopDeck(outDeck));
          } else {
            setVol(inDeck, 0.9);
            stopDeck(outDeck);
          }
        } else {
          rampDeck(inDeck, 0.9, prevMode === 'sp' ? 900 : 700, 'in');
          if (prevSf) {
            sf = null;
            clearTimeout(spStopTimer);
            spStopTimer = setTimeout(() => sfDestroy(prevSf), canVol ? 350 : 0);
          }
        }
        onState('on', s, i);
      };
      inDeck.el.addEventListener('playing', begin, { once: true });
      const p = inDeck.el.play();
      const ok = () => {
        if (!wanted) { stopDeck(inDeck); return; }
        if (tx !== txId) return;
        if (inDeck.el.readyState >= 3) begin();
      };
      if (p && p.then) {
        p.then(ok).catch(() => {
          inDeck.el.removeEventListener('playing', begin);
          if (tx !== txId) return;
          pendingDeck = null;
          pendingPos = -1;
          wanted = false;
          onState('blocked', s, i);
        });
      } else ok();
    }
    function failed() {
      // Nic nie zagrało: przechodzimy dalej, a gdy żaden utwór nie ruszył, prosimy o dotknięcie głośnika
      const badIdx = pendingPos >= 0 ? pendingPos : pos;
      pendingPos = -1;
      pendingDeck = null;
      fails++;
      if (fails >= order.length) { wanted = false; onState('blocked', list[badIdx], badIdx); return; }
      const from = order.indexOf(badIdx);
      playAt(order[(from + 1) % order.length], true);
    }
    function playAt(i, force) {
      const s = list[i];
      if (!s || !(s.sp || s.preview)) return;
      if (!force && wanted) {
        if (pendingPos === i) return;
        if (pendingPos < 0 && pos === i) return;
      }
      const tx = ++txId;
      clearTimeout(spStopTimer);
      if (sfNext) { sfDestroy(sfNext); sfNext = null; }
      if (pendingDeck && pendingDeck !== decks[activeDeck]) stopDeck(pendingDeck);
      pendingDeck = null;
      pendingPos = i;
      wanted = true;
      if (s.sp) {
        sfNext = sfSpawn(s, i, tx);
        sfNext.timer = setTimeout(() => {
          if (!sfNext || sfNext.ok || !wanted || sfNext.tx !== tx) return;
          sfDestroy(sfNext);
          sfNext = null;
          if (s.preview) playAudio(s, i, tx); else failed(); // np. iPhone nie pozwolił ramce zagrać
        }, 6000);
        return;
      }
      playAudio(s, i, tx);
    }
    function next() {
      if (!order.length) return;
      const curIdx = pendingPos >= 0 ? pendingPos : pos;
      const from = order.indexOf(curIdx);
      playAt(order[(from + 1) % order.length], true);
    }
    decks.forEach((d) => {
      d.el.addEventListener('ended', () => {
        if (d === decks[activeDeck] && wanted && mode === 'au' && pendingPos < 0) next();
      });
      d.el.addEventListener('error', () => {
        if (!wanted || !d.el.getAttribute('src') || d.el.src === SILENT) return;
        if (d === pendingDeck || (d === decks[activeDeck] && mode === 'au' && pendingPos < 0)) failed();
      });
      d.el.addEventListener('timeupdate', () => {
        if (d !== decks[activeDeck] || !wanted || mode !== 'au' || d.fadingEnd || pendingPos >= 0) return;
        if (d.el.duration > 3 && d.el.duration - d.el.currentTime < 1.8) {
          d.fadingEnd = true;
          if (order.length > 1) next();
          else rampDeck(d, 0, 1500, 'out');
        }
      });
    });
    return {
      unlock() {
        decks.forEach((d) => {
          try { d.el.src = SILENT; const p = d.el.play(); if (p && p.catch) p.catch(() => {}); } catch (err) { /* nic */ }
        });
      },
      setList(l) {
        list = l || [];
        const seen = new Set();
        order = [];
        list.forEach((s, i) => {
          if (!s || !(s.sp || s.preview)) return;
          const key = (s.sp || `${s.title || ''}|${s.artist || ''}`).toLowerCase().trim();
          if (key && seen.has(key)) return;
          if (key) seen.add(key);
          order.push(i);
        });
      },
      has: () => order.length > 0,
      play(i) { fails = 0; playAt(i == null ? order[0] : i); },
      pause() {
        wanted = false;
        txId++;
        pendingPos = -1;
        clearTimeout(spStopTimer);
        if (sfNext) { sfDestroy(sfNext); sfNext = null; }
        if (pendingDeck && pendingDeck !== decks[activeDeck]) stopDeck(pendingDeck);
        pendingDeck = null;
        if (mode === 'sp') {
          sfSend(sf, 'pause');
          decks.forEach(stopDeck);
        } else {
          const curDeck = decks[activeDeck];
          stopDeck(decks[1 - activeDeck]);
          rampDeck(curDeck, 0, 320, 'out', () => { if (!wanted) curDeck.el.pause(); });
        }
      },
      resume() {
        if (pos < 0) { playAt(order[0]); return; }
        wanted = true;
        txId++;
        if (mode === 'sp' && sf) { sfSend(sf, 'resume'); onState('on', list[pos], pos); return; }
        const curDeck = decks[activeDeck];
        const p = curDeck.el.play();
        const ok = () => { rampDeck(curDeck, 0.9, 500, 'in'); onState('on', list[pos], pos); };
        if (p && p.then) p.then(ok).catch(() => { wanted = false; onState('blocked', list[pos], pos); }); else ok();
      },
      stop() {
        wanted = false;
        txId++;
        pendingPos = -1;
        pendingDeck = null;
        clearTimeout(spStopTimer);
        decks.forEach((d) => {
          stopDeck(d);
          d.el.removeAttribute('src');
          try { d.el.load(); } catch (err) { /* nic */ }
        });
        if (sfNext) { sfDestroy(sfNext); sfNext = null; }
        if (sf) { sfDestroy(sf); sf = null; }
        if (msgBound) { window.removeEventListener('message', onMsg); msgBound = false; }
      },
      get current() { return pos >= 0 ? list[pos] : null; },
      get index() { return pos; },
      get order() { return order; },
    };
  }

  /* ---------------- Teksty zależne od rodzaju rozmowy ---------------- */
  function ctx(S) {
    const all = S.year === 'all';
    const firstYear = new Date(S.range.firstEver).getFullYear();
    const P = S.people;
    return {
      all,
      Y: all ? 'cały czas' : String(S.year),
      inY: all ? `Od ${firstYear}` : `W ${S.year}`,
      group: S.group,
      where: S.group ? 'w tej grupie' : 'w waszej rozmowie',
      P,
      A: P[0],
      B: P[1],
      duo: P.length === 2,
      names: S.group ? S.title : P.length >= 2 ? `${P[0].short} & ${P[1].short}` : P[0].short,
    };
  }

  /* ---------------- Wspólne elementy kart ---------------- */
  function heatRows(H) {
    const start = toDate(H.start);
    const max = Math.max(1, ...H.days);
    let rows = '';
    let idx = 0;
    for (let mo = 0; mo < 12; mo++) {
      const dim = new Date(start.getFullYear(), mo + 1, 0).getDate();
      let cells = '';
      for (let d = 0; d < dim; d++, idx++) {
        const n = H.days[idx] || 0;
        const future = idx >= H.cutoff;
        let attr;
        if (future) attr = 'data-l="f" style="--i:' + idx + ';--o:1;--s:0.55"';
        else if (!n) attr = 'data-l="0" style="--i:' + idx + ';--o:1;--s:0.5"';
        else {
          const lv = Math.min(1, Math.sqrt(n / max));
          attr = `style="--i:${idx};--o:${(0.35 + lv * 0.65).toFixed(2)};--s:${(0.62 + lv * 0.38).toFixed(2)}"`;
        }
        cells += `<i ${attr}></i>`;
      }
      rows += `<div class="year__row"><span>${MONTH_SHORT[mo]}</span>${cells}</div>`;
    }
    return rows;
  }
  function clockSvg(S) {
    const max = Math.max(1, ...S.byHour);
    const R0 = 34;
    const R1 = 49;
    let lines = '';
    S.byHour.forEach((n, h) => {
      const a = (h / 24) * Math.PI * 2 - Math.PI / 2;
      const len = Math.max(1.5, (n / max) * (R1 - R0));
      const x1 = 50 + Math.cos(a) * R0;
      const y1 = 50 + Math.sin(a) * R0;
      const x2 = 50 + Math.cos(a) * (R0 + len);
      const y2 = 50 + Math.sin(a) * (R0 + len);
      const cls = h === S.peakHour ? 'is-peak' : h < 5 ? 'is-night' : '';
      lines += `<line class="${cls}" x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" pathLength="1" stroke-dasharray="1" style="--i:${h};--len:1;stroke-width:3.4"/>`;
    });
    const labels = [[0, '0'], [6, '6'], [12, '12'], [18, '18']].map(([h, t]) => {
      const a = (h / 24) * Math.PI * 2 - Math.PI / 2;
      return `<text x="${(50 + Math.cos(a) * 55).toFixed(1)}" y="${(50 + Math.sin(a) * 55 + 1.6).toFixed(1)}" text-anchor="middle" style="font-size:4.6px">${t}</text>`;
    }).join('');
    return `<div class="clock" style="--d:500ms">
        <svg viewBox="0 0 100 100" aria-hidden="true">${lines}${labels}</svg>
        <div class="clock__mid"><div class="hero" data-a="stretch" style="--d:1300ms;--chars:5">${S.peakHour}:00</div></div>
      </div>`;
  }
  function monthBars(S) {
    const series = S.months;
    const max = Math.max(...series.map((x) => x.n));
    const isYears = S.monthsMode === 'years';
    return series.map((x, i) => `<div class="${i === S.bestMonth ? 'is-best' : ''}" style="--i:${i}"><b style="--v:${(x.n / max).toFixed(4)}"></b><span>${isYears ? esc(String(x.label).slice(2)) : MONTH_INI[i]}</span></div>`).join('');
  }
  function podium(list) {
    const [e1, e2, e3, ...rest] = list;
    const col = (e, d) => `<div><span class="e" data-a="pop" style="--d:${d + 500}ms">${esc(e.e)}</span><span class="col" style="--d:${d}ms">${fmt(e.n)}</span></div>`;
    return `<div class="podium">${col(e2, 900)}${col(e1, 1300)}${col(e3, 600)}</div>
      ${rest.length ? `<div class="rest" data-a="rise" style="--d:2200ms">${rest.map((e) => `<span><span class="e2">${esc(e.e)}</span>${fmt(e.n)}</span>`).join('')}</div>` : ''}`;
  }
  function mediaItems(m) {
    return [
      [m.photos, 'zdjęcie', 'zdjęcia', 'zdjęć'],
      [m.mixed, 'zdjęcie lub film', 'zdjęcia lub filmy', 'zdjęć lub filmów'],
      [m.videos, 'film', 'filmy', 'filmów'],
      [m.audio, 'głosówka', 'głosówki', 'głosówek'],
      [m.gifs, 'GIF', 'GIF-y', 'GIF-ów'],
      [m.stickers, 'naklejka', 'naklejki', 'naklejek'],
      [m.links, 'link', 'linki', 'linków'],
    ].filter((x) => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 6);
  }
  function mediaTiles(items) {
    return items.map((x, i) => `<div class="tile" data-a="rise" style="--d:${500 + i * 160}ms">${counter(x[0], { d: 500 + i * 160, a: 'fade' })}<p>${plural(x[0], x[1], x[2], x[3])}</p></div>`).join('');
  }
  function phraseRows(list) {
    return list.slice(0, 4).map((p, i) => `
        <div class="row" data-a="rise" style="--d:${600 + i * 420}ms"><span class="bubble">${esc(p.t)}</span><span class="cnt">${fmt(p.n)} ${plural(p.n, 'raz', 'razy', 'razy')}</span></div>`).join('');
  }
  function yoyChip(S) {
    if (!S.yoy) return '';
    const ch = Math.round(Math.abs(S.yoy.change) * 100);
    return ch >= 1
      ? `<span class="chip" data-a="pop" style="--d:2600ms">o ${ch}% ${S.yoy.change > 0 ? 'więcej' : 'mniej'} niż w ${S.yoy.prevYear}</span>`
      : `<span class="chip" data-a="pop" style="--d:2600ms">tyle samo co w ${S.yoy.prevYear}</span>`;
  }

  /* ---------------- Piosenki z rozmów ---------------- */
  const SRC_LABEL = { sp: 'Spotify', sl: 'Spotify', yt: 'YouTube', am: 'Apple Music' };
  const splitHint = (t) => (t ? String(t).split(/\s[·•–—-]\s/) : []);
  function songRows(S) {
    const R = S._music || null;
    let list = S.songs.map((x, i) => ({ x, r: R ? R[i] : null, i, n: x.n }));
    if (R) {
      list = list.filter((o) => o.r || !/^(yt|sl):/.test(o.x.k)); // filmy z YouTube, które nie są piosenkami, i linki do albumów znikają
      const seen = new Map();
      list = list.filter((o) => {
        const key = o.r ? (o.r.sp || `${o.r.title}|${o.r.artist}`).toLowerCase() : o.x.k;
        if (seen.has(key)) { seen.get(key).n += o.n; return false; }
        seen.set(key, o);
        return true;
      }).sort((p, q) => q.n - p.n);
    }
    return list.slice(0, 5).map((o, j) => {
      const { x, r } = o;
      const hint = splitHint(x.t);
      const title = r ? r.title : hint[0] || SRC_LABEL[x.k.slice(0, 2)];
      const sub = (r && r.artist) || hint[1] || (x.s ? `od: ${x.s}` : SRC_LABEL[x.k.slice(0, 2)] || 'z Twoich wiadomości');
      return `<button class="song${r && (r.sp || r.preview) ? '' : ' is-mute'}" data-song="${o.i}" data-a="rise" style="--d:${450 + j * 130}ms">
          <span class="song__n">${j + 1}</span>
          <span class="song__cover">${r && r.cover ? `<img src="${esc(r.cover)}" alt="" referrerpolicy="no-referrer">` : ICON.note}</span>
          <span class="song__t"><b>${esc(title)}</b><small>${esc(sub)}</small></span>
          <span class="song__c">${fmt(o.n)}×</span>
        </button>`;
    }).join('');
  }
  function songsCard(S, head) {
    if (!S.songs || !S.songs.length) return null;
    const R = S._music;
    const n = S.songLinks || S.songs.reduce((a, x) => a + x.n, 0);
    return `
      <div class="lead">${words(head)}</div>
      <p class="txt" data-a="rise" style="--d:300ms"><b>${fmt(n)}</b> ${plural(n, 'link', 'linki', 'linków')} do muzyki w wiadomościach.${R ? ' Dotknij, aby zmienić utwór.' : ''}</p>
      <div class="songs">${songRows(S)}</div>
      ${R ? '' : `<button class="act act--main songs__on" data-ui="sound" data-a="rise" style="--d:1200ms">${ICON.soundOn}<span>Włącz muzykę</span></button>
      <p class="note songs__note" data-a="rise" style="--d:1400ms">Strona poszuka tych piosenek w Spotify, YouTube i iTunes i zagra 30-sekundowe fragmenty. Bez włączenia nic nie jest wysyłane.</p>`}
    `;
  }

  /* ---------------- Podsumowanie: plakaty jak „Your Year in Music” ---------------- */
  const pcell = (h, body) => `<div class="pc"><h4>${h}</h4>${body}</div>`;
  const pbig = (v, small) => `<p class="pc__big" style="--len:${LW(String(v).replace(/<[^>]*>/g, '').replace(/&[a-z#0-9]+;/gi, 'x'))}">${v}</p>${small ? `<p class="pc__small">${small}</p>` : ''}`;
  const plist = (arr) => `<ol class="pc__list">${arr.map((x, i) => `<li><span>${i + 1}</span><b>${x}</b></li>`).join('')}</ol>`;
  const POSTER_LOGO = '<svg class="poster__logo" viewBox="0 0 28 28" aria-hidden="true"><path d="M14 2.5C7.4 2.5 2 7.4 2 13.6c0 3.4 1.6 6.5 4.2 8.5v3.9l3.8-2.1c1.3.4 2.6.6 4 .6 6.6 0 12-4.9 12-11S20.6 2.5 14 2.5z" fill="currentColor"/><circle cx="9.6" cy="13.8" r="1.7" fill="#161616"/><circle cx="14" cy="13.8" r="1.7" fill="#161616"/><circle cx="18.4" cy="13.8" r="1.7" fill="#161616"/></svg>';

  function posterYearArt(S) {
    const yr = S.year === 'all' ? 'ALL' : String(S.year);
    const series = (S.months && S.months.length ? S.months : Array.from({ length: 12 }, () => ({ n: 1 }))).slice(-12);
    const max = Math.max(1, ...series.map((x) => x.n || 0));
    const bars = series.map((x, i) => {
      const h = Math.max(14, Math.round(((x.n || 0) / max) * 100));
      const best = i === S.bestMonth || (S.months && S.months.length > 12 && i === series.length - 1);
      return `<i class="${best ? 'is-peak' : ''}" style="--h:${h}%"></i>`;
    }).join('');
    return `<div class="poster__art art--year">
      <div class="pcover">
        <div class="pcover__yr" style="--chars:${yr.length}">${esc(yr)}</div>
        <div class="pcover__bars" aria-hidden="true">${bars}</div>
        <div class="pcover__meta">${fmt(S.total)} ${plural(S.total, 'wiadomość', 'wiadomości', 'wiadomości')}</div>
      </div>
    </div>`;
  }

  function posterClockSvg(S) {
    const byH = S.byHour && S.byHour.length === 24 ? S.byHour : Array(24).fill(1);
    const max = Math.max(1, ...byH);
    const lines = byH.map((n, h) => {
      const a = (h / 24) * Math.PI * 2 - Math.PI / 2;
      const r0 = 26;
      const r1 = r0 + Math.max(4, (n / max) * 19);
      const x1 = (50 + Math.cos(a) * r0).toFixed(1);
      const y1 = (50 + Math.sin(a) * r0).toFixed(1);
      const x2 = (50 + Math.cos(a) * r1).toFixed(1);
      const y2 = (50 + Math.sin(a) * r1).toFixed(1);
      const cls = h === S.peakHour ? 'is-peak' : h < 5 ? 'is-night' : '';
      return `<line class="${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    }).join('');
    return `<svg viewBox="0 0 100 100" aria-hidden="true">${lines}</svg><span class="tile-clock__h">${S.peakHour}:00</span>`;
  }

  function posterHeatSvg(S) {
    const days = S.heat && Array.isArray(S.heat.days) && S.heat.days.length ? S.heat.days : Array(100).fill(1);
    const cols = 10;
    const rows = 10;
    const total = cols * rows;
    const vals = [];
    for (let i = 0; i < total; i++) {
      const a = Math.floor((i * days.length) / total);
      const b = Math.max(a + 1, Math.floor(((i + 1) * days.length) / total));
      let sum = 0;
      for (let k = a; k < b; k++) sum += days[k] || 0;
      vals.push(sum / (b - a));
    }
    const max = Math.max(1, ...vals);
    const dots = vals.map((v, i) => {
      const cx = 11 + (i % cols) * 8.6;
      const cy = 11 + Math.floor(i / cols) * 8.6;
      const lv = v > 0 ? Math.sqrt(v / max) : 0;
      const r = lv > 0 ? (1.8 + lv * 1.9).toFixed(1) : '1.2';
      const fill = lv > 0.78 ? '#cdf06e' : lv > 0.42 ? '#a0a0f8' : lv > 0 ? '#5c58b8' : 'rgba(160,160,248,0.2)';
      return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="${fill}"/>`;
    }).join('');
    return `<svg viewBox="0 0 100 100" aria-hidden="true">${dots}</svg>`;
  }

  function posterCollageArt(S, data) {
    const topBubble = (S.phrases && S.phrases[0] && S.phrases[0].t)
      || (data && data.lead)
      || (S.words_top && S.words_top[0] && S.words_top[0].w)
      || `${fmt(S.total)}`;
    const botBubble = S.streak && S.streak.len >= 3
      ? `${fmt(S.streak.len)} ${plural(S.streak.len, 'dzień', 'dni', 'dni')} serii`
      : S.busiestDay ? `${fmt(S.busiestDay.n)} w 1 dzień` : `${S.peakHour}:00`;
    return `<div class="poster__art art--collage">
      <div class="ctile c0 tile-clock">${posterClockSvg(S)}</div>
      <div class="ctile c1 tile-heat">${posterHeatSvg(S)}</div>
      <div class="ctile c2 tile-chat">
        <span class="mc mc--in">${esc(topBubble)}</span>
        <span class="mc mc--out">${esc(botBubble)}</span>
        <span class="mc__dots" aria-hidden="true"><i></i><i></i><i></i></span>
      </div>
    </div>`;
  }

  function posterDiscArt(S, data) {
    const byH = S.byHour && S.byHour.length === 24 ? S.byHour : Array(24).fill(1);
    const max = Math.max(1, ...byH);
    const rays = [];
    for (let k = 0; k < 48; k++) {
      const h0 = Math.floor(k / 2);
      const h1 = (h0 + 1) % 24;
      const v = k % 2 === 0 ? byH[h0] : (byH[h0] + byH[h1]) * 0.5;
      const a = (k / 48) * Math.PI * 2 - Math.PI / 2;
      const r0 = 37;
      const r1 = r0 + Math.max(2.2, (v / max) * 10);
      const cls = h0 === S.peakHour ? 'is-peak' : (v / max) > 0.65 ? 'is-hi' : '';
      rays.push(`<line class="${cls}" x1="${(50 + Math.cos(a) * r0).toFixed(1)}" y1="${(50 + Math.sin(a) * r0).toFixed(1)}" x2="${(50 + Math.cos(a) * r1).toFixed(1)}" y2="${(50 + Math.sin(a) * r1).toFixed(1)}"/>`);
    }
    const label = (data && data.name) || 'Stały Bywalec';
    const sub = (data && data.sub) || `${S.peakHour}:00`;
    return `<div class="poster__art art--disc">
      <div class="pdisc">
        <svg viewBox="0 0 100 100" aria-hidden="true">${rays.join('')}</svg>
        <div class="pdisc__in">
          <span class="pdisc__name" style="--len:${LW(label)}">${esc(label)}</span>
          <span class="pdisc__sub">${esc(sub)}</span>
        </div>
      </div>
    </div>`;
  }

  function posterArt(S, kind, data) {
    if (kind === 'year') return posterYearArt(S);
    if (kind === 'collage') return posterCollageArt(S, data);
    return posterDiscArt(S, data);
  }
  function poster(S, p, i, domain) {
    return `<article class="poster" data-pal="${p.pal}" data-i="${i}">
        ${posterArt(S, p.art, p.artData)}
        <div class="poster__body">${p.rows.map((r) => `<div class="poster__row${r.length === 1 ? ' is-wide' : ''}">${r.join('')}</div>`).join('')}</div>
        <div class="poster__foot">${POSTER_LOGO}<span>${esc(String(domain).toUpperCase())}</span></div>
      </article>`;
  }
  function summaryDeck(S, P, opts) {
    const domain = (opts && opts.domain) || 'wrapped.situus.pl';
    return `<div class="sumx" data-k="0">
        <div class="sumx__titles" data-a="fade" style="--d:0ms">${P.map((p, i) => `<h2 class="sumx__h" data-pal="${p.pal}" data-i="${i}">${esc(p.title)}</h2>`).join('')}</div>
        <div class="sumx__track" data-a="rise" style="--d:120ms">${P.map((p, i) => poster(S, p, i, domain)).join('')}</div>
        <div class="sumx__dots" data-a="fade" style="--d:600ms">${P.map((p, i) => `<button data-dot="${i}" aria-label="Plakat ${i + 1} z ${P.length}"></button>`).join('')}</div>
        <p class="sumx__more" data-a="fade" style="--d:900ms">Przesuń po więcej…</p>
      </div>`;
  }
  const bestLabel = (S) => (S.bestMonth != null ? (S.monthsMode === 'years' ? String(S.months[S.bestMonth].label) : cap(MONTHS[S.bestMonth])) : 'brak');
  const daysTxt = (n) => `${fmt(n)} ${plural(n, 'dzień', 'dni', 'dni')}`;
  const msgsTxt = (n) => `${fmt(n)} ${plural(n, 'wiadomość', 'wiadomości', 'wiadomości')}`;
  const times = (n) => `${fmt(n)} ${plural(n, 'raz', 'razy', 'razy')}`;
  function styleRows(S, reactN, laughN) {
    const ph = S.phrases && S.phrases[0];
    const w = S.words_top && S.words_top[0];
    const rows = [];
    if (ph) rows.push([pcell('Tekst roku', pbig(`„${esc(ph.t)}”`, times(ph.n)))]);
    const r2 = [];
    if (w) r2.push(pcell('Słowo roku', pbig(esc(w.w), times(w.n))));
    if (laughN) r2.push(pcell('Śmiech', pbig(fmt(laughN), 'haha, xD, 😂')));
    if (r2.length < 2 && reactN) r2.push(pcell('Reakcje', pbig(fmt(reactN))));
    if (r2.length) rows.push(r2.slice(0, 2));
    return rows;
  }
  function chatPosters(S, c) {
    const allY = c.all;
    const em = S.emoji.slice(0, 5).map((e) => `${esc(e.e)} <small>${fmt(e.n)}</small>`);
    const ppl = S.people.slice(0, 5).map((p) => `${esc(p.short)} <small>${fmt(p.count)}</small>`);
    const shortOf = (name) => (S.people.find((p) => p.name === name) || { short: name }).short;
    const fast = S.people.filter((p) => p.respMedian != null).sort((a, b) => a.respMedian - b.respMedian)[0];
    const pers = S.personas.slice(0, c.group ? 3 : 2);
    return [
      { pal: 'coral', title: allY ? (c.group ? 'Ta grupa od początku' : 'Wasz Messenger od początku') : (c.group ? `Rok ${S.year} tej grupy` : `Wasz ${S.year} na Messengerze`),
        art: 'year',
        rows: [
          [pcell(c.group ? 'Najwięcej piszą' : 'Kto pisze więcej', plist(ppl)), em.length ? pcell('Top emoji', plist(em)) : pcell('Słowa', pbig(fmt(S.words)))],
          [pcell('Wiadomości', pbig(fmt(S.total))), pcell(`Najlepszy ${S.monthsMode === 'years' ? 'rok' : 'miesiąc'}`, pbig(esc(bestLabel(S))))],
        ] },
      { pal: 'night', title: c.group ? 'Najlepsze momenty grupy' : 'Wasze najlepsze momenty',
        art: 'collage', artData: { lead: S.people[0] && S.people[0].short },
        rows: [
          [pcell('Pierwsza wiadomość', pbig(dayLabel(S.first.ts, allY), `godz. ${timeLabel(S.first.ts)}`)), pcell(c.group ? 'Godzina grupy' : 'Wasza godzina', pbig(`${S.peakHour}:00`, WD_IN[S.favWeekday]))],
          [pcell('Rekordowy dzień', pbig(dayLabel(S.busiestDay.date, allY), msgsTxt(S.busiestDay.n))), pcell('Najdłuższa seria', pbig(daysTxt(S.streak.len), 'z rzędu'))],
        ] },
      { pal: 'lilac', title: c.group ? 'Styl tej grupy' : 'Wasz styl',
        art: 'disc', artData: { name: pers[0] ? pers[0].name : c.names, sub: fast ? durShort(fast.respMedian) : `${S.peakHour}:00` },
        rows: [
          [pers.length ? pcell('Typy rozmówców', plist(pers.map((p) => `${esc(p.name)} <small>${esc(shortOf(p.who))}</small>`))) : pcell('Słowa', pbig(fmt(S.words))),
            fast ? pcell('Najszybciej odpisuje', pbig(esc(fast.short), durShort(fast.respMedian))) : pcell('Emoji', pbig(fmt(S.emojiTotal)))],
          ...styleRows(S, S.reactions.total, S.laughs),
        ] },
    ];
  }
  function overallPosters(S, c) {
    const em = S.emoji.slice(0, 5).map((e) => `${esc(e.e)} <small>${fmt(e.n)}</small>`);
    const ppl = S.topPeople.slice(0, 5).map((p) => `${esc(p.short)}`);
    const p1 = S.topPeople[0];
    const tr = S.traits && S.traits[0];
    return [
      { pal: 'coral', title: c.all ? 'Twój Messenger od początku' : `Twój ${S.year} na Messengerze`,
        art: 'year',
        rows: [
          [ppl.length >= 2 ? pcell('Top osoby', plist(ppl)) : pcell('Rozmowy', pbig(fmt(S.chats.n))), em.length ? pcell('Top emoji', plist(em)) : pcell('Słowa', pbig(fmt(S.words)))],
          [pcell('Wiadomości', pbig(fmt(S.total))), pcell(`Najlepszy ${S.monthsMode === 'years' ? 'rok' : 'miesiąc'}`, pbig(esc(bestLabel(S))))],
        ] },
      { pal: 'night', title: 'Twoje najlepsze momenty',
        art: 'collage', artData: { lead: p1 ? p1.short : S.selfShort },
        rows: [
          [p1 ? pcell('Osoba roku', pbig(esc(p1.short), msgsTxt(p1.n))) : pcell('Od Ciebie', pbig(fmt(S.sent))), pcell('Twoja godzina', pbig(`${S.peakHour}:00`, WD_IN[S.favWeekday]))],
          [pcell('Rekordowy dzień', pbig(dayLabel(S.busiestDay.date, c.all), msgsTxt(S.busiestDay.n))), pcell('Najdłuższa seria', pbig(daysTxt(S.streak.len), 'z rzędu'))],
        ] },
      { pal: 'lilac', title: 'Twój styl pisania',
        art: 'disc', artData: { name: tr ? tr.name : 'Stały Bywalec', sub: S.resp && S.resp.you != null ? durShort(S.resp.you) : `${S.peakHour}:00` },
        rows: [
          [pcell('Typ rozmówcy', pbig(esc(tr ? tr.name : 'Stały Bywalec'))), S.resp && S.resp.you != null ? pcell('Odpisujesz w', pbig(durShort(S.resp.you))) : pcell('Emoji', pbig(fmt(S.emojiTotal)))],
          ...styleRows(S, S.reactions.given, S.laughs),
        ] },
    ];
  }
  function outroCard(c) {
    return `
      <div class="lead lead--xl">${words(c.all ? 'Uff, co to były za lata' : 'Uff, co to był za rok')}</div>
      <p class="txt" data-a="rise" style="--d:1300ms">Teraz czas się tym pochwalić.</p>
    `;
  }
  function moreCard(opts, overall) {
    if (opts && opts.standalone) {
      return `
        <div class="lead lead--xl">${words('To już wszystko')}</div>
        <p class="txt" data-a="rise" style="--d:900ms">Swoje Wrapped zrobisz na ${esc((opts && opts.domain) || 'wrapped.situus.pl')}.</p>
        <div class="actions" data-a="rise" style="--d:1300ms"><button class="act act--lime" data-act="replay">Obejrzyj jeszcze raz</button></div>`;
    }
    const another = opts && opts.onAnother;
    return `
      <div class="lead lead--xl">${words(overall ? 'Wrapped z jedną osobą' : 'Zobacz kolejną rozmowę')}</div>
      <p class="txt" data-a="rise" style="--d:900ms">${overall ? 'Wybierz rozmowę i zobacz, kto pisze więcej, kto szybciej odpisuje i jakie macie emoji.' : 'Każda rozmowa i każda grupa ma swoje Wrapped.'}</p>
      <div class="actions" data-a="rise" style="--d:1300ms">
        ${another ? `<button class="act act--lime" data-act="another">${overall ? 'Wybierz osobę' : 'Wybierz rozmowę'}</button>` : ''}
        <button class="act act--ghost" data-act="replay">Obejrzyj od początku</button>
      </div>`;
  }

  /* ---------------- Karty ---------------- */
  const CARDS = [];
  const card = (id, pal, fn, dur) => CARDS.push({ id, pal, fn, dur: dur || 7500 });

  card('intro', 'night', (S, c) => {
    const yr = c.all ? 'Od początku' : String(S.year);
    return `
    <div class="thread">
      <div class="bubble" data-a="rise" style="--d:150ms">${c.group ? 'Ile było tych wiadomości w grupie?' : 'Ej, ile było tych wiadomości w tym roku?'}</div>
      <div class="tb tb--soft" data-a="rise" data-tb data-wait="1100" style="--d:800ms;align-self:flex-end"><span class="tb__dots"><i></i><i></i><i></i></span><span class="tb__text">Zaraz zobaczysz</span></div>
    </div>
    <div class="intro-year" data-a="stretch-wide" style="--d:2200ms;--chars:${yr.length}">${esc(yr)}</div>
    <div class="big-name" style="--d:2700ms;--len:${LW(c.names)}">${words(c.names)}</div>
    <p class="txt" data-a="rise" style="--d:3300ms">Messenger Wrapped${c.group ? ` · ${S.peopleN || S.people.length} ${plural(S.peopleN || S.people.length, 'osoba', 'osoby', 'osób')} w grupie` : ''}</p>
  `;
  }, 6500);

  card('first', 'lilac', (S, c) => {
    const f = S.first;
    const mediaLabel = { photo: 'wysłane zdjęcie', video: 'wysłany film', mixed: 'wysłane zdjęcie lub film', audio: 'wiadomość głosowa', gif: 'wysłany GIF', sticker: 'naklejka', link: 'link' }[f.media] || 'załącznik';
    const short = (S.people.find((p) => p.name === f.s) || { short: f.s }).short;
    // Eksport zaczyna się w środku rozmowy: to nie jest prawdziwy początek
    const cut = !!S.cut && Math.abs(f.ts - S.cut) < 1000;
    const emojiOnly = !!f.t && f.t.length <= 12 && /^(\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|‍|️|\s)+$/u.test(f.t);
    return `
      <div class="lead">${words(cut ? 'Najstarsza wiadomość w pliku' : c.all ? 'Tak to się zaczęło' : `Tak zaczął się ${c.group ? 'ten' : 'wasz'} ${S.year}`)}</div>
      <div class="thread" style="margin-top:10px">
        <div class="who" data-a="fade" style="--d:600ms">${esc(short)}</div>
        <div class="tb tb--soft" data-a="rise" data-tb data-wait="1400" data-grow="bubble" style="--d:700ms"><span class="tb__dots"><i></i><i></i><i></i></span><span class="tb__text"></span></div>
        <div class="bubble ${emojiOnly ? 'bubble--emoji' : 'bubble--grad'}" data-a="${emojiOnly ? 'pop' : 'rise'}" data-after-tb style="--d:0ms;display:none">${f.t ? esc(f.t) : `<i>${mediaLabel}</i>`}</div>
      </div>
      <p class="txt" data-a="rise" style="--d:2400ms">${cap(dayLabel(f.ts, c.all))}, godz. ${timeLabel(f.ts)}.${cut ? ' Wcześniejszych wiadomości nie ma w eksporcie.' : ''}</p>
    `;
  });

  card('total', 'blue', (S, c) => {
    const per = S.perDay >= 1 ? `Średnio <b>${fmt(S.perDay, S.perDay < 10 ? 1 : 0)}</b> dziennie.` : `Średnio <b>${fmt(S.perDay * 7, 1)}</b> w tygodniu.`;
    return `
      <div class="lead">${words(`${c.inY} ${c.where} padło`)}</div>
      ${counter(S.total, { d: 500 })}
      <div class="unit" data-a="rise" style="--d:900ms">${plural(S.total, 'wiadomość', 'wiadomości', 'wiadomości')}</div>
      <p class="txt" data-a="rise" style="--d:1900ms">${per}</p>
      ${yoyChip(S)}
    `;
  });

  card('words', 'violet', (S, c) => {
    if (S.words < 120) return null;
    const pages = Math.round(S.words / 300);
    const longer = c.duo && Math.abs(c.A.avgWords - c.B.avgWords) >= 0.3 ? (c.A.avgWords > c.B.avgWords ? c.A : c.B) : null;
    return `
      <div class="lead">${words('To razem')}</div>
      ${counter(S.words, { d: 400 })}
      <div class="unit" data-a="rise" style="--d:800ms">${plural(S.words, 'słowo', 'słowa', 'słów')}</div>
      ${pages >= 2 ? `<p class="txt" data-a="rise" style="--d:1800ms">Po wydrukowaniu: książka na <b>${fmt(pages)} ${plural(pages, 'stronę', 'strony', 'stron')}</b>.</p>` : ''}
      ${longer ? `<p class="txt" data-a="rise" style="--d:2600ms">Dłuższe wiadomości pisze <b>${esc(longer.short)}</b>: średnio ${fmt(longer.avgWords, 1)} ${plural(longer.avgWords, 'słowo', 'słowa', 'słowa')} na wiadomość.</p>` : ''}
    `;
  });

  card('who', 'pink', (S, c) => {
    if (S.people.length < 2) return null;
    const list = S.people.slice(0, 5);
    const max = list[0].count;
    const tie = c.duo && Math.abs(c.A.share - c.B.share) < 0.02;
    const rows = list.map((p, i) => `
      <div class="duel__row ${i === 0 && !c.duo ? 'is-lead' : ''}" data-a="rise" style="--d:${2200 + i * 120}ms">
        <div class="duel__head"><span class="duel__name">${esc(p.short)}</span><span class="duel__val">${fmt(p.count)}</span></div>
        <div class="duel__track"><div class="duel__fill" style="--v:${(p.count / max).toFixed(4)};--d:${2300 + i * 120}ms"></div></div>
      </div>`).join('');
    return `
      <div class="lead">${words(c.group ? 'Kto pisze najwięcej?' : 'Kto pisze więcej?')}</div>
      <div><div class="tb" data-a="rise" data-tb data-wait="1100" style="--d:500ms"><span class="tb__dots"><i></i><i></i><i></i></span><span class="tb__text">${tie ? 'Remis!' : esc(list[0].short)}</span></div></div>
      <div class="duel">${rows}</div>
      <p class="txt" data-a="rise" style="--d:3100ms">${tie
        ? `Piszecie praktycznie po równo: <b>${pct(c.A.share)}%</b> do <b>${pct(c.B.share)}%</b>.`
        : `<b>${esc(list[0].short)}</b> to ${fmt(list[0].share * 100, 1)}% wszystkich wiadomości${c.group ? ' w grupie' : ''}.`}</p>
    `;
  });

  card('months', 'coral', (S, c) => {
    const series = S.months;
    const nonzero = series.filter((x) => x.n > 0).length;
    if (S.bestMonth == null || nonzero < 2) return null;
    const best = series[S.bestMonth];
    const isYears = S.monthsMode === 'years';
    return `
      <div class="lead">${words(isYears ? 'Najlepszy rok' : 'Najgorętszy miesiąc')}</div>
      <div class="big-name" data-a="stretch" style="--d:500ms;--len:${LW(isYears ? best.label : MONTHS[S.bestMonth])}">${isYears ? esc(best.label) : cap(MONTHS[S.bestMonth])}</div>
      <p class="txt" data-a="rise" style="--d:900ms"><b>${fmt(best.n)}</b> ${plural(best.n, 'wiadomość', 'wiadomości', 'wiadomości')}.</p>
      <div class="bars" style="--n:${series.length};--d:1200ms;margin-top:8px">${monthBars(S)}</div>
      <p class="txt" data-a="rise" style="--d:2400ms">Rekordowy dzień: <b>${dayLabel(S.busiestDay.date, isYears)}</b>, ${fmt(S.busiestDay.n)} ${plural(S.busiestDay.n, 'wiadomość', 'wiadomości', 'wiadomości')}.</p>
    `;
  }, 8000);

  card('days', 'lilac', (S, c) => {
    const H = S.heat;
    const cutThisYear = !c.all && !!S.cut && new Date(S.cut).getFullYear() === S.year;
    const of = c.all
      ? `w ${H.year}. Od początku: ${fmt(S.activeDays)} ${plural(S.activeDays, 'dzień', 'dni', 'dni')} z wiadomościami.`
      : cutThisYear
        ? `na ${fmt(S.periodDays)} ${plural(S.periodDays, 'dzień', 'dni', 'dni')} od ${dayLabel(S.cut)}. Wcześniejszych wiadomości nie ma w pliku.`
        : `na ${fmt(S.periodDays)} ${plural(S.periodDays, 'dzień', 'dni', 'dni')} ${S.periodDays < 365 ? 'tego roku do dziś' : 'w roku'}`;
    const activeInHeat = c.all ? H.days.filter((n) => n > 0).length : S.activeDays;
    return `
      <div class="lead">${words('Rozmowa żyła przez')}</div>
      ${counter(activeInHeat, { d: 400, cls: 'hero--sm', suffix: ` ${plural(activeInHeat, 'dzień', 'dni', 'dni')}` })}
      <p class="txt" data-a="rise" style="--d:800ms">${of}</p>
      <div class="year" style="--d:1100ms">${heatRows(H)}</div>
      ${S.streak.len >= 3 ? `<p class="txt" data-a="rise" style="--d:2900ms">Najdłuższa seria: <b>${fmt(S.streak.len)} ${plural(S.streak.len, 'dzień', 'dni', 'dni')} z rzędu</b> (${rangeLabel(S.streak.from, S.streak.to, c.all)}).</p>` : ''}
    `;
  }, 8500);

  card('clock', 'night', (S, c) => {
    const nightTotal = S.people.reduce((a, p) => a + p.night, 0);
    const nightShare = nightTotal / S.total;
    const owl = [...S.people].sort((a, b) => b.nightShare - a.nightShare)[0];
    return `
      <div class="lead">${words(c.group ? 'Godzina tej grupy' : 'Wasza godzina')}</div>
      ${clockSvg(S)}
      <p class="txt" data-a="rise" style="--d:1900ms">Wtedy pada najwięcej wiadomości. Najczęściej piszecie <b>${WD_IN[S.favWeekday]}</b>.</p>
      ${nightShare >= 0.02 ? `<p class="txt" data-a="rise" style="--d:2600ms">Po północy: <b>${pct(nightShare)}%</b> wiadomości${S.people.length > 1 ? `. Najczęściej nie śpi <b>${esc(owl.short)}</b>` : ''}.</p>` : ''}
    `;
  }, 8000);

  card('speed', 'blue', (S, c) => {
    const ppl = S.people.filter((p) => p.respMedian != null).sort((a, b) => a.respMedian - b.respMedian).slice(0, 4);
    if (ppl.length < 2) return null;
    const rows = ppl.map((p, i) => `
      <div class="duel__row" data-a="rise" style="--d:${500 + i * 200}ms">
        <div class="duel__head"><span class="duel__name">${esc(p.short)}</span></div>
        <div class="duel__speed"><div class="tb ${i ? 'tb--soft' : ''}" data-tb data-wait="${1300 + i * 500}" style="--d:${500 + i * 200}ms"><span class="tb__dots"><i></i><i></i><i></i></span><span class="tb__text">${durShort(p.respMedian)}</span></div></div>
      </div>`).join('');
    const f = ppl[0];
    const fastPart = f.respFast != null && f.respFast >= 0.1 ? ` W ${pct(f.respFast)}% przypadków w mniej niż minutę.` : '';
    return `
      <div class="lead">${words(c.group ? 'Kto odpisuje najszybciej?' : 'Kto odpisuje szybciej?')}</div>
      <div class="duel">${rows}</div>
      <p class="txt" data-a="rise" style="--d:${2400 + ppl.length * 300}ms"><b>${esc(f.short)}</b> zwykle odpisuje w ${durShort(f.respMedian)}.${fastPart}</p>
      <p class="note" data-a="rise" style="--d:${2700 + ppl.length * 300}ms">Mediana czasu odpowiedzi. Przerwy dłuższe niż 6 godzin nie są liczone, a osoby, które odpisywały rzadziej niż w 5 różnych dniach, są pomijane.</p>
    `;
  }, 8500);

  card('starters', 'pink', (S, c) => {
    if (S.sessions < 8 || S.people.length < 2) return null;
    if (c.duo) {
      const a = c.A.starters / S.sessions;
      const lead = c.A.starters >= c.B.starters ? c.A : c.B;
      const ender = c.A.enders >= c.B.enders ? c.A : c.B;
      const enderShare = ender.enders / Math.max(1, c.A.enders + c.B.enders);
      return `
        <div class="lead">${words('Kto zaczyna rozmowę?')}</div>
        <div class="big-name" data-a="stretch" style="--d:500ms;--len:${LW(lead.short)}">${esc(lead.short)}</div>
        <div class="split" data-a="fade" style="--d:1000ms;margin-top:10px">
          <div style="--v:${a.toFixed(3)};--d:1100ms">${pct(a)}%</div><div style="--v:${(1 - a).toFixed(3)};--d:1100ms">${pct(1 - a)}%</div>
        </div>
        <div class="split-legend" data-a="fade" style="--d:1300ms"><span>${esc(c.A.short)}</span><span>${esc(c.B.short)}</span></div>
        <p class="txt" data-a="rise" style="--d:2200ms"><b>${fmt(S.sessions)}</b> ${plural(S.sessions, 'rozmowa', 'rozmowy', 'rozmów')} w tym okresie. Ostatnie słowo najczęściej ma <b>${esc(ender.short)}</b> (${pct(enderShare)}%).</p>
        <p class="note" data-a="rise" style="--d:2600ms">Nowa rozmowa to pierwsza wiadomość po co najmniej 6 godzinach ciszy.</p>
      `;
    }
    const list = [...S.people].sort((a, b) => b.starters - a.starters).slice(0, 5);
    const max = list[0].starters || 1;
    return `
      <div class="lead">${words('Kto rozkręca grupę?')}</div>
      <div class="big-name" data-a="stretch" style="--d:500ms;--len:${LW(list[0].short)}">${esc(list[0].short)}</div>
      <div class="duel">${list.map((p, i) => `
        <div class="duel__row ${i === 0 ? 'is-lead' : ''}" data-a="rise" style="--d:${1100 + i * 120}ms">
          <div class="duel__head"><span class="duel__name">${esc(p.short)}</span><span class="duel__val">${pct(p.starters / S.sessions)}%</span></div>
          <div class="duel__track"><div class="duel__fill" style="--v:${(p.starters / max).toFixed(4)};--d:${1200 + i * 120}ms"></div></div>
        </div>`).join('')}</div>
      <p class="note" data-a="rise" style="--d:2400ms">Odsetek rozmów zaczętych po co najmniej 6 godzinach ciszy.</p>
    `;
  }, 8000);

  card('emoji', 'violet', (S, c) => {
    if (S.emoji.length < 3) return null;
    const per = c.duo && c.A.topEmoji[0] && c.B.topEmoji[0]
      ? `<p class="txt" data-a="rise" style="--d:2800ms">${esc(c.A.short)}: <b>${esc(c.A.topEmoji[0].e)}</b> &nbsp;·&nbsp; ${esc(c.B.short)}: <b>${esc(c.B.topEmoji[0].e)}</b></p>` : '';
    return `
      <div class="lead">${words(c.all ? 'Wasze emoji' : `Emoji roku ${S.year}`)}</div>
      ${podium(S.emoji)}
      <p class="txt" data-a="rise" style="--d:2500ms">Łącznie <b>${fmt(S.emojiTotal)}</b> emoji i emotek.</p>
      ${per}
    `;
  });

  card('vocab', 'coral', (S, c) => {
    if (c.duo) {
      const pick = (p) => (p.signature.length >= 2 ? p.signature : p.topWords).slice(0, 3);
      const a = pick(c.A);
      const b = pick(c.B);
      if (a.length < 2 || b.length < 2) return null;
      const sig = c.A.signature.length >= 2 && c.B.signature.length >= 2;
      const list = (p, arr, d) => `<div class="wlist"><h3 data-a="fade" style="--d:${d}ms">${esc(p.short)}</h3>${arr.map((x, i) => `<div class="wd" data-a="rise" style="--d:${d + 200 + i * 250}ms">${esc(x.w)}<small>${fmt(x.n)}×</small></div>`).join('')}</div>`;
      return `
        <div class="lead">${words(sig ? 'Słowa, po których was poznać' : 'Wasze słowa roku')}</div>
        <div class="cols" style="margin-top:10px">${list(c.A, a, 700)}${list(c.B, b, 1500)}</div>
        <p class="note" data-a="rise" style="--d:2900ms">${sig ? 'Słowa, których jedna osoba używa wyraźnie częściej niż druga.' : 'Najczęstsze słowa bez spójników i zaimków.'}</p>
      `;
    }
    const w = S.words_top.slice(0, 6);
    if (w.length < 3) return null;
    return `
      <div class="lead">${words(c.group ? 'Słowa tej grupy' : 'Słowa roku')}</div>
      <div class="cols" style="margin-top:10px">
        <div class="wlist">${w.slice(0, 3).map((x, i) => `<div class="wd" data-a="rise" style="--d:${600 + i * 220}ms">${esc(x.w)}<small>${fmt(x.n)}×</small></div>`).join('')}</div>
        <div class="wlist">${w.slice(3).map((x, i) => `<div class="wd" data-a="rise" style="--d:${1300 + i * 220}ms">${esc(x.w)}<small>${fmt(x.n)}×</small></div>`).join('')}</div>
      </div>
      <p class="note" data-a="rise" style="--d:2500ms">Najczęstsze słowa bez spójników i zaimków.</p>
    `;
  });

  card('phrases', 'lilac', (S) => {
    if (S.phrases.length < 3) return null;
    return `
      <div class="lead">${words('Najczęstsze teksty')}</div>
      <div class="phr" style="margin-top:10px">${phraseRows(S.phrases)}
      </div>
    `;
  });

  card('songs', 'coral', (S, c) => songsCard(S, c.group ? 'Piosenki tej grupy' : 'Wasze piosenki'), 8000);

  card('little', 'night', (S, c) => {
    if (S.little.length < 2) return null;
    const rows = S.little.slice(0, 4).map((x, i) => {
      const split = c.duo ? `<div class="lw__bar"><i style="--v:${x.by[0]};--d:${900 + i * 300}ms"></i><i style="--v:${x.by[1]};--d:${900 + i * 300}ms"></i></div>` : '';
      return `<div class="lw__row" data-a="rise" style="--d:${500 + i * 300}ms"><span class="lw__w">„${esc(x.label)}”</span><span class="lw__n">${fmt(x.n)}</span>${split}</div>`;
    }).join('');
    return `
      <div class="lead">${words('Ile razy padło…')}</div>
      <div class="lw" style="margin-top:8px">${rows}</div>
      ${c.duo ? `<div class="legend" data-a="fade" style="--d:2000ms"><span>${esc(c.A.short)}</span><span>${esc(c.B.short)}</span></div>` : ''}
      ${S.laughs >= 20 ? `<p class="txt" data-a="rise" style="--d:2400ms">A śmiechu (haha, xD, 😂) było w <b>${fmt(S.laughs)}</b> ${plural(S.laughs, 'wiadomości', 'wiadomościach', 'wiadomościach')}.</p>` : ''}
    `;
  }, 8000);

  card('media', 'blue', (S) => {
    const items = mediaItems(S.media);
    const sum = items.reduce((a, x) => a + x[0], 0);
    if (sum < 10 && S.calls.n === 0) return null;
    const tiles = mediaTiles(items);
    const calls = S.calls.n
      ? `<p class="txt" data-a="rise" style="--d:2200ms"><b>${fmt(S.calls.n)}</b> ${plural(S.calls.n, 'połączenie', 'połączenia', 'połączeń')}, razem <b>${durShort(S.calls.sec)}</b>.${S.calls.longest >= 300 ? ` Najdłuższe: ${durShort(S.calls.longest)}.` : ''}</p>` : '';
    return `
      <div class="lead">${words('Nie tylko tekst')}</div>
      <div class="tiles" style="margin-top:8px">${tiles}</div>
      ${calls}
    `;
  });

  card('reactions', 'pink', (S, c) => {
    const R = S.reactions;
    if (R.total < 10) return null;
    const giver = [...S.people].sort((a, b) => b.reactGiven - a.reactGiven)[0];
    return `
      <div class="lead">${words('Reakcje')}</div>
      ${counter(R.total, { d: 400, suffix: '' })}
      <div class="unit" data-a="rise" style="--d:800ms">${plural(R.total, 'reakcja', 'reakcje', 'reakcji')} na wiadomości</div>
      <div class="reacts" data-a="rise" style="--d:1500ms;--rc:${R.top.length === 3 ? 3 : R.top.length === 1 ? 1 : 2}">${R.top.map((e) => `<span><span class="e2">${esc(e.e)}</span>${fmt(e.n)}</span>`).join('')}</div>
      ${S.people.length > 1 ? `<p class="txt" data-a="rise" style="--d:2200ms">Najczęściej reaguje <b>${esc(giver.short)}</b> (${fmt(giver.reactGiven)}).</p>` : ''}
      ${R.most && c.group ? `<div class="thread" data-a="rise" style="--d:2800ms"><div class="who">${esc((S.people.find((p) => p.name === R.most.s) || { short: R.most.s }).short)} · ${fmt(R.most.n)} ${plural(R.most.n, 'reakcja', 'reakcje', 'reakcji')}</div><div class="bubble">${esc(R.most.t)}</div></div>` : ''}
    `;
  });

  card('facts', 'coral', (S) => {
    const facts = [];
    const shortOf = (name) => (S.people.find((p) => p.name === name) || { short: name }).short;
    const box = (d, num, text) => `<div class="fact" data-a="rise" style="--d:${d}ms">${num}<p>${text}</p></div>`;
    if (S.monologue) facts.push((d) => box(d, counter(S.monologue.len, { a: 'fade', d }),
      `${plural(S.monologue.len, 'wiadomość', 'wiadomości', 'wiadomości')} z rzędu bez odpowiedzi. Monolog roku: <b>${esc(shortOf(S.monologue.who))}</b>, ${dayLabel(S.monologue.ts)}.`));
    if (S.longestGap && S.longestGap.ms >= 36 * 3600e3) {
      const g = durLong(S.longestGap.ms);
      facts.push((d) => box(d, `<div class="hero" data-a="fade" style="--d:${d}ms;--chars:${g.length}">${g}</div>`, `tyle trwała najdłuższa cisza (${rangeLabel(S.longestGap.from, S.longestGap.to, S.year === 'all')}).`));
    }
    const unsent = S.people.filter((p) => p.unsent > 0).sort((a, b) => b.unsent - a.unsent);
    const unsentTotal = unsent.reduce((a, p) => a + p.unsent, 0);
    if (unsentTotal >= 3) facts.push((d) => box(d, counter(unsentTotal, { a: 'fade', d }),
      `${plural(unsentTotal, 'cofnięta wiadomość', 'cofnięte wiadomości', 'cofniętych wiadomości')}. Najwięcej cofa <b>${esc(unsent[0].short)}</b>.`));
    const qs = [...S.people].sort((a, b) => b.questions - a.questions)[0];
    if (facts.length < 3 && qs && qs.questions >= 20) facts.push((d) => box(d, counter(qs.questions, { a: 'fade', d }),
      `${plural(qs.questions, 'pytanie zadaje', 'pytania zadaje', 'pytań zadaje')} <b>${esc(qs.short)}</b>.`));
    if (facts.length < 2) return null;
    return `
      <div class="lead">${words('Drobiazgi, które nie umknęły')}</div>
      <div class="facts" style="margin-top:6px">${facts.slice(0, 3).map((f, i) => f(600 + i * 650)).join('')}</div>
    `;
  }, 8500);

  const PERSONA_COPY = {
    night: ['Najlepsze rozmowy zaczynają się po północy.', (v) => `<b>${pct(v)}%</b> wiadomości między północą a 5:00`],
    morning: ['Kawa jeszcze się parzy, a wiadomości już lecą.', (v) => `<b>${pct(v)}%</b> wiadomości przed 9:00`],
    fast: ['Odpisuje, zanim ekran zdąży zgasnąć.', (v) => `zwykle odpisuje w <b>${durShort(v)}</b>`],
    essay: ['Jedna wiadomość, trzy akapity.', (v) => `średnio <b>${fmt(v, 1)}</b> słowa na wiadomość`],
    burst: ['Pięć krótkich wiadomości zamiast jednej długiej.', (v) => `średnio <b>${fmt(v, 1)}</b> wiadomości z rzędu`],
    emoji: ['Słowa są przereklamowane.', (v) => `<b>${fmt(v.n)}</b> emoji${v.top ? `, najczęściej ${esc(v.top)}` : ''}`],
    starter: ['Zwykle od tej osoby wszystko się zaczyna.', (v) => `zaczyna <b>${pct(v)}%</b> rozmów`],
    laugh: ['Zawsze ma w zanadrzu jakieś „hahaha”.', (v) => `śmiech w <b>${pct(v)}%</b> wiadomości`],
    photo: ['Woli pokazać, niż opisać.', (v) => `<b>${fmt(v)}</b> ${plural(v, 'zdjęcie lub film', 'zdjęcia i filmy', 'zdjęć i filmów')}`],
    voice: ['Po co pisać, skoro można nagrać.', (v) => `<b>${fmt(v)}</b> ${plural(v, 'wiadomość głosowa', 'wiadomości głosowe', 'wiadomości głosowych')}`],
    react: ['Na każdą wiadomość ma reakcję.', (v) => `<b>${fmt(v)}</b> ${plural(v, 'reakcja', 'reakcje', 'reakcji')}`],
    curious: ['Zawsze ma jeszcze jedno pytanie.', (v) => `<b>${pct(v)}%</b> wiadomości to pytania`],
    regular: ['Zawsze jest, zawsze odpisze.', (v) => `<b>${fmt(v)}</b> ${plural(v, 'wiadomość', 'wiadomości', 'wiadomości')}`],
  };

  card('personas', 'violet', (S, c) => {
    const list = S.personas.slice(0, c.group ? 4 : 2);
    const shortOf = (name) => (S.people.find((p) => p.name === name) || { short: name }).short;
    return `
      <div class="lead">${words(list.length > 1 ? 'Wasze typy rozmówców' : 'Typ rozmówcy')}</div>
      <div style="margin-top:8px">${list.map((p, i) => {
        const copy = PERSONA_COPY[p.id] || PERSONA_COPY.regular;
        return `<div class="persona" data-a="rise" style="--d:${700 + i * 900}ms">
          <span class="persona__who">${esc(shortOf(p.who))}</span>
          <span class="persona__name" style="--len:${LW(p.name)}">${esc(p.name)}</span>
          <span class="persona__why">${copy[0]} <b>${cap(copy[1](p.value).replace(/<\/?b>/g, ''))}</b>.</span>
        </div>`;
      }).join('')}</div>
    `;
  }, 8500);

  card('outro', 'night', (S, c) => outroCard(c), 5200);
  card('summary', 'night', (S, c, opts) => summaryDeck(S, chatPosters(S, c), opts), -1);
  card('more', 'night', (S, c, opts) => moreCard(opts, false), -1);

  /* ================================================================== *
   * Podsumowanie ogólne: cały Messenger z perspektywy właściciela.
   * Teksty w 2. osobie i bez czasu przeszłego, żeby nie zgadywać rodzaju.
   * ================================================================== */
  const O_CARDS = [];
  const ocard = (id, pal, fn, dur) => O_CARDS.push({ id, pal, fn, dur: dur || 7500 });
  function octx(S) {
    const all = S.year === 'all';
    const firstYear = new Date(S.range.firstEver).getFullYear();
    return { all, inY: all ? `Od ${firstYear}` : `W ${S.year}`, many: S.chats.n > 1, names: S.selfShort || 'Mój Messenger' };
  }
  const msgs = (n) => plural(n, 'wiadomość', 'wiadomości', 'wiadomości');
  const rankRows = (list, d0, val) => list.map((p, i) => `
      <div class="duel__row ${i === 0 ? 'is-lead' : ''}" data-a="rise" style="--d:${d0 + i * 120}ms">
        <div class="duel__head"><span class="duel__name">${esc(p.short || p.name)}</span><span class="duel__val">${fmt(val(p))}</span></div>
        <div class="duel__track"><div class="duel__fill" style="--v:${(val(p) / val(list[0])).toFixed(4)};--d:${d0 + 100 + i * 120}ms"></div></div>
      </div>`).join('');

  ocard('intro', 'night', (S, c) => {
    const yr = c.all ? 'Od początku' : String(S.year);
    return `
    <div class="thread">
      <div class="bubble" data-a="rise" style="--d:150ms">${c.all ? 'Ej, ile było tych wiadomości przez te wszystkie lata?' : 'Ej, ile było tych wiadomości w tym roku?'}</div>
      <div class="tb tb--soft" data-a="rise" data-tb data-wait="1100" style="--d:800ms;align-self:flex-end"><span class="tb__dots"><i></i><i></i><i></i></span><span class="tb__text">Zaraz zobaczysz</span></div>
    </div>
    <div class="intro-year" data-a="stretch-wide" style="--d:2200ms;--chars:${yr.length}">${esc(yr)}</div>
    <div class="big-name" style="--d:2700ms;--len:${LW(c.names)}">${words(c.names)}</div>
    <p class="txt" data-a="rise" style="--d:3300ms">Messenger Wrapped · ${fmt(S.chats.n)} ${plural(S.chats.n, 'rozmowa', 'rozmowy', 'rozmów')}</p>
  `;
  }, 6500);

  ocard('total', 'blue', (S, c) => {
    const per = S.perDay >= 1 ? `Średnio <b>${fmt(S.perDay, S.perDay < 10 ? 1 : 0)}</b> dziennie.` : `Średnio <b>${fmt(S.perDay * 7, 1)}</b> w tygodniu.`;
    const a = S.total ? S.sent / S.total : 0;
    return `
      <div class="lead">${words(`${c.inY} na Twoim Messengerze padło`)}</div>
      ${counter(S.total, { d: 500 })}
      <div class="unit" data-a="rise" style="--d:900ms">${msgs(S.total)}</div>
      <div class="split" data-a="fade" style="--d:1400ms;margin-top:6px">
        <div style="--v:${a.toFixed(3)};--d:1500ms">${pct(a)}%</div><div style="--v:${(1 - a).toFixed(3)};--d:1500ms">${pct(1 - a)}%</div>
      </div>
      <div class="split-legend" data-a="fade" style="--d:1700ms"><span>Od Ciebie: ${fmt(S.sent)}</span><span>Do Ciebie: ${fmt(S.received)}</span></div>
      <p class="txt" data-a="rise" style="--d:2200ms">${per}</p>
      ${yoyChip(S)}
    `;
  });

  ocard('first', 'lilac', (S, c) => {
    const f = S.first;
    if (!f) return null;
    const mediaLabel = { photo: 'zdjęcie', video: 'film', mixed: 'zdjęcie lub film', audio: 'wiadomość głosowa', gif: 'GIF', sticker: 'naklejka', link: 'link' }[f.media] || 'załącznik';
    const emojiOnly = !!f.t && f.t.length <= 12 && /^(\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|‍|️|\s)+$/u.test(f.t);
    const who = f.mine ? `Ty · ${f.chat}` : f.group ? `${f.s} · ${f.chat}` : f.s;
    const cls = emojiOnly ? 'bubble--emoji' : f.mine ? 'bubble--grad' : '';
    return `
      <div class="lead">${words(c.all ? 'Tak to się zaczęło' : `Tak zaczął się Twój ${S.year}`)}</div>
      <div class="thread" style="margin-top:10px${f.mine ? ';align-items:flex-end' : ''}">
        <div class="who" data-a="fade" style="--d:600ms">${esc(who)}</div>
        <div class="tb tb--soft" data-a="rise" data-tb data-wait="1400" data-grow="bubble" style="--d:700ms"><span class="tb__dots"><i></i><i></i><i></i></span><span class="tb__text"></span></div>
        <div class="bubble ${cls}" data-a="${emojiOnly ? 'pop' : 'rise'}" data-after-tb style="--d:0ms;display:none">${f.t ? esc(f.t) : `<i>${mediaLabel}</i>`}</div>
      </div>
      <p class="txt" data-a="rise" style="--d:2400ms">${cap(dayLabel(f.ts, c.all))}, godz. ${timeLabel(f.ts)}.${c.all ? ' Pierwsza wiadomość w Twoim pliku.' : ' Pierwsza wiadomość roku.'}</p>
    `;
  });

  ocard('people', 'pink', (S, c) => {
    const ch = S.chats;
    if (!c.many) return null;
    const n = S.people;
    const kinds = ch.groups
      ? `${fmt(ch.dms)} ${plural(ch.dms, 'rozmowa prywatna', 'rozmowy prywatne', 'rozmów prywatnych')} i ${fmt(ch.groups)} ${plural(ch.groups, 'grupa', 'grupy', 'grup')}`
      : `${fmt(ch.dms)} ${plural(ch.dms, 'rozmowa prywatna', 'rozmowy prywatne', 'rozmów prywatnych')}`;
    const fresh = !c.all && ch.newN
      ? `<p class="txt" data-a="rise" style="--d:2100ms">Nowe w tym roku: <b>${fmt(ch.newN)}</b>${ch.newTop.length ? ` (m.in. ${ch.newTop.map((x) => `<b>${esc(x)}</b>`).join(', ')})` : ''}.</p>` : '';
    return `
      <div class="lead">${words(`${c.inY} piszesz z`)}</div>
      ${counter(n, { d: 400, cls: 'hero--sm', suffix: ` ${plural(n, 'osobą', 'osobami', 'osobami')}` })}
      <p class="txt" data-a="rise" style="--d:1300ms">${kinds}.</p>
      ${fresh}
    `;
  });

  ocard('top', 'violet', (S) => {
    const list = S.topPeople;
    if (list.length < 2) return null;
    const p = list[0];
    return `
      <div class="lead">${words('Z kim piszesz najwięcej?')}</div>
      <div><div class="tb" data-a="rise" data-tb data-wait="1200" style="--d:500ms"><span class="tb__dots"><i></i><i></i><i></i></span><span class="tb__text">${esc(p.short)}</span></div></div>
      <div class="duel">${rankRows(list, 2200, (x) => x.n)}</div>
      <p class="txt" data-a="rise" style="--d:3200ms"><b>${esc(p.short)}</b>: ${fmt(p.n)} ${msgs(p.n)}, czyli ${fmt(p.share * 100, p.share < 0.1 ? 1 : 0)}% wszystkich.</p>
    `;
  }, 8500);

  ocard('groups', 'coral', (S) => {
    const g = S.topGroups;
    if (!g.length || S.chats.groupN < 30) return null;
    return `
      <div class="lead">${words(g.length > 1 ? 'Najgłośniejsze grupy' : 'Twoja grupa')}</div>
      <div><div class="tb" data-a="rise" data-tb data-wait="1200" style="--d:500ms"><span class="tb__dots"><i></i><i></i><i></i></span><span class="tb__text">${esc(g[0].name)}</span></div></div>
      ${g.length > 1 ? `<div class="duel">${rankRows(g, 2100, (x) => x.n)}</div>` : `<p class="txt" data-a="rise" style="--d:2100ms"><b>${fmt(g[0].n)}</b> ${msgs(g[0].n)}, ${g[0].people} ${plural(g[0].people, 'osoba', 'osoby', 'osób')} w grupie.</p>`}
      <p class="txt" data-a="rise" style="--d:2900ms">W grupach pada <b>${pct(S.chats.groupN / S.total)}%</b> wszystkich wiadomości. Od Ciebie: <b>${fmt(S.chats.groupSent)}</b>.</p>
    `;
  }, 8000);

  ocard('months', 'blue', (S, c) => {
    const nonzero = S.months.filter((x) => x.n > 0).length;
    if (S.bestMonth == null || nonzero < 2) return null;
    const best = S.months[S.bestMonth];
    const isYears = S.monthsMode === 'years';
    const B = S.busiestDay;
    const withWho = c.many && B.top ? ` (${fmt(B.topN)} z nich: <b>${esc(B.top)}</b>)` : '';
    return `
      <div class="lead">${words(isYears ? 'Najlepszy rok' : 'Najgorętszy miesiąc')}</div>
      <div class="big-name" data-a="stretch" style="--d:500ms;--len:${LW(isYears ? best.label : MONTHS[S.bestMonth])}">${isYears ? esc(best.label) : cap(MONTHS[S.bestMonth])}</div>
      <p class="txt" data-a="rise" style="--d:900ms"><b>${fmt(best.n)}</b> ${msgs(best.n)}.</p>
      <div class="bars" style="--n:${S.months.length};--d:1200ms;margin-top:8px">${monthBars(S)}</div>
      <p class="txt" data-a="rise" style="--d:2400ms">Rekordowy dzień: <b>${dayLabel(B.date, isYears)}</b>, ${fmt(B.n)} ${msgs(B.n)}${withWho}.</p>
    `;
  }, 8000);

  ocard('days', 'lilac', (S, c) => {
    const H = S.heat;
    const active = c.all ? H.days.filter((n) => n > 0).length : S.activeDays;
    const of = c.all
      ? `w ${H.year}. Od początku: ${fmt(S.activeDays)} ${plural(S.activeDays, 'dzień', 'dni', 'dni')} z wiadomościami.`
      : `na ${fmt(S.periodDays)} ${plural(S.periodDays, 'dzień', 'dni', 'dni')} ${S.periodDays < 365 ? 'tego roku do dziś' : 'w roku'}`;
    return `
      <div class="lead">${words('Twój Messenger żył przez')}</div>
      ${counter(active, { d: 400, cls: 'hero--sm', suffix: ` ${plural(active, 'dzień', 'dni', 'dni')}` })}
      <p class="txt" data-a="rise" style="--d:800ms">${of}</p>
      <div class="year" style="--d:1100ms">${heatRows(H)}</div>
      ${S.streak.len >= 3 ? `<p class="txt" data-a="rise" style="--d:2900ms">Najdłuższa seria: <b>${fmt(S.streak.len)} ${plural(S.streak.len, 'dzień', 'dni', 'dni')} z rzędu</b> (${rangeLabel(S.streak.from, S.streak.to, c.all)}).</p>` : ''}
    `;
  }, 8500);

  ocard('clock', 'night', (S, c) => {
    const sent = S.hourOf === 'sent';
    return `
      <div class="lead">${words('Twoja godzina')}</div>
      ${clockSvg(S)}
      <p class="txt" data-a="rise" style="--d:1900ms">${sent ? 'Wtedy wysyłasz najwięcej wiadomości.' : 'Wtedy pada najwięcej wiadomości.'} Najczęściej piszesz <b>${WD_IN[S.favWeekday]}</b>.</p>
      ${S.nightShare >= 0.02 ? `<p class="txt" data-a="rise" style="--d:2600ms">Po północy: <b>${pct(S.nightShare)}%</b> Twoich wiadomości.${c.many && S.nightChat ? ` Nocna rozmowa roku: <b>${esc(S.nightChat)}</b>.` : ''}</p>` : ''}
    `;
  }, 8000);

  ocard('speed', 'blue', (S, c) => {
    const R = S.resp;
    if (R.you == null) return null;
    const t = durShort(R.you);
    const fast = c.many && R.fastest.length >= 2 ? R.fastest : null;
    const rows = fast ? fast.map((p, i) => `
      <div class="duel__row" data-a="rise" style="--d:${1900 + i * 200}ms">
        <div class="duel__head"><span class="duel__name">${esc(p.short)}</span></div>
        <div class="duel__speed"><div class="tb ${i ? 'tb--soft' : ''}" data-tb data-wait="${900 + i * 400}" style="--d:${1900 + i * 200}ms"><span class="tb__dots"><i></i><i></i><i></i></span><span class="tb__text">${durShort(p.median)}</span></div></div>
      </div>`).join('') : '';
    return `
      <div class="lead">${words('Jak szybko odpisujesz?')}</div>
      <div class="hero hero--sm" data-a="stretch" style="--d:500ms;--chars:${t.length}">${esc(t)}</div>
      <p class="txt" data-a="rise" style="--d:1100ms">Tyle zwykle mija, zanim odpiszesz.${R.youFast != null && R.youFast >= 0.1 ? ` W ${pct(R.youFast)}% przypadków w mniej niż minutę.` : ''}</p>
      ${fast ? `<p class="txt" data-a="rise" style="--d:1700ms">Najszybciej odpisują Ci:</p><div class="duel">${rows}</div>` : R.them != null ? `<p class="txt" data-a="rise" style="--d:1700ms">Tobie odpisują zwykle w <b>${durShort(R.them)}</b>.</p>` : ''}
      <p class="note" data-a="rise" style="--d:${fast ? 3400 : 2300}ms">Mediana czasu odpowiedzi. Przerwy dłuższe niż 6 godzin nie są liczone, a osoby, które odpisywały rzadziej niż w 5 różnych dniach, są pomijane.</p>
    `;
  }, 8500);

  ocard('emoji', 'violet', (S, c) => {
    if (S.emoji.length < 3) return null;
    return `
      <div class="lead">${words(c.all ? 'Twoje emoji' : `Twoje emoji ${S.year}`)}</div>
      ${podium(S.emoji)}
      <p class="txt" data-a="rise" style="--d:2500ms">Od Ciebie: <b>${fmt(S.emojiTotal)}</b> emoji i emotek.</p>
    `;
  });

  ocard('words', 'pink', (S) => {
    if (S.words < 120) return null;
    const pages = Math.round(S.words / 300);
    return `
      <div class="lead">${words('Napisane przez Ciebie')}</div>
      ${counter(S.words, { d: 400 })}
      <div class="unit" data-a="rise" style="--d:800ms">${plural(S.words, 'słowo', 'słowa', 'słów')}</div>
      ${pages >= 2 ? `<p class="txt" data-a="rise" style="--d:1800ms">Po wydrukowaniu: książka na <b>${fmt(pages)} ${plural(pages, 'stronę', 'strony', 'stron')}</b>.</p>` : ''}
      ${S.avgWords ? `<p class="txt" data-a="rise" style="--d:2500ms">Średnio <b>${fmt(S.avgWords, 1)}</b> ${plural(S.avgWords, 'słowo', 'słowa', 'słowa')} na wiadomość.</p>` : ''}
    `;
  });

  ocard('vocab', 'coral', (S, c) => {
    const w = S.words_top.slice(0, 6);
    if (w.length < 3) return null;
    return `
      <div class="lead">${words(c.all ? 'Twoje słowa' : `Twoje słowa ${S.year}`)}</div>
      <div class="cols" style="margin-top:10px">
        <div class="wlist">${w.slice(0, 3).map((x, i) => `<div class="wd" data-a="rise" style="--d:${600 + i * 220}ms">${esc(x.w)}<small>${fmt(x.n)}×</small></div>`).join('')}</div>
        <div class="wlist">${w.slice(3).map((x, i) => `<div class="wd" data-a="rise" style="--d:${1300 + i * 220}ms">${esc(x.w)}<small>${fmt(x.n)}×</small></div>`).join('')}</div>
      </div>
      <p class="note" data-a="rise" style="--d:2500ms">Najczęstsze słowa w Twoich wiadomościach, bez spójników i zaimków.</p>
    `;
  });

  ocard('phrases', 'lilac', (S) => {
    if (S.phrases.length < 3) return null;
    return `
      <div class="lead">${words('Twoje najczęstsze teksty')}</div>
      <div class="phr" style="margin-top:10px">${phraseRows(S.phrases)}
      </div>
    `;
  });

  ocard('songs', 'coral', (S) => songsCard(S, 'Piosenki z Twoich rozmów'), 8000);

  ocard('little', 'night', (S, c) => {
    if (S.little.length < 2) return null;
    const rows = S.little.slice(0, 4).map((x, i) => `<div class="lw__row" data-a="rise" style="--d:${500 + i * 300}ms"><span class="lw__w">„${esc(x.label)}”</span><span class="lw__n">${fmt(x.n)}</span>${c.many && x.to ? `<span class="lw__to">najczęściej: <b>${esc(x.to)}</b></span>` : ''}</div>`).join('');
    return `
      <div class="lead">${words('Ile razy padło od Ciebie…')}</div>
      <div class="lw" style="margin-top:8px">${rows}</div>
      ${S.laughs >= 20 ? `<p class="txt" data-a="rise" style="--d:2400ms">A śmiech (haha, xD, 😂) jest w <b>${fmt(S.laughs)}</b> Twoich ${plural(S.laughs, 'wiadomości', 'wiadomościach', 'wiadomościach')}.</p>` : ''}
    `;
  }, 8000);

  ocard('media', 'blue', (S, c) => {
    const items = mediaItems(S.media);
    const sum = items.reduce((a, x) => a + x[0], 0);
    if (sum < 10 && S.calls.n === 0) return null;
    const C = S.calls;
    const calls = C.n
      ? `<p class="txt" data-a="rise" style="--d:2200ms"><b>${fmt(C.n)}</b> ${plural(C.n, 'połączenie', 'połączenia', 'połączeń')}, razem <b>${durShort(C.sec)}</b>.${c.many && C.topWith ? ` Najwięcej przegadanego czasu: <b>${esc(C.topWith)}</b>.` : ''}</p>` : '';
    return `
      <div class="lead">${words('Nie tylko tekst')}</div>
      ${items.length ? `<div class="tiles" style="margin-top:8px">${mediaTiles(items)}</div><p class="note" data-a="rise" style="--d:1900ms">Wysłane przez Ciebie.</p>` : ''}
      ${calls}
    `;
  });

  ocard('reactions', 'pink', (S) => {
    const R = S.reactions;
    if (R.given + R.recv < 10) return null;
    const mine = R.given >= 5;
    const n = mine ? R.given : R.recv;
    return `
      <div class="lead">${words(mine ? 'Twoje reakcje' : 'Reakcje')}</div>
      ${counter(n, { d: 400 })}
      <div class="unit" data-a="rise" style="--d:800ms">${plural(n, 'reakcja', 'reakcje', 'reakcji')} ${mine ? 'od Ciebie' : 'na Twoje wiadomości'}</div>
      ${mine && R.top.length ? `<div class="reacts" data-a="rise" style="--d:1500ms;--rc:${R.top.length === 3 ? 3 : R.top.length === 1 ? 1 : 2}">${R.top.map((e) => `<span><span class="e2">${esc(e.e)}</span>${fmt(e.n)}</span>`).join('')}</div>` : ''}
      ${mine && R.recv ? `<p class="txt" data-a="rise" style="--d:2200ms">Na Twoje wiadomości: <b>${fmt(R.recv)}</b> ${plural(R.recv, 'reakcja', 'reakcje', 'reakcji')}.</p>` : ''}
    `;
  });

  const SELF_COPY = {
    night: ['Najlepsze rozmowy zaczynają się u Ciebie po północy.', (v) => `${pct(v)}% Twoich wiadomości między północą a 5:00`],
    morning: ['Kawa jeszcze się parzy, a Ty już piszesz.', (v) => `${pct(v)}% Twoich wiadomości przed 9:00`],
    fast: ['Odpisujesz, zanim ekran zdąży zgasnąć.', (v) => `zwykle odpisujesz w ${durShort(v)}`],
    essay: ['Jedna wiadomość, trzy akapity.', (v) => `średnio ${fmt(v, 1)} słowa na wiadomość`],
    burst: ['Pięć krótkich wiadomości zamiast jednej długiej.', (v) => `średnio ${fmt(v, 1)} wiadomości z rzędu`],
    emoji: ['Słowa są przereklamowane.', (v) => `${fmt(v.n)} emoji${v.top ? `, najczęściej ${esc(v.top)}` : ''}`],
    starter: ['Zwykle to Ty zaczynasz rozmowę.', (v) => `zaczynasz ${pct(v)}% rozmów`],
    laugh: ['Zawsze masz w zanadrzu jakieś „hahaha”.', (v) => `śmiech w ${pct(v)}% wiadomości`],
    photo: ['Wolisz pokazać, niż opisać.', (v) => `${fmt(v)} ${plural(v, 'zdjęcie lub film', 'zdjęcia i filmy', 'zdjęć i filmów')}`],
    voice: ['Po co pisać, skoro można nagrać.', (v) => `${fmt(v)} ${plural(v, 'wiadomość głosowa', 'wiadomości głosowe', 'wiadomości głosowych')}`],
    react: ['Na każdą wiadomość masz reakcję.', (v) => `${fmt(v)} ${plural(v, 'reakcja', 'reakcje', 'reakcji')}`],
    curious: ['Zawsze masz jeszcze jedno pytanie.', (v) => `${pct(v)}% Twoich wiadomości to pytania`],
    regular: ['Zawsze jesteś i zawsze odpisujesz.', (v) => `${fmt(v)} ${plural(v, 'wiadomość', 'wiadomości', 'wiadomości')} od Ciebie`],
  };

  ocard('persona', 'violet', (S) => {
    const list = (S.traits || []).slice(0, 2);
    if (!list.length) return null;
    return `
      <div class="lead">${words('Twój typ rozmówcy')}</div>
      <div style="margin-top:8px">${list.map((p, i) => {
        const copy = SELF_COPY[p.id] || SELF_COPY.regular;
        return `<div class="persona" data-a="rise" style="--d:${700 + i * 900}ms">
          <span class="persona__who">${i ? 'A do tego' : esc(S.selfShort || 'Ty')}</span>
          <span class="persona__name" style="--len:${LW(p.name)}">${esc(p.name)}</span>
          <span class="persona__why">${copy[0]} <b>${cap(copy[1](p.value))}</b>.</span>
        </div>`;
      }).join('')}</div>
    `;
  }, 8500);

  ocard('outro', 'night', (S, c) => outroCard(c), 5200);
  ocard('summary', 'night', (S, c, opts) => summaryDeck(S, overallPosters(S, c), opts), -1);
  ocard('more', 'night', (S, c, opts) => moreCard(opts, true), -1);

  const PALS = ['night', 'blue', 'pink', 'violet', 'coral', 'lilac'];
  const PAL_NAMES = { night: 'Noc', blue: 'Niebieski', pink: 'Róż', violet: 'Fiolet', coral: 'Koral', lilac: 'Lila' };

  /* Zbudowane karty dla danych (pomija te, na które brakuje danych) */
  function build(S, opts) {
    const overall = S.kind === 'overall';
    const c = overall ? octx(S) : ctx(S);
    const out = [];
    (overall ? O_CARDS : CARDS).forEach((def) => {
      let html = null;
      try { html = def.fn(S, c, opts || {}); } catch (err) { console.warn('card', def.id, err); html = null; }
      if (html) out.push({ id: def.id, pal: def.pal, dur: def.dur, html, fn: def.fn });
    });
    out.forEach((b, i) => { b.deco = deco(i); });
    return { c, cards: out };
  }
  function cardMarkup(b, pal, live, k) {
    const html = k ? b.html.replace('class="sumx" data-k="0"', `class="sumx" data-k="${k}"`) : b.html;
    return `<section class="card${live ? ' is-live' : ''}" data-id="${b.id}" data-pal="${pal || b.pal}"><div class="card__deco">${b.deco}</div><div class="card__body">${html}</div></section>`;
  }
  const posterCount = (b) => (b.html.match(/class="poster"/g) || []).length;
  /* Karty w stanie końcowym, bez animacji (miniatury, obrazki) */
  function staticCards(S, ids, opts) {
    const { cards } = build(S, Object.assign({ standalone: true }, opts));
    return (ids ? ids.map((id) => cards.find((x) => x.id === id)).filter(Boolean) : cards)
      .map((b) => ({ id: b.id, pal: b.pal, markup: cardMarkup(b, b.pal, true) }));
  }

  /* ---------------- Odtwarzacz ---------------- */
  function mount(root, S, opts) {
    opts = opts || {};
    const { c, cards: built } = build(S, opts);
    const ex = opts.exporter || null;
    const mark = `<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span><span><b>Messenger Wrapped</b> <span class="dot">·</span> ${c.all ? 'od początku' : esc(S.year)}</span>`;
    const pals = built.map((b) => b.pal);
    const songs = S.songs && S.songs.length ? S.songs : null;

    root.innerHTML = `
      <div class="st" role="dialog" aria-label="Messenger Wrapped">
        <button class="st__arrow st__arrow--prev" data-nav="prev" aria-label="Poprzednia karta">${ICON.up}</button>
        <div class="st__frame" data-pal="${pals[0]}">
          <div class="st__top">
            ${opts.standalone ? '<span class="st__spacer"></span>' : `<button class="st__btn" data-ui="close" aria-label="Zamknij">${ICON.back}</button>`}
            ${songs ? `<button class="st__mark" data-ui="sound" aria-live="polite">${mark}</button>` : `<span class="st__mark">${mark}</span>`}
            ${songs ? `<button class="st__btn st__btn--sound" data-ui="sound" aria-label="Włącz muzykę" aria-pressed="false">${ICON.soundOn}${ICON.soundOff}</button>`
              : `<button class="st__btn" data-ui="pause" aria-label="Pauza">${ICON.pause}</button>`}
          </div>
          ${built.map((b, i) => cardMarkup(b, pals[i], false).replace('<section ', '<section aria-hidden="true" ')).join('')}
          <div class="st__foot">
            <div class="st__prog"><i></i></div>
            <button class="st__next" data-nav="next" aria-label="Następna karta"><span>Dalej</span><i>${ICON.down}</i></button>
            ${ex ? '<button class="st__share" data-ui="share">Udostępnij kartę</button>' : ''}
          </div>
          <div class="st__toast" role="status"></div>
        </div>
        <button class="st__arrow st__arrow--next" data-nav="next" aria-label="Następna karta">${ICON.down}</button>
        ${ex ? `<div class="ss" hidden>
          <div class="ss__panel" role="dialog" aria-modal="true" aria-labelledby="ssTitle">
            <div class="ss__head"><h2 id="ssTitle">Udostępnij kartę</h2><button class="st__btn" data-ss="close" aria-label="Zamknij"><span class="x"></span></button></div>
            <div class="ss__body">
              <div class="ss__preview"><img alt="Podgląd obrazka 1080 na 1920"><span class="ss__wait">Rysuję obrazek…</span></div>
              <div class="ss__side">
                <p class="ss__label">Kolor karty</p>
                <div class="ss__pals">${PALS.map((p) => `<button class="ss__pal" data-pick="${p}" data-pal="${p}" aria-label="${PAL_NAMES[p]}"></button>`).join('')}</div>
                ${ex.canShareFiles() ? '<button class="act act--main" data-ss="share" disabled>Udostępnij na relację</button><button class="act" data-ss="download" disabled>Zapisz obrazek</button>'
                  : '<button class="act act--main" data-ss="download" disabled>Pobierz obrazek</button>'}
                <p class="ss__note">${ex.canShareFiles() ? 'Wybierz Instagram, a potem Relacja. ' : window.matchMedia('(pointer: coarse)').matches ? 'Zapisz obrazek i dodaj go do relacji z galerii. ' : 'Wyślij plik na telefon i dodaj go do relacji. '}Format 1080 × 1920.</p>
              </div>
            </div>
            <div class="ss__more">
              <button class="act" data-ss="zip">Wszystkie karty (ZIP)</button>
              <button class="act" data-ss="html">Plik HTML z animacjami</button>
            </div>
          </div>
        </div>` : ''}
      </div>`;

    const st = root.querySelector('.st');
    const frame = st.querySelector('.st__frame');
    const cards = [...st.querySelectorAll('.card')];
    const prog = st.querySelector('.st__prog');
    const toastEl = st.querySelector('.st__toast');
    const sheet = st.querySelector('.ss');
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let cur = -1;
    let userPaused = false;
    let holdPaused = false;
    let sheetOpen = false;
    let timers = [];
    let rafs = [];
    let destroyed = false;

    /* ---------- Muzyka (dopiero po dotknięciu głośnika) ---------- */
    const markEl = st.querySelector('.st__mark');
    const music = { state: 'off', player: null, hidden: false, slot: -1, swapTimer: 0, shownIdx: -1 };
    const MIN_CARDS_PER_SONG = 4;
    function songSlot(cardIdx) {
      const ord = music.player ? music.player.order : [];
      if (ord.length <= 1 || cards.length < 6) return 0;
      const maxSlots = Math.max(2, Math.floor(cards.length / MIN_CARDS_PER_SONG));
      const slots = Math.min(ord.length, maxSlots);
      return Math.min(slots - 1, Math.floor((Math.max(0, cardIdx) * slots) / cards.length));
    }
    function trackForSlot(slot) {
      const ord = music.player ? music.player.order : [];
      return ord.length ? ord[slot % ord.length] : -1;
    }
    function syncMusicToCard(cardIdx) {
      clearTimeout(music.swapTimer);
      if (!songs || !music.player || music.state !== 'on') return;
      if (music.player.order.length <= 1) return;
      const slot = songSlot(cardIdx);
      if (slot === music.slot) return;
      music.slot = slot;
      const idx = trackForSlot(slot);
      if (idx < 0 || idx === music.player.index) return;
      music.swapTimer = setTimeout(() => {
        if (destroyed || music.state !== 'on') return;
        const curSlot = songSlot(cur);
        music.slot = curSlot;
        const curIdx = trackForSlot(curSlot);
        if (curIdx >= 0 && curIdx !== music.player.index) music.player.play(curIdx);
      }, 260);
    }
    function markHtml() {
      const p = music.player && music.player.current;
      if (music.state === 'loading') return `<span class="eq is-wait" aria-hidden="true"><i></i><i></i><i></i></span><span>Szukam piosenek…</span>`;
      if (p && (music.state === 'on' || music.state === 'paused')) {
        return `${music.state === 'on' ? '<span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>' : `<span class="mk-ico">${ICON.soundOff}</span>`}<span><b>${esc(p.title)}</b>${p.artist ? ` <span class="dot">·</span> ${esc(p.artist)}` : ''}</span>`;
      }
      if (music.state === 'off') return `<span class="mk-ico">${ICON.note}</span><span><b>Włącz muzykę</b> <span class="dot">·</span> ${fmt(songs.length)} ${plural(songs.length, 'piosenka', 'piosenki', 'piosenek')} z rozmów</span>`;
      return mark;
    }
    function paintMusic() {
      if (!songs) return;
      const on = music.state === 'on';
      const idx = on || music.state === 'paused' ? music.player.index : -1;
      const swapped = idx >= 0 && music.shownIdx >= 0 && idx !== music.shownIdx;
      music.shownIdx = idx;
      markEl.innerHTML = markHtml();
      if (swapped) {
        markEl.classList.remove('is-swap');
        void markEl.offsetWidth;
        markEl.classList.add('is-swap');
      }
      st.classList.toggle('is-sound', on);
      st.classList.toggle('is-music-off', music.state === 'off');
      const btn = st.querySelector('.st__btn--sound');
      btn.setAttribute('aria-pressed', String(on));
      btn.setAttribute('aria-label', on ? 'Wycisz muzykę' : 'Włącz muzykę');
      st.querySelectorAll('.song').forEach((r) => r.classList.toggle('is-playing', +r.dataset.song === idx));
    }
    function onPlayer(state) {
      if (destroyed) return;
      if (state === 'on') music.state = 'on';
      else if (state === 'blocked') { music.state = 'paused'; toast('Dotknij głośnika, żeby włączyć dźwięk'); }
      paintMusic();
    }
    // Karta z piosenkami pokazuje tytuły i okładki, gdy już są
    function refreshSongs() {
      built.forEach((b, k) => {
        if (b.id !== 'songs') return;
        b.html = b.fn(S, c, opts) || b.html;
        cards[k].querySelector('.card__body').innerHTML = b.html;
        if (k === cur) fitCard(cards[k]);
      });
    }
    async function enableMusic(playIdx) {
      if (!music.player) music.player = makePlayer(onPlayer);
      if (music.state === 'loading') return;
      clearTimeout(music.swapTimer);
      if (music.state === 'on' && playIdx == null) { music.player.pause(); music.state = 'paused'; paintMusic(); return; }
      const isPlayable = (idx) => idx != null && S._music[idx] && (S._music[idx].sp || S._music[idx].preview);
      if (S._music) {
        music.player.setList(S._music);
        if (!music.player.has()) { music.state = 'none'; paintMusic(); toast('Nie znalazłem fragmentów tych piosenek'); return; }
        const curSlot = songSlot(cur);
        if (playIdx != null) {
          music.slot = curSlot;
          if (isPlayable(playIdx)) music.player.play(playIdx);
        } else if (music.state === 'paused' && curSlot === music.slot) {
          music.player.resume();
        } else {
          music.slot = curSlot;
          music.player.play(trackForSlot(curSlot));
        }
        return;
      }
      music.player.unlock(); // w tym samym dotknięciu, inaczej telefon nie pozwoli zagrać
      if (navigator.onLine === false) { toast('Muzyka potrzebuje internetu'); return; }
      music.state = 'loading';
      paintMusic();
      let res = null;
      try { res = await Music.resolve(songs); } catch (err) { res = null; }
      if (destroyed) return;
      S._music = res || songs.map(() => null);
      refreshSongs();
      music.player.setList(S._music);
      if (!music.player.has()) { music.state = 'none'; paintMusic(); toast('Nie znalazłem fragmentów tych piosenek'); return; }
      music.slot = songSlot(cur);
      music.player.play(isPlayable(playIdx) ? playIdx : trackForSlot(music.slot));
    }

    /* ---------- Plakaty podsumowania: przewijanie w bok ---------- */
    function wireDeck(cardEl, b) {
      const deck = cardEl.querySelector('.sumx');
      if (!deck) return;
      const track = deck.querySelector('.sumx__track');
      const items = [...track.children];
      let raf = 0;
      const onScroll = () => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          const mid = track.scrollLeft + track.clientWidth / 2;
          let k = 0;
          let bestD = Infinity;
          items.forEach((it, i) => { const d = Math.abs(it.offsetLeft + it.offsetWidth / 2 - mid); if (d < bestD) { bestD = d; k = i; } });
          deck.dataset.k = String(k);
          b.k = k;
        });
      };
      track.addEventListener('scroll', onScroll, { passive: true });
      deck.addEventListener('click', (e) => {
        const dot = e.target.closest('[data-dot]');
        const it = dot ? items[+dot.dataset.dot] : e.target.closest('.poster');
        if (!it) return;
        track.scrollTo({ left: it.offsetLeft - (track.clientWidth - it.offsetWidth) / 2, behavior: reduced ? 'auto' : 'smooth' });
      });
    }
    built.forEach((b, k) => { if (b.id === 'summary') wireDeck(cards[k], b); });

    function clearRun() {
      timers.forEach(clearTimeout);
      rafs.forEach(cancelAnimationFrame);
      timers = [];
      rafs = [];
    }
    function readDelay(el) {
      const v = parseFloat(el.style.getPropertyValue('--d'));
      return (Number.isFinite(v) ? v : 0) + (reduced ? 0 : D0);
    }
    function runCounters(el) {
      el.querySelectorAll('[data-count]').forEach((n) => {
        const to = parseFloat(n.dataset.count);
        const dec = parseInt(n.dataset.dec || '0', 10);
        const pre = n.dataset.prefix || '';
        const suf = n.dataset.suffix || '';
        const delay = readDelay(n);
        const dur = to > 50 ? 1500 : 900;
        n.textContent = pre + fmt(0, dec) + suf;
        const t0 = performance.now() + delay;
        const step = (now) => {
          const p = Math.min(1, Math.max(0, (now - t0) / dur));
          const e = 1 - Math.pow(1 - p, 4);
          n.textContent = pre + fmt(dec ? to * e : Math.round(to * e), dec) + suf;
          if (p < 1) rafs.push(requestAnimationFrame(step));
        };
        rafs.push(requestAnimationFrame(step));
      });
    }
    function runTyping(el) {
      el.querySelectorAll('[data-tb]').forEach((tb) => {
        tb.classList.remove('is-done');
        tb.style.width = '';
        const after = tb.parentElement.querySelector('[data-after-tb]');
        if (after) after.style.display = 'none';
        tb.style.display = '';
        const wait = readDelay(tb) + parseInt(tb.dataset.wait || '1100', 10);
        timers.push(setTimeout(() => {
          if (after) {
            tb.style.display = 'none';
            after.style.display = '';
            fitCard(el);
            return;
          }
          const text = tb.querySelector('.tb__text');
          const cs = getComputedStyle(tb);
          const pad = (parseFloat(cs.paddingLeft) || 20) + (parseFloat(cs.paddingRight) || 20);
          const body = el.querySelector('.card__body');
          const maxW = tb.closest('.duel__speed') && body ? Math.floor(body.clientWidth * 0.56) : (tb.parentElement ? tb.parentElement.clientWidth : 0);
          const want = Math.ceil(Math.max(text.getBoundingClientRect().width, text.scrollWidth) + pad + 2);
          tb.style.width = `${maxW > 0 ? Math.min(want, maxW) : want}px`;
          tb.classList.add('is-done');
        }, wait));
      });
    }
    /* Gwarancja, że żadna liczba ani treść karty nigdy nie wyjdzie poza ekran */
    function fitCard(el) {
      if (!el) return;
      const body = el.querySelector('.card__body');
      if (!body) return;
      body.style.transform = '';
      body.style.marginTop = '';
      body.style.marginBottom = '';
      el.querySelectorAll('.hero').forEach((h) => {
        h.style.fontSize = '';
        const prev = h.textContent;
        if (h.dataset.count != null) {
          h.textContent = (h.dataset.prefix || '') + fmt(parseFloat(h.dataset.count), parseInt(h.dataset.dec || '0', 10)) + (h.dataset.suffix || '');
        }
        const avail = h.parentElement ? h.parentElement.clientWidth : body.clientWidth;
        if (avail > 0 && h.scrollWidth > avail) {
          const fs = parseFloat(getComputedStyle(h).fontSize);
          if (fs > 12) h.style.fontSize = `${Math.max(12, Math.floor(fs * (avail / h.scrollWidth) * 0.96 * 10) / 10)}px`;
        }
        h.textContent = prev;
      });
      const cs = getComputedStyle(el);
      const availH = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const availW = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      if (availH <= 0 || availW <= 0) return;
      const checkW = el.dataset.id !== 'summary';
      const sh = body.scrollHeight;
      const sw = checkW ? body.scrollWidth : availW;
      if (sh > availH + 1 || (checkW && sw > availW + 1)) {
        const s = Math.max(0.55, Math.min(availH / sh, checkW ? availW / sw : 1) * 0.98);
        body.style.transform = `scale(${s.toFixed(4)})`;
        const extra = Math.max(0, (availH - sh * s) / 2);
        body.style.marginTop = `${extra.toFixed(1)}px`;
        body.style.marginBottom = `${-(sh * (1 - s)).toFixed(1)}px`;
      }
    }
    /* Karta wjeżdża od dołu (dalej) albo od góry (wstecz), poprzednia ucieka w przeciwną stronę */
    function show(i, dirHint) {
      i = Math.max(0, Math.min(cards.length - 1, i));
      if (i === cur) return;
      clearRun();
      const dir = dirHint || (cur < 0 || i > cur ? 1 : -1);
      const el = cards[i];
      if (cur >= 0) {
        // Stara karta odjeżdża w całości (z treścią), dopiero potem przestaje być „żywa”
        const old = cards[cur];
        old.setAttribute('aria-hidden', 'true');
        old.classList.add('is-out');
        if (reduced) { old.classList.remove('is-live', 'is-out'); old.style.transform = ''; }
        else {
          old.style.transform = `translateY(${-dir * 100}%)`;
          clearTimeout(old._out);
          old._out = setTimeout(() => { old.classList.remove('is-live', 'is-out'); }, 760);
        }
      }
      cur = i;
      frame.dataset.pal = pals[i];
      clearTimeout(el._out);
      el.classList.remove('is-live', 'is-out');
      el.style.transition = 'none';
      el.style.transform = reduced || dirHint === 0 ? 'none' : `translateY(${dir * 100}%)`;
      void el.offsetWidth;
      el.style.transition = '';
      el.style.transform = '';
      el.classList.add('is-live');
      el.setAttribute('aria-hidden', 'false');
      fitCard(el);
      runCounters(el);
      runTyping(el);
      st.classList.toggle('is-last', i === cards.length - 1);
      setReady(false);
      prog.classList.remove('is-run');
      void prog.offsetWidth;
      const dur = built[i].dur;
      if (dur > 0) {
        // Pasek trwa tyle, ile animacja karty; potem karta czeka na „Dalej”
        prog.style.setProperty('--dur', Math.round(Math.min(5200, Math.max(2600, dur * 0.55)) + (reduced ? 0 : D0)) + 'ms');
        prog.classList.add('is-run');
      } else {
        setReady(true);
      }
      setPaused();
      syncMusicToCard(i);
    }
    function setReady(on) { st.classList.toggle('is-ready', on); }
    function next() { if (cur < cards.length - 1) { userPaused = false; show(cur + 1, 1); } }
    function prev() { userPaused = false; if (cur > 0) show(cur - 1, -1); else { const k = cur; cur = -1; show(k, 0); } }
    function setPaused() {
      const p = userPaused || holdPaused || sheetOpen;
      st.classList.toggle('is-paused', p);
      const btn = st.querySelector('[data-ui="pause"]');
      if (btn) btn.setAttribute('aria-label', userPaused ? 'Wznów' : 'Pauza');
    }
    function toast(msg) {
      toastEl.textContent = msg;
      toastEl.classList.add('is-on');
      setTimeout(() => toastEl.classList.remove('is-on'), 2600);
    }
    prog.querySelector('i').addEventListener('animationend', () => setReady(true));
    frame.addEventListener('scroll', () => { frame.scrollTop = 0; frame.scrollLeft = 0; });

    // Dotyk: krótko = nawigacja, przytrzymanie = pauza, przesunięcie w górę/dół = następna/poprzednia
    let downAt = 0;
    let downX = 0;
    let downY = 0;
    let holdTimer = null;
    const interactive = (t) => t.closest('button, a, input, .actions, .st__top, .ss, .sumx__track, .songs');
    frame.addEventListener('pointerdown', (e) => {
      if (interactive(e.target) || e.button > 0) return;
      downAt = performance.now();
      downX = e.clientX;
      downY = e.clientY;
      holdTimer = setTimeout(() => { holdPaused = true; setPaused(); }, 220);
    });
    const release = (e, cancel) => {
      if (!downAt) return;
      clearTimeout(holdTimer);
      const wasHold = holdPaused;
      holdPaused = false;
      downAt = 0;
      setPaused();
      if (cancel) return;
      const dy = e.clientY - downY;
      const dx = e.clientX - downX;
      if (Math.abs(dy) > 40 && Math.abs(dy) > Math.abs(dx)) { if (dy < 0) next(); else prev(); return; }
      if (wasHold) return;
      const r = frame.getBoundingClientRect();
      if (downX - r.left < r.width * 0.3) prev(); else next();
    };
    // Kółko myszy / gładzik: jedna karta na jeden ruch
    let wheelLock = 0;
    frame.addEventListener('wheel', (e) => {
      if (sheetOpen || Math.abs(e.deltaY) < 12) return;
      e.preventDefault();
      const now = performance.now();
      if (now < wheelLock) return;
      wheelLock = now + 850;
      if (e.deltaY > 0) next(); else prev();
    }, { passive: false });
    frame.addEventListener('pointerup', (e) => release(e, false));
    frame.addEventListener('pointercancel', (e) => release(e, true));
    frame.addEventListener('pointerleave', (e) => { if (holdPaused) release(e, true); });
    frame.addEventListener('contextmenu', (e) => e.preventDefault());

    /* ---------- Arkusz udostępniania ---------- */
    let shotUrl = null;
    let shotBlob = null;
    let shotToken = 0;
    const fileName = (i, k) => `${ex ? ex.baseName(S) : 'messenger-wrapped'}-${String(i + 1).padStart(2, '0')}-${built[i].id}${k != null ? `-${k + 1}` : ''}.png`;
    function sheetButtons(on) {
      sheet.querySelectorAll('[data-ss="share"], [data-ss="download"]').forEach((b) => { b.disabled = !on; });
    }
    async function renderPreview() {
      const token = ++shotToken;
      const img = sheet.querySelector('.ss__preview img');
      sheet.classList.add('is-busy');
      sheetButtons(false);
      sheet.querySelectorAll('.ss__pal').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.pick === pals[cur])));
      try {
        const blob = await ex.renderCard(cardMarkup(built[cur], pals[cur], true, built[cur].k), pals[cur], S);
        if (token !== shotToken) return;
        if (shotUrl) URL.revokeObjectURL(shotUrl);
        shotBlob = blob;
        shotUrl = URL.createObjectURL(blob);
        img.src = shotUrl;
        sheetButtons(true);
      } catch (err) {
        console.error(err);
        if (token === shotToken) toast('Ta przeglądarka nie potrafi narysować karty. Zrób zrzut ekranu.');
      } finally {
        if (token === shotToken) sheet.classList.remove('is-busy');
      }
    }
    function openSheet() {
      if (!sheet) return;
      sheetOpen = true;
      setPaused();
      sheet.hidden = false;
      requestAnimationFrame(() => sheet.classList.add('is-open'));
      renderPreview();
      const first = sheet.querySelector('.ss__pal[aria-pressed="true"]') || sheet.querySelector('.ss__pal');
      if (first) first.focus({ preventScroll: true });
    }
    function closeSheet() {
      if (!sheet || !sheetOpen) return;
      sheetOpen = false;
      sheet.classList.remove('is-open');
      setTimeout(() => { if (!sheetOpen) sheet.hidden = true; }, 220);
      setPaused();
    }
    async function busy(btn, label, fn) {
      const old = btn.textContent;
      btn.disabled = true;
      btn.textContent = label;
      try {
        const msg = await fn((t) => { btn.textContent = t; });
        if (msg) toast(msg);
      } catch (err) {
        console.error(err);
        toast('Nie udało się. Spróbuj jeszcze raz.');
      } finally {
        btn.disabled = false;
        btn.textContent = old;
      }
    }
    if (sheet) {
      sheet.addEventListener('click', (e) => {
        if (e.target === sheet) { closeSheet(); return; }
        const pick = e.target.closest('[data-pick]');
        if (pick) {
          pals[cur] = pick.dataset.pick;
          cards[cur].dataset.pal = pals[cur];
          frame.dataset.pal = pals[cur];
          renderPreview();
          return;
        }
        const b = e.target.closest('[data-ss]');
        if (!b) return;
        const a = b.dataset.ss;
        if (a === 'close') closeSheet();
        const kk = built[cur].id === 'summary' ? (built[cur].k || 0) : null;
        if (a === 'share' && shotBlob) ex.deliver(shotBlob, fileName(cur, kk), 'share').then((m) => m && toast(m)).catch(() => toast('Nie udało się udostępnić.'));
        if (a === 'download' && shotBlob) ex.deliver(shotBlob, fileName(cur, kk), 'download').then((m) => m && toast(m));
        if (a === 'zip') {
          busy(b, 'Rysuję karty…', async (label) => {
            const files = [];
            // Karty bez treści do pokazania (przejścia, przyciski) pomijamy; każdy plakat podsumowania to osobny obrazek
            const jobs = [];
            built.forEach((b, i) => {
              if (b.id === 'outro' || b.id === 'more') return;
              if (b.id === 'summary') for (let k = 0; k < posterCount(b); k++) jobs.push([i, k]);
              else jobs.push([i, null]);
            });
            for (let j = 0; j < jobs.length; j++) {
              const [i, k] = jobs[j];
              label(`Rysuję ${j + 1} z ${jobs.length}…`);
              files.push({ name: fileName(i, k), blob: await ex.renderCard(cardMarkup(built[i], pals[i], true, k), pals[i], S) });
            }
            return ex.deliver(await ex.zip(files), `${ex.baseName(S)}.zip`, 'download');
          });
        }
        if (a === 'html') busy(b, 'Przygotowuję…', async () => ex.deliver(await ex.html(S), `${ex.baseName(S)}.html`, 'download'));
      });
    }

    st.addEventListener('click', (e) => {
      if (e.target.closest('.ss')) return;
      const nav = e.target.closest('[data-nav]');
      if (nav) { if (nav.dataset.nav === 'next') next(); else prev(); return; }
      const ui = e.target.closest('[data-ui]');
      if (ui) {
        if (ui.dataset.ui === 'pause') { userPaused = !userPaused; setPaused(); }
        if (ui.dataset.ui === 'sound') enableMusic();
        if (ui.dataset.ui === 'share') openSheet();
        if (ui.dataset.ui === 'close' && opts.onClose) { destroy(); opts.onClose(); }
        return;
      }
      const song = e.target.closest('[data-song]');
      if (song) { enableMusic(+song.dataset.song); return; }
      const act = e.target.closest('[data-act]');
      if (!act) return;
      const a = act.dataset.act;
      if (a === 'replay') { if (cur === 0) { cur = -1; show(0, 0); } else show(0, -1); return; }
      if (a === 'another' && opts.onAnother) { destroy(); opts.onAnother(); return; }
      if (a === 'share') openSheet();
    });

    const onKey = (e) => {
      if (sheetOpen) { if (e.key === 'Escape') closeSheet(); return; }
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); prev(); }
      else if (e.key === ' ') { e.preventDefault(); userPaused = !userPaused; setPaused(); }
      else if (e.key === 'Escape' && opts.onClose && !opts.standalone) { destroy(); opts.onClose(); }
    };
    const onVis = () => {
      holdPaused = document.hidden;
      setPaused();
      // Muzyka cichnie, gdy karta przeglądarki jest w tle, i wraca po powrocie
      if (document.hidden && music.state === 'on') { music.hidden = true; music.player.pause(); }
      else if (!document.hidden && music.hidden) { music.hidden = false; music.player.resume(); }
    };
    const onResize = () => { if (!destroyed && cur >= 0) fitCard(cards[cur]); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('resize', onResize);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(onResize);

    function destroy() {
      destroyed = true;
      clearTimeout(music.swapTimer);
      if (music.player) music.player.stop();
      clearRun();
      if (shotUrl) URL.revokeObjectURL(shotUrl);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('resize', onResize);
      root.innerHTML = '';
    }

    paintMusic();
    show(0, 0);
    return { destroy, show, next, prev, openSheet, closeSheet, get index() { return cur; } };
  }

  window.WrappedStories = { mount, staticCards, fmt, plural, MONTHS, dayLabel, durShort, PALS };
})();
