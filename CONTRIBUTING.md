# Contributing to plus2

Thanks for helping out. plus2 is a small, self-hosted speedcubing timer, so the bar is simple: changes should be focused, tested, and look like they belong in the app.

The one rule to remember: **every UI change goes through the [taste skill](https://github.com/Leonxlnx/taste-skill)** (`design-taste-frontend`). See [UI changes](#ui-changes-use-the-taste-skill) below.

## Getting set up

You need:

- **Node 26+** (the version in `.nvmrc`; plus2 uses the built-in `node:sqlite`)
- **pnpm 12** (Node 25+ no longer ships corepack: run `npm install -g corepack && corepack enable` once, and it picks the version pinned in `package.json`)
- **Chrome or Chromium** if you touch the UI, for the taste skill's checks and screenshots

```sh
git clone https://github.com/tobiaskeiner/plus2.git
cd plus2
pnpm install
pnpm dev     # http://localhost:5173
```

Local data goes to `./data` (gitignored). To try the production setup instead, run `docker compose up -d --build` and open <http://localhost:4730>.

## Before you open a pull request

CI runs these on every pull request, so run them locally first:

```sh
pnpm check   # svelte-check / TypeScript
pnpm test    # vitest: cube model, algorithms, cross solver, scrambles, stats, SRS, backups
pnpm build   # production build
pnpm test:e2e  # Playwright: builds, then drives the real app in Chromium
```

### End-to-end tests

`e2e/*.e2e.ts` run the production build (`node build`) in Chromium against a throwaway data folder, so your `./data` is never touched. Every test starts on an empty database. Run `pnpm exec playwright install chromium` once, then `pnpm test:e2e` (or `pnpm exec playwright test <file>` after a `pnpm build`). `--ui` and `--debug` help when one fails; traces of failed tests are in `test-results/`.

A feature isn't covered until its **failure paths** are too. For every new flow, add tests for what the user sees when it goes wrong, not just when it works:

- the server is down or times out (`breakRoute(page, url, 'abort')` or a 5xx): the "Waiting for the server" notice appears, nothing is lost, and "Try again" saves it
- the server refuses it (4xx): the "server refused" notice, and no retry loop
- invalid input, in the UI and straight against the API (`e2e/api.e2e.ts`): a clear 4xx with a reason, never a 500 and never a half-stored record
- destructive actions ask for confirmation first

The `page` fixture also fails a test on any uncaught exception in the page, so an error path that crashes instead of telling the user is caught too. Phone-only behaviour (touch) goes in `e2e/mobile.e2e.ts`, which runs on a Pixel 7 profile.

## Code conventions

- **Svelte 5 with runes.** Runes mode is forced for the whole project; use `$state`, `$derived`, `$props` and friends, not the legacy syntax. Shared reactive state lives in `*.svelte.ts` files in `src/lib`.
- **TypeScript, strict.** No `any` escapes to quiet `svelte-check`.
- **Where things go:**
  - `src/lib/cube/`: the 54-facelet cube model, algorithms, cases, the cross solver and the case scramble pools
  - `src/lib/server/`: SQLite (`node:sqlite`), scrambles, backups. Server-only code stays here.
  - `src/lib/components/`: Svelte components
  - `src/routes/`: pages, plus the JSON API under `src/routes/api/`
- **Tests sit next to the code** as `*.test.ts`. New logic in `src/lib` (stats, SRS, backup format, cube code) needs tests. Algorithms are checked by the simulator: a main algorithm must keep F2L intact and solve its step, and every alternative must solve the same case. If you add or change an algorithm, the existing suite has to stay green.
- **Case scrambles are precomputed.** The trainers pick scrambles from `src/lib/cube/pools/*.json`, made by `pnpm scrambles` (`scripts/gen-scrambles.ts`). If you add a case, or a slot to an F2L case, run `pnpm scrambles --missing` to fill in just the new entries; `pools.test.ts` fails until you do. A full rebuild takes over an hour.
- **Imports** can use the `#lib/*` alias for `src/lib/*`.

### Dependencies

Dependencies are pinned to exact versions, and pnpm only installs versions that have been published for at least three days (see `pnpm-workspace.yaml`). Add packages with `pnpm add <pkg>`, which writes an exact version, and commit the updated `pnpm-lock.yaml`. Please keep new dependencies to a minimum; plus2 does a lot with very little. Dependabot handles routine updates.

## UI changes: use the taste skill

Any change that someone will see (a new page or component, layout, colours, type, spacing, motion, or a restyle) must be made with the **design-taste-frontend** skill from [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill), and checked with its tools before you open the pull request. This keeps plus2 consistent and stops it drifting into generic AI-looking UI.

### Install it

The skill needs **Node 22+** and **Chrome, Edge or Chromium** (ffmpeg is optional).

With the skills CLI (works with Claude Code, Cursor, Codex and other agents):

```sh
npx skills add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend" -g
```

`-g` installs it for your user rather than into this repo. If you install it into the project instead, don't commit the `.agents/`, `.claude/skills/` or `skills-lock.json` it creates (they're gitignored).

