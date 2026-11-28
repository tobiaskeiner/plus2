# plus2

A self-hosted speedcubing trainer: a solve timer with sessions and statistics, OLL and PLL trainers with spaced repetition, and a cross trainer that shows every optimal cross solution.

No login. It is meant to run behind something like a Cloudflare tunnel.

## Features

- **Solve timer.** Random-state 3x3 scrambles (Kociemba two-phase) with a cube preview. Hold <kbd>Space</kbd> (or touch and hold on a phone) until the time turns green, then release to start. Any key stops the timer. Optional WCA inspection: +2 for starting after 15 s, DNF after 17 s, spoken warnings at 8 and 12 s.
- **Sessions and statistics.** Single, ao3 (mean of 3), ao5, ao12, ao50 and ao100, each with current and best, plus the session mean. Averages trim the best and worst 5% as the WCA does. +2, DNF and a note per solve. A chart shows singles, ao5 and ao12 over the session.
- **OLL / PLL trainer.** All 57 OLL cases (CubeHead names, groups and notes from *How to Learn OLL in One Month*) and all 21 PLL cases (Feliks Zemdegs / Andy Klise sheet), each with alternative algorithms. Every case scramble is a random-state scramble with random AUF, so the scramble never gives away the algorithm. OLL scrambles also randomise the permutation.
  - *Random*: a random case each time.
  - *Learn*: SM-2 style spaced repetition. Grade yourself with <kbd>1</kbd>–<kbd>4</kbd>, or press <kbd>Space</kbd> to accept the grade suggested from your time against a target. Cases you miss come back within a minute or so, known cases come back after days. <kbd>H</kbd> shows the algorithm, but caps the grade at Hard.
  - *Selected*: random practice over the cases you ticked in the case list.
- **Cross trainer.** Pick a cross colour or go colour neutral. After the solve (or after pressing <kbd>S</kbd>) it lists every optimal solution, which is at most 8 moves. Solutions are written after the rotation that puts the cross colour on the bottom.
- **Layer diagrams** for every case are computed from the algorithm itself, so a picture can't disagree with its alg. PLL arrows are derived from the permutation.
- Light and dark themes. Works on phones and tablets.

## Run with Docker / Portainer

Data is stored in SQLite in the `/data` volume.

### Portainer

The compose file builds the image from this repo, so deploy it as a **Git repository** stack. (Portainer's web-editor stacks can't run `build:`.)

1. *Stacks → Add stack → Repository*
2. Repository URL: this repo. Compose path: `docker-compose.yml`
3. Deploy. The app listens on port `3000`. Point your Cloudflare tunnel at `http://<host>:3000`.

To paste the compose file into the web editor instead, first build the image on the Docker host (`docker build -t plus2:latest .`). Then remove the `build: .` line, so the stack uses the local `plus2:latest` image.

### Plain docker compose

```sh
docker compose up -d --build
```

### Configuration

| Variable   | Default | Meaning |
|------------|---------|---------|
| `PORT`     | `3000`  | HTTP port inside the container |
| `DATA_DIR` | `/data` | Where `plus2.db` is stored |
| `ORIGIN`   | unset   | Optional: the public URL, e.g. `https://plus2.example.com` |

Backup: copy `plus2.db` from the volume (e.g. `docker cp plus2:/data/plus2.db .`).

## Development

Requires Node 22.5+ (uses the built-in `node:sqlite`) and pnpm 12 (`corepack enable` picks the version from `package.json`).

```sh
pnpm install
pnpm dev         # http://localhost:5173
pnpm test        # cube model, alg sheet, cross solver, scrambles, stats, SRS
pnpm check       # svelte-check / TypeScript
```

The tests check every algorithm from the sheets in the simulator. Each case's main alg must keep F2L intact and solve its step, and every alternative must solve the same case. The OLL cases must all be distinct.

### Credits

- OLL case names, groups and notes come from *How to Learn OLL in One Month* by CubeHead.
- PLL algorithms come from the PLL sheet by Feliks Zemdegs and Andy Klise.
- Random-state scrambles use [cubejs](https://github.com/ldez/cubejs) (MIT), a JavaScript port of Herbert Kociemba's two-phase algorithm.
- Fonts: Host Grotesk and JetBrains Mono (SIL Open Font License), bundled via Fontsource.

### Stack

SvelteKit (adapter-node) · Svelte 5 · TypeScript · SQLite (`node:sqlite`) · [cubejs](https://github.com/ldez/cubejs) for the Kociemba solver · own 54-facelet cube model, cross solver (BFS distance table over the four cross edges) and SVG diagrams.

## License

[GPL-3.0-or-later](LICENSE)
