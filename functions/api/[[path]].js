// JSON API for accounts and the leaderboard (Cloudflare Pages Function, D1 bound as env.DB).
//
//   POST /api/signup              { username, password }  → { user }
//   POST /api/login               { username, password }  → { user }
//   POST /api/logout                                      → { ok }
//   GET  /api/me                                          → { user | null }
//   POST /api/runs                                        → { id }        (start a game, guest or logged in)
//   POST /api/runs/:id/finish     { score }               → { saved: true, best, newBest, rank } or, for a guest,
//                                                           { saved: false, claimable: true }
//   POST /api/runs/:id/claim                              → { saved: true, best, newBest, rank }  (logged in)
//   GET  /api/leaderboard                                 → { top, me }

import {
  SESSION_COOKIE, SESSION_DAYS, hashPassword, verifyPassword, randomToken, sha256Hex, readCookie, sessionCookie,
} from '../../lib/auth.js';

const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
const PASSWORD_MIN = 8, PASSWORD_MAX = 128;
const LOGIN_FAIL_LIMIT = 10, LOGIN_FAIL_WINDOW = 15 * 60_000;
// Each correct guess takes ~1.45 s of reveal animation in the client, so a run can't score faster than this.
const MIN_MS_PER_POINT = 1200;
const RUN_TTL = 6 * 3600_000;
const CLAIM_TTL = 3600_000; // a guest has an hour after a game to log in and save its score
const LEADERBOARD_SIZE = 50;

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

async function body(request) {
  try { return await request.json(); } catch { throw new HttpError(400, 'Invalid JSON'); }
}

function sameOrigin(request) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) throw new HttpError(403, 'Cross-origin request refused');
}

async function currentUser(request, env) {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  return env.DB.prepare(
    `SELECT u.id, u.username, u.best, u.games FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
  ).bind(await sha256Hex(token), Date.now()).first();
}

async function requireUser(request, env) {
  const user = await currentUser(request, env);
  if (!user) throw new HttpError(401, 'Log in first');
  return user;
}

async function startSession(request, env, user) {
  const token = randomToken();
  const maxAge = SESSION_DAYS * 86400;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at <= ?').bind(Date.now()),
    env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .bind(await sha256Hex(token), user.id, Date.now() + maxAge * 1000),
  ]);
  return json({ user: publicUser(user) }, 200, { 'set-cookie': sessionCookie(request, token, maxAge) });
}

const publicUser = (u) => ({ username: u.username, best: u.best ?? 0, games: u.games ?? 0 });

function readCredentials(data) {
  const username = typeof data.username === 'string' ? data.username.trim() : '';
  const password = typeof data.password === 'string' ? data.password : '';
  return { username, password };
}

async function rankOf(env, user) {
  if (!user.best) return null;
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS ahead FROM users
     WHERE best > ?1 OR (best = ?1 AND best_at < ?2) OR (best = ?1 AND best_at = ?2 AND id < ?3)`,
  ).bind(user.best, user.best_at, user.id).first();
  return row.ahead + 1;
}

// ------------------------------------------------------------------ routes

async function signup(request, env) {
  const { username, password } = readCredentials(await body(request));
  if (!USERNAME_RE.test(username)) throw new HttpError(400, 'Username must be 3–20 letters, numbers or underscores');
  if (password.length < PASSWORD_MIN) throw new HttpError(400, `Password must be at least ${PASSWORD_MIN} characters`);
  if (password.length > PASSWORD_MAX) throw new HttpError(400, `Password must be at most ${PASSWORD_MAX} characters`);

  const { hash, salt } = await hashPassword(password);
  let user;
  try {
    user = await env.DB.prepare(
      `INSERT INTO users (username, pw_hash, pw_salt, created_at) VALUES (?, ?, ?, ?)
       RETURNING id, username, best, games`,
    ).bind(username, hash, salt, Date.now()).first();
  } catch (err) {
    if (/UNIQUE/i.test(String(err.message))) throw new HttpError(409, 'That username is taken');
    throw err;
  }
  return startSession(request, env, user);
}

async function login(request, env) {
  const { username, password } = readCredentials(await body(request));
  if (!username || !password) throw new HttpError(400, 'Enter your username and password');

  const now = Date.now();
  const { fails } = await env.DB.prepare('SELECT COUNT(*) AS fails FROM login_failures WHERE username = ? AND at > ?')
    .bind(username, now - LOGIN_FAIL_WINDOW).first();
  if (fails >= LOGIN_FAIL_LIMIT) throw new HttpError(429, 'Too many failed attempts. Try again in 15 minutes.');

  const user = await env.DB.prepare('SELECT id, username, best, games, pw_hash, pw_salt FROM users WHERE username = ?')
    .bind(username).first();
  if (!user || !(await verifyPassword(password, user.pw_hash, user.pw_salt))) {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO login_failures (username, at) VALUES (?, ?)').bind(username, now),
      env.DB.prepare('DELETE FROM login_failures WHERE at < ?').bind(now - 86400_000),
    ]);
    throw new HttpError(401, 'Wrong username or password');
  }
  return startSession(request, env, user);
}

async function logout(request, env) {
  const token = readCookie(request, SESSION_COOKIE);
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256Hex(token)).run();
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie(request, '', 0) });
}

async function me(request, env) {
  const user = await currentUser(request, env);
  return json({ user: user ? publicUser(user) : null });
}