Or, in Claude Code, as a plugin:

```text
/plugin marketplace add Leonxlnx/taste-skill
/plugin install taste-skill@taste-skill
```

### Work inside the existing design

plus2 already has a design system that was set up with the taste skill. Its "deal" is recorded at the top of [`src/app.css`](src/app.css): kind software, the stone-blueprint palette (warm stone ground, blueprint blue accent), Host Grotesk with JetBrains Mono, soft radius, solid buttons, and a light motion layer.

- **Extend that system; don't deal a new one.** Use the tokens in `src/app.css` (`--p-*` colours, `--s-*` spacing, `--t-*` type sizes, `--r-*` radii, `--m-*` and `--ease*` motion, `--c-*` sticker colours) rather than hard-coded values. A change to the deal itself (palette, fonts, radius, button style) needs its own pull request and a clear reason.
- **It's an app, not a landing page.** Follow the skill's rules for type, colour, spacing, states and motion, but skip the landing-page parts (heroes, photo sections, dealt scenes) unless the change is actually a marketing page.
- **Keep the timer fast and calm.** Nothing should animate or shift while the timer is running or during inspection.
- **Check both themes and small screens.** plus2 has light and dark themes and is used on phones and tablets. Look at your change in both themes, at desktop width and at a phone width (390px), and with keyboard and touch input where it applies.
- **Run the skill's checks** (its layout check and screenshot scripts) against the pages you changed and fix what they report. Their output goes to `.taste-skill/` and `shots/`, which are gitignored.

### Show it in the pull request

Add before and after screenshots of the changed UI to the pull request, in light and dark mode, at desktop and phone width. Mention that you used the taste skill and anything its checks flagged that you chose to leave.

## Branches, commits and pull requests

- **Branch** off `main` with a prefix that says what kind of change it is: `feat/…`, `fix/…`, `chore/…` or `docs/…` (for example `feat/camera-analysis`, `fix/srs-selection`).
- **Commit messages** are short, imperative and say what the change does for the user, optionally with the area in front: `Trainer: introduce new cases in random order`, `Add data import and export to the settings page`.
- **One topic per pull request.** Describe what changed and why, how you tested it, and add screenshots for UI changes. Update the README if you change a feature, setting or environment variable that it documents.
- CI (`check`, `test`, `build`, `e2e`) must pass before a pull request is merged.

## Data and backups

plus2 stores everything in one SQLite file and people rely on their backups. If you change the database schema or the backup format:

- existing databases must keep working (migrate them, don't break them)
- older plus2 backup files and csTimer exports must still import
- add tests in `src/lib/server/backup.test.ts`, `db.test.ts` or `src/lib/backup.test.ts`

## Reporting bugs and ideas

Open an [issue](https://github.com/tobiaskeiner/plus2/issues) with what you did, what you expected and what happened. For the timer or trainers, include the browser and device, and the scramble or case if it's relevant. For camera splits, say which cubevision version you ran.

## License

plus2 is licensed under [GPL-3.0-or-later](LICENSE). By contributing, you agree that your contributions are licensed under the same terms.
