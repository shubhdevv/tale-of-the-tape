# Tale of the Tape: UFC higher or lower

Two UFC fighters appear side by side. Guess whether the fighter on the right has a higher or lower stat than the one on the left. One wrong guess ends the game.

- Every UFC fighter with 3+ UFC fights (about 1,900), 39 stats (record, striking, grappling, physical)
- It gets harder as your score goes up
- You can share your score on X
- Anyone can play as a guest, as often as they like. After a game they can save the score by signing up (unique username + password) or logging in, and their best goes on a leaderboard

The game itself is static (`public/`). Accounts and the leaderboard are a small API in `functions/api/` (Cloudflare Pages Functions) backed by a D1 (SQLite) database; the schema is in `migrations/`.

## Run locally

```
npm run dev        # applies migrations to the local DB, then serves http://localhost:3000
```

The local database lives in `.wrangler/state/`. `npm run serve:static` serves only the game without the API.

### How accounts and scores work

- Passwords are hashed with PBKDF2-SHA256 (100,000 iterations, random salt). Sessions are random tokens in an HttpOnly cookie; only their SHA-256 is stored.
- 10 failed logins for a username within 15 minutes locks that username out for the rest of the window.
- Starting a game opens a *run* on the server; the final score is submitted once to that run. A guest's run has no owner; logging in within an hour of the game attaches it to the account (`POST /api/runs/:id/claim`). Scores that arrive faster than the reveal animation allows (about 1.2 s per point) are rejected. The game logic runs in the browser, so a determined cheater can still fake a plausible score; making it cheat-proof would mean moving matchups and answers to the server.

## Update the fighter data

```
npm run build:ufc -- --refresh
```

- **Stats:** UFCStats.com data, taken from the public [scrape_ufc_stats](https://github.com/Greco1899/scrape_ufc_stats) dataset. It covers UFC fights only, and includes fighters with at least 3 UFC fights. Fighters without a Wikipedia photo are shown as an initials card.
- **Photos:** freely licensed images from Wikipedia and Wikimedia Commons. Each photo has an ⓘ link to its author and license.

## Deploy

The site is live at **https://tale-of-the-tape.pages.dev** on Cloudflare Pages.

The D1 database `tale-of-the-tape` already exists and its id is in `wrangler.jsonc`, which binds it to the site as `DB` on every deploy. To set it up on a different Cloudflare account instead:

```
npx wrangler login
npx wrangler d1 create tale-of-the-tape     # put the printed database_id into wrangler.jsonc
npm run db:migrate                          # creates the tables in the remote database
```

To publish changes:

```
npm run deploy
```

It uploads `public/` and the functions in `functions/`. There's no build step. Run `npm run db:migrate` again whenever a new file is added to `migrations/`.

If the site address ever changes, update the X link-preview tags with:

```
node scripts/set-site-url.mjs https://your-site.pages.dev
```

To regenerate the share image, render `scripts/og.html` at 1200×630 and save it as `public/og.png`.
