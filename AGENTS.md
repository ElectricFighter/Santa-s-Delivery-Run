# AGENTS.md

Guidance for AI assistants working in this repository.

## Project

- The game is a Three.js endless runner. `index.html` holds the markup and
  styles; the game logic lives in plain (non-module) scripts under `js/`.
  There is no build step, linter, or test runner — verify edits by reading
  back the changed regions. Open `index.html` directly in a browser
  (file://) to play.
- The game is designed to run on both **PC browsers** (desktop/laptop) and
  **mobile devices** (smartphones/tablets). Touch controls (swipe gestures)
  are supported alongside keyboard input (arrow keys, A/D), and the UI
  adapts responsively to different screen sizes.
- Module paradigm: every `js/` file is an IIFE that attaches itself to the
  global `SantaGame` namespace (`window.SantaGame`), so the game works over
  file:// and the same files can later be converted to ES modules and
  bundled for production. Script load order in `index.html` matters:
  `config` → `audio` → `models` → `game` → `main`.
- Shared mutable state lives in `SantaGame.state` (defined in `js/config.js`).

### File map

- `index.html` — page markup, CSS, Three.js CDN tag and the ordered module
  `<script>` tags.
- `js/config.js` — creates the `SantaGame` namespace; all tunable constants
  (lanes, world bounds, building dimensions, `SPAWN_RATIOS`), the shared
  `skyscraperWidth()` helper and the shared `state` object.
- `js/audio.js` — Web Audio API sound effects (sleigh bells, pops, ouch),
  synthesised with no audio files, plus the looping background music track
  loaded from `assets/audio/` whose playback rate tracks the game speed.
- `js/models.js` — all Three.js model builders (lanes, Santa, reindeer,
  drone, pigeon, Grinch-elf, tower, chimney house, city buildings).
- `js/game.js` — gameplay rules: obstacle spawning, lane control, collisions,
  deliveries, HUD updates, start/end game.
- `js/main.js` — entry point: scene/renderer setup and the main
  requestAnimationFrame loop.

## Creating new files

- Every newly created file must begin with a header comment (`/** … */` for
  JS files) stating what the file is used for and what it exposes.
- Every newly created file must also be listed in the **File map** section
  above with a one-line description of its purpose.

## Comments & JSDoc conventions

- Document only the **current behavior** of the code.
- Do not record change history in comments, e.g. "raised from X to Y",
  "lowered from the previous Z", "no longer", "instead of the old …",
  "was changed to …". If a comment mentions what the code used to do, it
  should describe what the code does instead.
- Explaining *why* non-obvious invariants exist is fine and encouraged
  (e.g. "these values must add up to 1", "phase is stable per obstacle so
  animations never snap") — rationale, not history.
- Keep the existing style: `// ============ NAME ============` section
  headers and a `/** … */` JSDoc block above each function.