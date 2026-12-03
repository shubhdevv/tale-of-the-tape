// Tale of the Tape — UFC higher or lower.
(() => {
  const $ = (sel) => document.querySelector(sel);
  const root = $('#ufc');
  const stage = $('#ufcStage'), track = $('#ufcTrack'), vs = $('#ufcVs'), overlay = $('#ufcOverlay');
  const scoreEl = $('#ufcScore'), bestEl = $('#ufcBest'), catEl = $('#ufcCat'), acctEl = $('#ufcAcct');
  if (!stage) return;

  // ---------------------------------------------------------------- categories
  const GROUPS = { rec: 'Record', str: 'Striking', gr: 'Grappling', phy: 'Physical' };
  // k: stat key · l: label · f: format · hi/lo: button words (defaults depend on format)
  const CATS = [
    { k: 'wins', g: 'rec', l: 'UFC wins' },
    { k: 'losses', g: 'rec', l: 'UFC losses' },
    { k: 'fights', g: 'rec', l: 'UFC fights' },
    { k: 'winPct', g: 'rec', l: 'UFC win rate', f: 'pct' },
    { k: 'koWins', g: 'rec', l: 'KO/TKO wins' },
    { k: 'subWins', g: 'rec', l: 'submission wins' },
    { k: 'decWins', g: 'rec', l: 'decision wins' },
    { k: 'finishes', g: 'rec', l: 'finishes' },
    { k: 'finishRate', g: 'rec', l: 'finish rate', f: 'pct' },
    { k: 'timesFinished', g: 'rec', l: 'times finished' },
    { k: 'titleFights', g: 'rec', l: 'UFC title fights' },
    { k: 'titleWins', g: 'rec', l: 'UFC title fight wins' },
    { k: 'r1Finishes', g: 'rec', l: 'first-round finishes' },
    { k: 'winStreak', g: 'rec', l: 'longest UFC win streak', hi: 'Longer', lo: 'Shorter', unit: 'fights' },
    { k: 'octagonMin', g: 'rec', l: 'time in the Octagon', f: 'dur' },
    { k: 'span', g: 'rec', l: 'years between first and last UFC fight', short: 'UFC career length', f: 'yrs', hi: 'Longer', lo: 'Shorter' },
    { k: 'sig', g: 'str', l: 'significant strikes landed' },
    { k: 'slpm', g: 'str', l: 'sig. strikes landed per minute', f: 'dec' },
    { k: 'sigAcc', g: 'str', l: 'striking accuracy', f: 'pct' },
    { k: 'sapm', g: 'str', l: 'sig. strikes absorbed per minute', f: 'dec' },
    { k: 'strDef', g: 'str', l: 'striking defense', f: 'pct' },
    { k: 'kd', g: 'str', l: 'knockdowns' },
    { k: 'head', g: 'str', l: 'head strikes landed' },
    { k: 'body', g: 'str', l: 'body strikes landed' },
    { k: 'leg', g: 'str', l: 'leg strikes landed' },
    { k: 'totStr', g: 'str', l: 'total strikes landed' },
    { k: 'gnp', g: 'gr', l: 'ground strikes landed' },
    { k: 'td', g: 'gr', l: 'takedowns landed' },
    { k: 'tdAvg', g: 'gr', l: 'takedowns per 15 min', f: 'dec' },
    { k: 'tdAcc', g: 'gr', l: 'takedown accuracy', f: 'pct' },
    { k: 'tdDef', g: 'gr', l: 'takedown defense', f: 'pct' },
    { k: 'subAtt', g: 'gr', l: 'submission attempts' },
    { k: 'subAvg', g: 'gr', l: 'sub attempts per 15 min', f: 'dec' },
    { k: 'ctrl', g: 'gr', l: 'control time', f: 'dur' },
    { k: 'ctrlPct', g: 'gr', l: 'of fight time in control', short: 'control share', f: 'pct' },
    { k: 'rev', g: 'gr', l: 'reversals' },
    { k: 'height', g: 'phy', l: 'tall', short: 'height', f: 'height', hi: 'Taller', lo: 'Shorter', than: '' },
    { k: 'reach', g: 'phy', l: 'reach', f: 'reach', hi: 'Longer', lo: 'Shorter', than: 'reach' },
    { k: 'age', g: 'phy', l: 'years old', short: 'age', f: 'age', hi: 'Older', lo: 'Younger', than: '' },
  ];
  for (const c of CATS) {
    const rate = ['pct', 'dec'].includes(c.f);
    c.hi ??= c.f === 'dur' ? 'More' : rate ? 'Higher' : 'More';
    c.lo ??= c.f === 'dur' ? 'Less' : rate ? 'Lower' : 'Fewer';
    c.than ??= c.l;
    c.short ??= c.l;
  }

  // ---------------------------------------------------------------- helpers
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const rand = (n) => Math.floor(Math.random() * n);
  const YEAR = 365.25 * 864e5;
  const val = (f, c) => (c.k === 'age' ? (f.dob ? Math.floor((Date.now() - Date.parse(f.dob)) / YEAR) : null) : f.s[c.k] ?? null);
  const lastName = (n) => n.split(' ').slice(1).join(' ') || n;
  const initials = (n) => n.split(/\s+/).map((w) => w[0]).slice(0, 2).join('');
  const hue = (s) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7);
  const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  function fmt(c, v) {
    switch (c.f) {
      case 'pct': return `${Math.round(v * 10) / 10}%`;
      case 'dec': return v.toFixed(2);
      case 'yrs': return `${v.toFixed(1)} yrs`;
      case 'dur': { const m = Math.round(v); return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; }
      case 'height': { const r = Math.round(v); return `${Math.floor(r / 12)}′${r % 12}″`; }
      case 'reach': return `${Math.round(v)}″`;
      case 'age': return String(Math.round(v));
      default: return Math.round(v).toLocaleString('en-US');
    }
  }
  const knownLabel = (c) => (c.f === 'yrs' ? c.short : c.l);
  const guessLabel = (c, other) => `${c.than ? c.than + ' ' : ''}than ${lastName(other.n)}`;

  // ---------------------------------------------------------------- state
  let pool = [], spread = {}, meta = null;
  let left, right, cat, score = 0, playing = false, busy = false;
  let best = 0;
  let recentCats = [], recentIds = [];
  bestEl.textContent = best;

  // ---------------------------------------------------------------- account + API
  let user = null;          // { username, best, games } once logged in
  let authReady = false;    // true after /api/me has answered
  let runReq = null;        // Promise<{ id }> for the game in progress
  let lastResult = null;    // the last game-over screen, so the leaderboard can return to it

  async function api(method, path, data) {
    const res = await fetch('/api/' + path, {
      method,
      credentials: 'same-origin',
      headers: method === 'GET' ? {} : { 'content-type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(data ?? {}),
    });
    let out = {};
    try { out = await res.json(); } catch { /* empty or non-JSON body */ }
    if (!res.ok) throw Object.assign(new Error(out.error || `Server error (${res.status})`), { status: res.status });
    return out;
  }

  // Guests keep their personal best in this browser; logged-in players get it from the server.
  const guestBest = () => { try { return Number(localStorage.getItem('ufc-best')) || 0; } catch { return 0; } };
  const saveGuestBest = (n) => { try { localStorage.setItem('ufc-best', n); } catch { /* storage blocked */ } };

  const ICON = {
    rank: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M2 13h6v9H2zM9 4h6v18H9zM16 9h6v13h-6z"/></svg>',
    out: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" aria-hidden="true"><path d="M10 3H4v18h6M15 7l5 5-5 5M20 12H9"/></svg>',
    x: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>',
  };

  // every screen that isn't the live round goes through here
  function openOverlay(html) {
    // photo/data credits scroll with the screen's content instead of floating over it
    const credits = $('#ufcCredits').innerHTML;
    overlay.innerHTML = html + (credits ? `<p class="ov-credits">${credits}</p>` : '');
    overlay.classList.remove('hidden');
    root.classList.remove('in-round');
  }

  function setUser(u) {
    user = u;
    best = u ? u.best : guestBest();
    bestEl.textContent = best;
    acctEl.hidden = false;
    const rankBtn = `<button type="button" class="acct-btn" data-act="lb" title="Rankings" aria-label="Rankings">${ICON.rank}</button>`;
    acctEl.innerHTML = u
      ? `${rankBtn}
         <div class="ufc-score acct-name"><span>Fighter</span><b title="${esc(u.username)}">${esc(u.username)}</b></div>
         <button type="button" class="acct-btn" data-act="out" title="Log out" aria-label="Log out">${ICON.out}</button>`
      : `${rankBtn}<button type="button" class="acct-login" data-act="in">Log in</button>`;
  }

  acctEl.addEventListener('click', async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!act || root.classList.contains('in-round')) return; // not mid-round
    if (act === 'lb') return showLeaderboard();
    if (act === 'in') {
      const r = lastResult;
      if (r && !user && r.score > 0 && ['pending', 'guest'].includes(r.saved)) return renderGameOver(r, 'login');
      return authForm('login', { back: r ? () => renderGameOver(r) : showStart });
    }
    if (act === 'out') {
      try { await api('POST', 'logout'); } catch { /* the cookie is cleared either way on next load */ }
      playing = false; lastResult = null;
      setUser(null);
      showStart();
    }
  });

  // The log-in / sign-up panel: on its own, or beside a guest's result (claim = that result).
  function authPanel(mode, claim) {
    const signup = mode === 'signup';
    const head = claim
      ? (signup ? `Put your name on that ${claim.score}` : `Log in to keep that ${claim.score}`)
      : (signup ? 'Pick your fight name' : 'Welcome back');
    const sub = claim
      ? (signup ? 'Choose a username and this score goes straight onto the rankings.' : 'This score goes onto your record the moment you log in.')
      : (signup ? 'Usernames are one of a kind. Your best score sits next to yours on the rankings.' : 'Log in and every fight counts toward the rankings.');
    return `
      <section class="auth" data-mode="${mode}">
        <h2 class="auth-head">${esc(head)}</h2>
        <p class="auth-sub">${sub}</p>
        <div class="seg" role="tablist" aria-label="Account">
          <button type="button" role="tab" data-mode="signup" aria-selected="${signup}">New here</button>
          <button type="button" role="tab" data-mode="login" aria-selected="${!signup}">I have an account</button>
        </div>
        <form id="ufcAuth" novalidate>
          <label><span>Username</span>
            <input name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="20" required
              ${signup ? 'pattern="[A-Za-z0-9_]{3,20}" placeholder="3–20 letters, numbers or _"' : ''}>
          </label>
          <label><span>Password</span>
            <input name="password" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" maxlength="128" required
              ${signup ? 'minlength="8" placeholder="8 characters or more"' : ''}>
          </label>
          <div class="auth-err" role="alert"></div>
          <button class="btn red wide" type="submit">${claim ? 'Save my score' : signup ? 'Create account' : 'Log in'}</button>
        </form>
      </section>`;
  }

  // Wires up a rendered authPanel inside `box`.
  function bindAuth(box, { onSwitch, onDone, focus = true }) {
    const form = box.querySelector('#ufcAuth'), err = box.querySelector('.auth-err');
    const signup = box.querySelector('.auth').dataset.mode === 'signup';
    box.querySelectorAll('.seg [data-mode]').forEach((b) => b.addEventListener('click', () => onSwitch(b.dataset.mode)));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = form.username.value.trim(), password = form.password.value;
      if (!username || !password) return void (err.textContent = 'Fill in both fields.');
      if (signup && !/^[A-Za-z0-9_]{3,20}$/.test(username)) return void (err.textContent = 'Usernames are 3–20 letters, numbers or underscores.');
      if (signup && password.length < 8) return void (err.textContent = 'Passwords need at least 8 characters.');
      const btn = form.querySelector('[type=submit]');
      btn.disabled = true; err.textContent = '';
      try {
        const { user: u } = await api('POST', signup ? 'signup' : 'login', { username, password });
        setUser(u);
        await onDone();
      } catch (ex) {
        err.textContent = ex.message;
        btn.disabled = false;
      }
    });
    if (focus) setTimeout(() => form.username.focus({ preventScroll: true }), 50);
  }

  function authForm(mode = 'login', { back = showStart } = {}) {
    openOverlay(`
      <div class="ov ov-auth">
        <button type="button" class="back" id="ufcBack">← Back</button>
        ${authPanel(mode, null)}
      </div>`);
    $('#ufcBack').addEventListener('click', back);
    bindAuth(overlay, { onSwitch: (m) => authForm(m, { back }), onDone: back });
  }

  async function showLeaderboard() {
    const back = lastResult ? () => renderGameOver(lastResult) : showStart;
    openOverlay(`
      <div class="ov ov-lb">
        <button type="button" class="back" id="ufcBack">← Back</button>
        <div class="tag gold">Rankings</div>
        <h2 class="lb-title">Pound for pound</h2>
        <div class="lb" id="ufcLb"><div class="lb-empty">Pulling up the rankings…</div></div>
      </div>`);
    $('#ufcBack').addEventListener('click', back);
    $('#ufcBack').focus({ preventScroll: true });
    const box = $('#ufcLb');
    try {
      const { top, me, players } = await api('GET', 'leaderboard');
      if (!box.isConnected) return;
      const login = !user ? ' <button type="button" class="inline" id="ufcLbLogin">Log in</button> to get on it.' : '';
      if (!top.length) {
        box.innerHTML = `<div class="lb-empty">Nobody on the board yet. The first name up there could be yours.${login}</div>`;
      } else {
        const row = (r, cls = '') => `
          <li class="${cls}"><span class="lb-rank">${r.rank}</span><span class="lb-name">${esc(r.username)}</span>
          <span class="lb-games">${r.games} ${r.games === 1 ? 'fight' : 'fights'}</span><b class="lb-best">${r.best}</b></li>`;
        const mine = me && me.rank && !top.some((r) => r.rank === me.rank) ? `<ol class="lb-me">${row(me, 'me')}</ol>` : '';
        box.innerHTML = `
          <ol class="lb-list">${top.map((r) => row(r, me && r.rank === me.rank ? 'me' : '')).join('')}</ol>${mine}
          <div class="lb-foot">${players} ranked${me && !me.rank ? '. Get one right to join them.' : '.'}${login}</div>`;
        box.querySelector('.me')?.scrollIntoView({ block: 'nearest' });
      }
      $('#ufcLbLogin')?.addEventListener('click', () => authForm('login', { back: showLeaderboard }));
    } catch (ex) {
      if (box.isConnected) box.innerHTML = `<div class="lb-empty">Couldn't load the rankings: ${esc(ex.message)}</div>`;
    }
  }

  // Difficulty ramps up: early rounds use famous fighters and obvious gaps.
  function tier(s) {
    if (s < 4) return { top: 120, gap: 0.45 };
    if (s < 8) return { top: 260, gap: 0.28 };
    if (s < 14) return { top: 450, gap: 0.14 };
    if (s < 22) return { top: Infinity, gap: 0.06 };
    return { top: Infinity, gap: 0 };
  }

  function pickRound(L) {
    const t = tier(score);
    for (let attempt = 0; attempt < 1500; attempt++) {
      const relax = attempt > 900;
      const c = CATS[rand(CATS.length)];
      if (!relax && recentCats.includes(c.k)) continue;
      const a = val(L, c);
      if (a == null) continue;
      const R = pool[rand(relax ? pool.length : Math.min(pool.length, t.top))];
      if (R === L || (!relax && recentIds.includes(R.id))) continue;
      const b = val(R, c);
      if (b == null || fmt(c, a) === fmt(c, b)) continue; // no ties (as displayed)
      if (!relax && Math.abs(a - b) / spread[c.k] < t.gap) continue;
      recentCats = [...recentCats, c.k].slice(-8);
      recentIds = [...recentIds, R.id].slice(-40);
      return { cat: c, right: R };
    }
    throw new Error('could not find a matchup');
  }

  // ---------------------------------------------------------------- rendering
  function nameHtml(n) {
    const [first, ...rest] = n.split(' ');
    return rest.length ? `<span class="first">${esc(first)}</span> ${esc(rest.join(' '))}` : esc(n);
  }

  function paneEl(f) {
    const el = document.createElement('div');
    el.className = 'pane';
    const champ = f.s.titleWins > 0;
    el.innerHTML = `
      ${f.img ? `<img src="${esc(f.img)}" alt="${esc(f.n)}" draggable="false">` : fallbackHtml(f)}
      <div class="pane-shade"></div>
      ${f.file ? `<a class="pane-credit" href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(f.file)}" target="_blank" rel="noopener" title="Photo: Wikimedia Commons (view author &amp; license)" aria-label="Photo credit">i</a>` : ''}
      <div class="pane-body">
        <div class="tags">${f.div ? `<span>${esc(f.div)}</span>` : ''}${champ ? '<span class="gold">UFC champion</span>' : ''}</div>
        ${f.nick ? `<div class="nick">“${esc(f.nick)}”</div>` : ''}
        <div class="name">${nameHtml(f.n)}</div>
        <div class="rec">UFC record ${esc(f.rec)}${f.last ? ` · last fought ${esc(f.last)}` : ''}</div>
        <div class="stat"></div>
      </div>`;
    const img = el.querySelector('img');
    if (img) img.onerror = () => { img.insertAdjacentHTML('afterend', fallbackHtml(f)); img.remove(); };
    return el;
  }
  const fallbackHtml = (f) => `<div class="pane-fallback" style="--h:${hue(f.n)}"><span>${esc(initials(f.n))}</span></div>`;

  function setKnown(pane, f, c) {
    const st = pane.querySelector('.stat');
    st.classList.remove('fade'); void st.offsetWidth; st.classList.add('fade');
    st.innerHTML = `<div class="val">${fmt(c, val(f, c))}</div><div class="lbl">${esc(knownLabel(c))}</div>`;
  }

  function setGuess(pane, f, c, other) {
    const st = pane.querySelector('.stat');
    st.innerHTML = `
      <div class="btns">
        <button type="button" data-g="hi">${esc(c.hi)} <span>▲</span></button>
        <button type="button" data-g="lo">${esc(c.lo)} <span>▼</span></button>
      </div>
      <div class="lbl">${esc(guessLabel(c, other))}</div>`;
    st.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => guess(b.dataset.g)));
  }

  function reveal(pane, from, to, c, cls) {
    const st = pane.querySelector('.stat');
    st.innerHTML = `<div class="val ${cls}">${fmt(c, from)}</div><div class="lbl">${esc(knownLabel(c))}</div>`;
    const el = st.querySelector('.val');
    const start = performance.now(), dur = 850;
    const step = (t) => {
      const k = Math.min(1, (t - start) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(c, k < 1 ? from + (to - from) * e : to);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function setCategory(c) {
    catEl.classList.add('swap');
    setTimeout(() => {
      catEl.innerHTML = `<span class="grp">${GROUPS[c.g]}</span><span>${esc(capital(c.short))}</span>`;
      catEl.classList.remove('swap');
    }, 150);
  }
  function resetVs() { vs.className = 'ufc-vs'; vs.textContent = 'VS'; }
  function setScore(n, pop) {
    score = n;
    scoreEl.textContent = n;
    if (pop) { scoreEl.classList.remove('pop'); void scoreEl.offsetWidth; scoreEl.classList.add('pop'); }
  }
  const preload = (src) => new Promise((res) => {
    if (!src) return res();
    const i = new Image();
    i.onload = i.onerror = res;
    i.src = src;
    setTimeout(res, 2200); // don't stall the game on a slow image
  });

  // ---------------------------------------------------------------- game flow
  function start() {
    lastResult = null;
    runReq = api('POST', 'runs');
    runReq.catch(() => {}); // reported on the game-over screen
    setScore(0);
    recentCats = []; recentIds = [];
    left = pool[rand(Math.min(60, pool.length))];
    recentIds.push(left.id);
    ({ cat, right } = pickRound(left));
    track.classList.remove('slide');
    track.innerHTML = '';
    const lp = paneEl(left), rp = paneEl(right);
    track.append(lp, rp);
    setKnown(lp, left, cat);
    setGuess(rp, right, cat, left);
    setCategory(cat);
    resetVs();
    overlay.classList.add('hidden');
    root.classList.add('in-round');
    playing = true; busy = false;
    setTimeout(() => rp.querySelector('button')?.focus({ preventScroll: true }), 350);
  }

  function guess(dir) {
    if (!playing || busy) return;
    busy = true;
    const a = val(left, cat), b = val(right, cat);
    const correct = dir === 'hi' ? b > a : b < a;
    reveal(track.children[1], a, b, cat, correct ? 'ok' : 'no');
    setTimeout(() => {
      vs.className = 'ufc-vs ' + (correct ? 'ok' : 'no');
      vs.textContent = correct ? '✓' : '✕';
      if (correct) setScore(score + 1, true);
    }, 850);
    if (!correct) return void setTimeout(() => gameOver(a, b), 1900);

    // pick the next matchup now and load its photo while the reveal animates
    let next;
    try { score++; next = pickRound(right); } catch { next = null; } finally { score--; }
    const ready = Promise.all([new Promise((r) => setTimeout(r, 1450)), preload(next?.right.img)]);
    ready.then(() => (next ? advance(next) : gameOver(null, null, true)));
  }

  function advance(next) {
    left = right;
    ({ cat, right } = next);
    const pane = paneEl(right);
    setGuess(pane, right, cat, left);
    track.appendChild(pane);

    // the outgoing right pane becomes the new left: show its value for the new category
    setKnown(track.children[1], left, cat);
    setCategory(cat);
    resetVs();
    track.classList.add('slide');
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      track.classList.remove('slide');
      track.firstElementChild.remove();
      busy = false;
      track.children[1]?.querySelector('button')?.focus({ preventScroll: true });
    };
    track.addEventListener('transitionend', (e) => e.target === track && finish(), { once: true });
    setTimeout(finish, 1000);
  }

  function rank(s) {
    if (s >= 25) return 'G.O.A.T.';
    if (s >= 15) return 'Undisputed champion';
    if (s >= 10) return 'Title challenger';
    if (s >= 6) return 'Ranked contender';
    if (s >= 3) return 'Main card';
    return 'Prelims';
  }

  function shareUrl() {
    const local = /^(localhost|127\.|\[::1\]|192\.168\.|10\.)/.test(location.hostname);
    const text = `🥊 I scored ${score} on Tale of the Tape, the UFC higher-or-lower game (${rank(score)}).\n\nThink you know your fighters better?`;
    const params = new URLSearchParams({ text });
    if (!local) params.set('url', location.origin + location.pathname);
    return 'https://x.com/intent/post?' + params;
  }

  function gameOver(a, b, ranOut = false) {
    playing = false;
    const newBest = score > best;
    if (newBest) { best = score; bestEl.textContent = best; if (!user) saveGuestBest(best); }
    const result = {
      score, newBest, ranOut, share: shareUrl(), saved: 'pending',
      cmp: a == null ? null : { ln: left.n, rn: right.n, a: fmt(cat, a), b: fmt(cat, b), cat: cat.short },
    };
    lastResult = result;
    result.finishing = saveScore(result);
    renderGameOver(result);
  }

  function applySaved(result, r) {
    result.saved = 'ok';
    result.rankNo = r.rank;
    best = r.best; bestEl.textContent = best;
    if (user) user.best = r.best;
  }

  async function saveScore(result) {
    try {
      result.runId = (await runReq).id;
      const r = await api('POST', `runs/${result.runId}/finish`, { score: result.score });
      if (r.saved) applySaved(result, r);
      else result.saved = result.score > 0 ? 'guest' : 'guest-zero';
    } catch (ex) {
      result.saved = 'error';
      result.err = ex.message;
    }
    redraw(result);
  }

  // a guest logged in from the game-over screen: attach that game to the account
  async function claimScore(result) {
    try {
      await result.finishing; // the game may still be on its way to the server
      if (!result.runId) throw new Error('this game never reached the server');
      applySaved(result, await api('POST', `runs/${result.runId}/claim`));
      result.newBest = result.score >= best && result.score > 0;
    } catch (ex) {
      result.saved = 'error';
      result.err = ex.message;
    }
    redraw(result);
  }

  function statusHtml(r) {
    switch (r.saved) {
      case 'pending': return user ? 'Saving…' : '';
      case 'ok': return r.rankNo ? `Saved. You're <b>#${r.rankNo}</b> in the rankings.` : 'Saved.';
      case 'guest-zero':
        return user
          ? `Logged in as <b>${esc(user.username)}</b>. Every fight counts from here.`
          : 'Nothing to save on a zero. <button type="button" class="inline" data-act="login">Log in</button> and your next fight counts.';
      case 'error': return `Couldn't save this one: ${esc(r.err || 'server error')}`;
      default: return '';
    }
  }
  function bindStatus() {
    overlay.querySelector('.over-status [data-act=login]')
      ?.addEventListener('click', () => authForm('login', { back: () => renderGameOver(lastResult) }));
  }
  // update just the status line, so a half-typed login form beside it survives
  function redraw(r) {
    const el = lastResult === r && overlay.querySelector('.over-status');
    if (el) { el.innerHTML = statusHtml(r); bindStatus(); }
  }

  function tapeHtml(ln, rn, rows) {
    return `
      <div class="tape">
        <div class="tape-head"><span>${esc(ln)}</span><span class="vs">vs</span><span>${esc(rn)}</span></div>
        ${rows.map(([k, a, b, miss]) => `
          <div class="tape-row"><b class="t-l">${a}</b><span class="t-k">${esc(k)}</span><b class="t-r ${miss ? 'miss' : ''}">${b}</b></div>`).join('')}
      </div>`;
  }

  function renderGameOver(r, authMode = 'signup') {
    const guestSave = !user && r.score > 0 && ['pending', 'guest'].includes(r.saved);
    const kicker = r.ranOut ? 'You ran the table' : r.newBest ? 'New personal best' : 'Fight over';
    openOverlay(`
      <div class="ov ov-over ${guestSave ? 'split' : ''}">
        <div class="over-main">
          <div class="tag ${r.newBest ? 'gold' : ''}">${kicker}</div>
          <div class="over-score"><b>${r.score}</b><span>${r.score === 1 ? 'correct call' : 'correct calls'}</span></div>
          <div class="over-rank">${rank(r.score)}</div>
          ${r.cmp ? tapeHtml(r.cmp.ln, r.cmp.rn, [[r.cmp.cat, r.cmp.a, r.cmp.b, true]]) : ''}
          <div class="cta">
            <button class="btn red" id="ufcAgain" type="button">Run it back</button>
            <a class="btn dark" href="${esc(r.share)}" target="_blank" rel="noopener">${ICON.x} Post</a>
            <button class="btn dark icon" id="ufcLbOpen" type="button" title="Rankings" aria-label="Rankings">${ICON.rank}</button>
          </div>
          <div class="over-status" aria-live="polite">${statusHtml(r)}</div>
        </div>
        ${guestSave ? '<div class="over-side" id="ufcSide"></div>' : ''}
      </div>`);
    $('#ufcAgain').addEventListener('click', start);
    $('#ufcLbOpen').addEventListener('click', () => showLeaderboard());
    bindStatus();
    if (guestSave) bindClaim(r, authMode);
    $('#ufcAgain').focus({ preventScroll: true });
  }

  function bindClaim(r, mode) {
    const side = $('#ufcSide');
    side.innerHTML = authPanel(mode, r);
    bindAuth(side, {
      focus: false, // don't pop the phone keyboard over the result
      onSwitch: (m) => bindClaim(r, m),
      onDone: async () => {
        r.saved = 'pending';
        renderGameOver(r);
        await claimScore(r);
      },
    });
  }

  function showStart() {
    lastResult = null;
    const guest = authReady && !user;
    const [a, b] = pool;
    let tape = '';
    if (a && b) {
      const rows = ['height', 'reach', 'wins']
        .map((k) => CATS.find((c) => c.k === k))
        .filter((c) => val(a, c) != null && val(b, c) != null)
        .map((c) => [capital(c.short), fmt(c, val(a, c)), fmt(c, val(b, c))]);
      tape = tapeHtml(a.n, b.n, rows);
    }
    openOverlay(`
      <div class="ov ov-start">
        <div class="tag">UFC higher or lower</div>
        <h1 class="poster"><span>Tale of</span><span class="red">the Tape</span></h1>
        <p class="lede">${user ? `Welcome back, <b>${esc(user.username)}</b>. ` : ''}Two fighters, one stat. Is the fighter on the right higher or lower? Miss once and it's over.</p>
        ${tape}
        <div class="cta">
          <button class="btn red big" id="ufcStart" type="button" ${pool.length ? '' : 'disabled'}>${pool.length ? 'Start fight' : 'Loading fighters…'}</button>
          <button class="btn dark" id="ufcLbOpen" type="button">${ICON.rank} Rankings</button>
        </div>
        <p class="fine">${pool.length ? pool.length.toLocaleString('en-US') : '1,800+'} fighters / ${CATS.length} stats / arrow keys work too${guest ? `<br>No sign-up needed to play. <button type="button" class="inline" id="ufcLogin">Log in</button> to keep your scores.` : ''}</p>
      </div>`);
    $('#ufcStart').addEventListener('click', start);
    $('#ufcLbOpen').addEventListener('click', () => showLeaderboard());
    $('#ufcLogin')?.addEventListener('click', () => authForm('login'));
  }

  // keyboard: ↑ higher, ↓ lower, Enter to (re)start, only while the game is on screen
  document.addEventListener('keydown', (e) => {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
    const r = stage.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    if (playing && !busy && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      guess(e.key === 'ArrowUp' ? 'hi' : 'lo');
    }
  });

  // ---------------------------------------------------------------- boot
  showStart();
  api('GET', 'me')
    .then(({ user: u }) => setUser(u))
    .catch(() => setUser(null))
    .finally(() => {
      authReady = true;
      if (overlay.querySelector('#ufcStart')) showStart(); // refresh only the plain start screen
    });
  fetch('ufc.json')
    .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then((d) => {
      meta = d;
      pool = d.fighters;
      // spread (p10–p90) per stat, so "gap" means the same thing across categories
      for (const c of CATS) {
        const vals = pool.map((f) => val(f, c)).filter((v) => v != null).sort((x, y) => x - y);
        const p = (q) => vals[Math.floor(q * (vals.length - 1))];
        spread[c.k] = Math.max(p(0.9) - p(0.1), 1e-6);
      }
      // backdrop behind the start screen
      const a = pool[0], b = pool[1];
      track.innerHTML = '';
      track.append(paneEl(a), paneEl(b));
      const creditDate = new Date(d.updated + 'T00:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
      $('#ufcCredits').innerHTML =
        `Stats from <a href="http://ufcstats.com" target="_blank" rel="noopener">UFCStats.com</a> via ` +
        `<a href="https://github.com/Greco1899/scrape_ufc_stats" target="_blank" rel="noopener">scrape_ufc_stats</a>, UFC fights only, updated ${creditDate}. ` +
        `Photos from Wikimedia Commons (tap <b>i</b> on a photo for its license). Not affiliated with the UFC.`;
      if (overlay.querySelector('#ufcStart')) showStart(); // don't replace the login form or leaderboard
    })
    .catch((err) => {
      overlay.innerHTML = `<div class="ov"><div class="ov-kicker">Couldn't load fighters</div><p>${esc(err.message)}. Run <code>npm run build:ufc</code> and refresh.</p></div>`;
    });
})();
