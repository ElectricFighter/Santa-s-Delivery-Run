# AGENTS.md

Guidance for AI assistants working in this repository.

## Project

- `Santa's Snow Runner.html` is a single-file Three.js endless runner; all
  game code (HTML/CSS/JS) lives in that one file. There is no build step,
  linter, or test runner — verify edits by reading back the changed regions.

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