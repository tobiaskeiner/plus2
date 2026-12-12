<p align="center">
  <img src="src/lib/assets/favicon.svg" alt="plus2 logo" width="96" height="96">
</p>

<h1 align="center">plus2</h1>

<p align="center">
  A self-hosted speedcubing timer with F2L, OLL, PLL and cross trainers.
</p>

<p align="center">
  <a href="https://github.com/tobiaskeiner/plus2/actions/workflows/ci.yml"><img src="https://github.com/tobiaskeiner/plus2/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0--or--later-blue" alt="License: GPL-3.0-or-later"></a>
  <img src="https://img.shields.io/badge/node-%E2%89%A526-5fa04e?logo=nodedotjs&logoColor=white" alt="Node ≥26">
  <img src="https://img.shields.io/badge/pnpm-12-f69220?logo=pnpm&logoColor=white" alt="pnpm 12">
  <img src="https://img.shields.io/badge/SvelteKit-Svelte%205-ff3e00?logo=svelte&logoColor=white" alt="SvelteKit / Svelte 5">
  <img src="https://img.shields.io/badge/SQLite-node%3Asqlite-003b57?logo=sqlite&logoColor=white" alt="SQLite">
  <img src="https://img.shields.io/badge/docker-ready-2496ed?logo=docker&logoColor=white" alt="Docker ready">
</p>

---

plus2 is a solve timer with sessions and statistics, plus trainers for F2L, OLL, PLL and the cross. It stores everything in a single SQLite file, has no accounts, and is meant to run on your own server.

## Features

- **Timer** – random-state 3x3 scrambles (Kociemba two-phase) with a cube preview, hold-to-start on keyboard and touch, and optional WCA inspection with +2 / DNF and spoken warnings at 8 and 12 seconds.
- **Subset scrambles** – instead of random state, the timer can scramble with only some moves: 2-gen R U or L U, Roux M U, 3-gen F R U, R U L or R r U, the domino subgroup or half turns only, or set up last slot + last layer (random state with three pairs solved). Pick the type above the scramble.
- **Statistics** – single, mo3, ao5, ao12, ao50 and ao100 (current and best), session mean, WCA-style trimming, +2 / DNF / notes per solve and a chart of singles, ao5 and ao12.
- **OLL / PLL trainer** – all 57 OLL and 21 PLL cases with alternative algorithms. Case scrambles are random-state with random AUF, so they never give the algorithm away. They are precomputed with a long search, so they are short and the next case shows up instantly.
  - *Random* – a random case every time.
  - *Learn* – SM-2 style spaced repetition, graded by hand (<kbd>1</kbd>–<kbd>4</kbd>) or from your time against a target.
  - *Selected* – practice only the cases you picked.
