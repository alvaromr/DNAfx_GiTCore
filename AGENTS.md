# DNAfx GiT Core — guitar presets

A web editor (the dashboard) for the **Harley Benton DNAfx GiT Core** pedal (model HB80, Mooer-based), driven over
USB with WebHID, and the presets (`.phb`) made for it. How to start and use it: `README.md`.

A clone's user may keep their own opinions on how their presets sound in `AGENTS.local.md` at the repo root, which
git ignores and a fresh clone does not have: read it if it exists (`docs/decisions/agents-local-md.md`).

## Commands

Run `pnpm install` once; it also installs the hooks of `.githooks/`. The scripts are in `package.json`:

- `pnpm check`: the gate. Biome (format and lint), strict TypeScript over the JSDoc types of `src/`, `scripts/` and
  `test/`, and `pnpm test`.
- `pnpm test`: `node:test` in random order (it prints the seed; `--test-random-seed` repeats it), with 100 % coverage
  measured by c8, because Node's own coverage adds up the copies of a module wrongly.
- `pnpm fix`: formats, then runs the gate.
- `pnpm serve`: the local server, `scripts/serve.js`.
- `pnpm check:data`: checks the owner's presets and backups in `data/`, outside the gate (see «Presets»).
- `pnpm run audit`: known vulnerabilities and new versions of the dev tools.

## Architecture

- `src/` is the page exactly as the browser loads it, with no build and no runtime dependencies: `index.html`,
  `style.css`, the mixer and pedal drawings `mixer-panel.png` and `pedal-panel.svg`, the drum box's recordings in
  `drums/` (third party: its `LICENSE.md`), the factory backup in `factory/` and the ES modules of `js/` (entry point:
  `app.js`). Each module says in its header what it does. `scripts/serve.js` serves `src/` at `/dashboard/`,
  `data/presets/` at `/presets/` and the owner's test riff, `data/riff.wav`, at `/riff.wav`, and nothing else.
- Pure core: `catalog.js`, `codec.js`, `analysis.js`, `plan.js`, `help.js`, `mixer.js` and `pattern.js` import only
  each other and use no browser API, so Node tests import them directly. The USB adapter is `device.js`; the views and
  `session.js` sit on top, and `app.js` wires them.
- Shared state lives in `state.js`; each field has one owner module, named there, and only that module changes it.
  The drum box keeps its own in `drumbox.js`, and only that module changes it.
- No module imports itself through others, and importing any module but `app.js` touches no page, storage or audio.
- Every colour is a `:root` token of `style.css`; the modules write only `var(--token)`, such as the grid's
  category colours in `analysis.js`.
- `test/architecture.test.js` and `test/import.test.js` enforce these five rules in the gate.
- The view tests open the page in a headless DOM (`test/page.js`) with a fake pedal (`test/fake-pedal.js`) and a fake
  server; each test opens its own page, with its own copy of the modules. The test data is in `test/fixtures/`, taken
  from factory presets.

## Non-negotiables

- The gate passes before every commit; the pre-commit hook runs it, and no hook is bypassed. — A red commit breaks
  bisect and every branch cut from it.
- Test first: a failing test for every behaviour change and bug, then the code. — A test seen failing is proven to
  test something.
- 100 % coverage of lines, branches and functions; the only exclusion is the server's entry point, which
  `test/serve-smoke.test.js` starts for real. — Below 100 % nobody can tell which gap matters.
- Tests never touch a real USB device, the network, the owner's `data/` or the owner's running server. — They run
  often and unattended, and a clone has no `data/`.
- Nothing of the owner's enters git: presets, backups and notes go to `data/`, which git ignores. — History keeps
  whatever enters it.
- Every third-party file has its row in `NOTICE.md`: source, owner and terms. — The MIT licence covers only the
  project's own work, so anything else must say whose it is.
- The server listens on 127.0.0.1 only and serves only requests addressed to it. — Another machine, or a web page
  through DNS rebinding, could read it otherwise.
- English for code, comments, docs (`README.md` included), this guide and commits; Spanish only for what the user
  reads while using it: the page and what the scripts print. — English is the shared language of tools and
  contributors; the user reads Spanish.
- Commits: `Area: Imperative summary`, at most 72 characters and with no final period; Area is `Dashboard`, `Tests`,
  `Tooling`, `Docs`, `Repo` or `Skill`; the body says why. The commit-msg hook checks the subject. — One convention
  makes the history readable and scannable.
- One logical change per commit, behaviour changes apart from refactors. — Each one can be reviewed, reverted and
  bisected alone.
- A change updates everything it affects in the same commit: code, tests, help texts, `README.md`, this guide and the
  skill. — The next change is planned from what the files say.

## Decisions

Before changing a practice, read `docs/decisions/`.

## Presets

All the technical reference is in the skill `dnafx-git-core-presets` (`.claude/skills/dnafx-git-core-presets/`):
the `.phb` format, the models, recipes by genre, tone problems, adapting presets from guitarpatches.com and sources.
**Use it whenever you work on presets.**

The `.phb` go in `data/presets/`, the folder the dashboard lists (`README.md`, «Your data»), and each has its row in
`data/presets/CATALOGO.md`: update it when adding, removing or changing one. After writing a `.phb`, or saving a
backup in `data/backups/`, run `pnpm check:data`.

## Recording audio over USB

The pedal's sound card (`README.md`, «USB audio») is recorded on macOS with AVAudioEngine (a small Swift program written
for the take; the repo has none), not ffmpeg: the ffmpeg capture (avfoundation) lost about 10 % of the samples, and
the take came out full of clicks.