// Anyone can start a game. A logged-in player's run is theirs from the start; a guest's run has no owner.
async function startRun(request, env) {
  const user = await currentUser(request, env);
  const id = randomToken(16), now = Date.now();
  await env.DB.batch([
    // housekeeping: abandoned runs, and guest scores nobody claimed
    user
      ? env.DB.prepare('DELETE FROM runs WHERE user_id = ? AND finished_at IS NULL AND started_at < ?').bind(user.id, now - RUN_TTL)
      : env.DB.prepare('DELETE FROM runs WHERE user_id IS NULL AND started_at < ?').bind(now - 86400_000),
    env.DB.prepare('INSERT INTO runs (id, user_id, started_at) VALUES (?, ?, ?)').bind(id, user?.id ?? null, now),
  ]);
  return json({ id });
}

// Adds a finished run's score to a player's record and returns their standing.
async function credit(env, userId, score, at) {
  const before = await env.DB.prepare('SELECT best FROM users WHERE id = ?').bind(userId).first();
  // SET expressions all see the old row, so `best` in the CASEs is the previous best.
  await env.DB.prepare(
    `UPDATE users SET games = games + 1,
       best_at = CASE WHEN ?1 > best THEN ?2 ELSE best_at END,
       best    = CASE WHEN ?1 > best THEN ?1 ELSE best END
     WHERE id = ?3`,
  ).bind(score, at, userId).run();
  const updated = await env.DB.prepare('SELECT id, best, best_at FROM users WHERE id = ?').bind(userId).first();
  return { best: updated.best, newBest: score > before.best, rank: await rankOf(env, updated) };
}

async function finishRun(request, env, runId) {
  const user = await currentUser(request, env);
  const { score } = await body(request);
  if (!Number.isInteger(score) || score < 0 || score > 10_000) throw new HttpError(400, 'Invalid score');

  const run = await env.DB.prepare('SELECT user_id, started_at, finished_at FROM runs WHERE id = ?').bind(runId).first();
  if (!run || (run.user_id != null && run.user_id !== user?.id)) throw new HttpError(404, 'Unknown game');
  if (run.finished_at != null) throw new HttpError(409, 'This game was already scored');

  const now = Date.now(), elapsed = now - run.started_at;
  if (elapsed > RUN_TTL) throw new HttpError(410, 'This game expired');
  if (score > Math.floor(elapsed / MIN_MS_PER_POINT) + 1) throw new HttpError(422, 'Score not accepted');

  const closed = await env.DB.prepare('UPDATE runs SET finished_at = ?, score = ? WHERE id = ? AND finished_at IS NULL')
    .bind(now, score, runId).run();
  if (!closed.meta.changes) throw new HttpError(409, 'This game was already scored');

  // A guest's score waits in the run until they log in and claim it.
  if (run.user_id == null) return json({ saved: false, claimable: true });
  return json({ saved: true, ...(await credit(env, run.user_id, score, now)) });
}

// After playing as a guest, log in (or sign up) and attach that game's score to the account.
async function claimRun(request, env, runId) {
  const user = await requireUser(request, env);
  const now = Date.now();
  const run = await env.DB.prepare('SELECT user_id, finished_at, score FROM runs WHERE id = ?').bind(runId).first();
  if (!run || run.finished_at == null) throw new HttpError(404, 'Unknown game');
  if (run.user_id === user.id) throw new HttpError(409, 'This score is already saved');
  if (run.user_id != null) throw new HttpError(404, 'Unknown game');
  if (now - run.finished_at > CLAIM_TTL) throw new HttpError(410, 'This score is too old to save');

  const taken = await env.DB.prepare('UPDATE runs SET user_id = ? WHERE id = ? AND user_id IS NULL').bind(user.id, runId).run();
  if (!taken.meta.changes) throw new HttpError(409, 'This score was already saved');
  return json({ saved: true, ...(await credit(env, user.id, run.score, run.finished_at)) });
}

async function leaderboard(request, env) {
  const { results } = await env.DB.prepare(
    `SELECT username, best, games FROM users WHERE best > 0 ORDER BY best DESC, best_at ASC, id ASC LIMIT ?`,
  ).bind(LEADERBOARD_SIZE).all();
  const top = results.map((r, i) => ({ rank: i + 1, ...r }));

  let mine = null;
  const user = await currentUser(request, env);
  if (user) {
    const full = await env.DB.prepare('SELECT id, best, best_at FROM users WHERE id = ?').bind(user.id).first();
    mine = { username: user.username, best: full.best, games: user.games, rank: await rankOf(env, full) };
  }
  const { players } = await env.DB.prepare('SELECT COUNT(*) AS players FROM users WHERE best > 0').first();
  return json({ top, me: mine, players });
}

// ------------------------------------------------------------------ router

export async function onRequest({ request, env, params }) {
  const parts = params.path || [];
  const route = `${request.method} /${parts.join('/')}`;
  try {
    if (request.method !== 'GET') {
      sameOrigin(request);
      // Requiring JSON on every write means a cross-site HTML form can't trigger one (it would need a CORS preflight).
      if (!(request.headers.get('content-type') || '').includes('application/json')) throw new HttpError(415, 'Expected JSON');
    }
    if (!env.DB) throw new HttpError(500, 'Database not configured');

    if (route === 'POST /signup') return await signup(request, env);
    if (route === 'POST /login') return await login(request, env);
    if (route === 'POST /logout') return await logout(request, env);
    if (route === 'GET /me') return await me(request, env);
    if (route === 'GET /leaderboard') return await leaderboard(request, env);
    if (route === 'POST /runs') return await startRun(request, env);
    if (request.method === 'POST' && parts.length === 3 && parts[0] === 'runs') {
      if (parts[2] === 'finish') return await finishRun(request, env, parts[1]);
      if (parts[2] === 'claim') return await claimRun(request, env, parts[1]);
    }
    return json({ error: 'Not found' }, 404);
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message }, err.status);
    console.error(err);
    return json({ error: 'Something went wrong' }, 500);
  }
}