- **F2L trainer** – all 41 F2L cases for every slot (front right, front left, back right, back left), plus 10 cases where the edge sits in another slot, with the same Random, Learn and Selected modes. Pick the slots to practise; each scramble sets one pair up over a random last layer.
- **Cross trainer** – fixed colour or colour neutral; shows every optimal cross solution (at most 8 moves) after the solve.
- **Case diagrams** generated from the algorithms themselves, including PLL arrows derived from the permutation and F2L pairs drawn from the slot's side.
- **Progress page** with times and learning progress per case.
- **Personal bests** – a solve that beats every session's best single, ao5, ao12, ao50 or ao100 says so right away (and a long session's own bests too); a +2 or DNF takes it back.
- **Activity page** – a year of practice day by day, the current and longest streak, the last twelve weeks of solves, training and crosses, every personal record with its date, and milestones to work towards (solve counts, streaks, sub-X singles and averages, cases known).
- **Camera splits** (optional, per browser) – a webcam films each solve and [cubevision](https://github.com/10FX/cubevision) ([AMD fork](https://github.com/tobiaskeiner/cubevision)) reads the moves, giving cross, F2L, OLL and PLL times, moves, TPS and pauses. See [Camera splits](#camera-splits).
- **Works offline** – install it as an app from the browser (Add to Home Screen). With no connection it still opens, times and scrambles (3x3 scrambles made in the browser by the same generator, trainer scrambles from the app's own files), and keeps every solve, training result and setting in the browser until the server has it, even across reloads. Offline install needs HTTPS (or `localhost`), which a Cloudflare tunnel or reverse proxy gives you.
- Light and dark themes, works on phones and tablets.

## Quick start

```sh
git clone https://github.com/tobiaskeiner/plus2.git
cd plus2
docker compose up -d --build
```

The app is then available at <http://localhost:4730>. Data lives in the `plus2-data` volume.

### Configuration

| Variable   | Default | Description |
|------------|---------|-------------|
| `PORT`     | `3000`  | HTTP port inside the container |
| `DATA_DIR` | `/data` | Directory that holds `plus2.db` |
| `ORIGIN`   | –       | Public URL, e.g. `https://plus2.example.com` (recommended behind a reverse proxy or tunnel) |
| `BODY_SIZE_LIMIT` | `64M` | Largest request the server accepts, which caps the size of an imported file |

To back up your data, use **Settings → Your data → Download backup**. It saves every session, solve, training attempt and setting as one JSON file. **Import a file** reads that file back, or a csTimer export (csTimer → Export → Export to file). You can add the file to what is there, skipping solves you already have, or replace everything with a plus2 backup. Before a replace, plus2 saves a copy of the current data to `DATA_DIR/backups/`.

You can also copy the database itself out of the volume:

```sh
docker cp plus2:/data/plus2.db .
```

## Camera splits

The analysis runs on the computer with the webcam, not on the server: a helper, `cubevision serve` from [tobiaskeiner/cubevision](https://github.com/tobiaskeiner/cubevision) (a fork with AMD MIGraphX support), reads the camera while the timer runs and answers the splits when it stops. The browser talks to it directly at `http://localhost:4731`.

```sh
cd ~/dev/cubevision
scripts/serve.sh --allow-origin https://your-plus2-address   # CUBE_CROP=W:H:X:Y picks the part of the 1080p frame read
```

Then turn on **Settings → Camera splits → Film solves** in that browser, and use **Show camera** to place the cube. Each analysis is stored with its solve and included in backups.

## Development

Requires Node 26+ (see `.nvmrc`) and pnpm 12. Node 25+ no longer ships corepack, so run `npm install -g corepack && corepack enable` once and it picks the right pnpm version.

```sh
pnpm install
pnpm dev     # http://localhost:5173
pnpm test    # cube model, algorithms, cross solver, scrambles, stats, SRS
pnpm check   # svelte-check / TypeScript
pnpm build   # production build in ./build
```

The test suite runs every algorithm through the cube simulator: each main algorithm must keep F2L intact and solve its step (an F2L algorithm must keep the cross and the other slots), every alternative must solve the same case, and all OLL and F2L cases must be distinct.

### Tech stack

SvelteKit (adapter-node) · Svelte 5 · TypeScript · SQLite via `node:sqlite` · [cubejs](https://github.com/ldez/cubejs) for the two-phase solver · a custom 54-facelet cube model, BFS cross solver and SVG diagram renderer.

### Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). UI changes are made with the [taste skill](https://github.com/Leonxlnx/taste-skill).

## Credits

- OLL case names, groups and notes from *How to Learn OLL in One Month* by CubeHead.
- PLL algorithms from the PLL sheet by Feliks Zemdegs and Andy Klise.
- F2L algorithms from *F2L Algorithms – All Four Slot Angles* by Feliks Zemdegs and Andy Klise and *F2L Algorithms – Some Useful Cases* by Feliks Zemdegs.
- Random-state scrambles by [cubejs](https://github.com/ldez/cubejs) (MIT), a port of Herbert Kociemba's two-phase algorithm.
- Fonts: Host Grotesk and JetBrains Mono (SIL Open Font License) via Fontsource.

## License

[GPL-3.0-or-later](LICENSE)
