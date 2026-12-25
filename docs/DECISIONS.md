# App decisions (what exists and why)

Grouped by topic. Each one: decision → reason. If a decision changes, change this file.

## Format and publishing

- **A single `index.html`, no build, no dependencies.** Opens on phone or desktop, offline,
  nothing to install. CSS and JS live inside; state is kept in `localStorage`.
- **Optional local server**: `scripts/serve.sh` uses `python3 -m http.server` and reads the
  machine's addresses at run time (the repo stores no IPs).
- **Published on GitHub Pages** from `main` / root; HTTPS and a fixed URL.
- **MIT license**.

## Board model

- **Triangular lattice with keys `"t:i:j"`** (`t` = 0/1, the two flips of a triangle). Everything
  the engine does with position (neighbours, corners, matching) works on integer coordinates:
  there is no real geometry in the rules.
- **Numbers of a placed tile are stored by vertex key `"i,j"`**, not by index: two cells that
  share a vertex compare the same key. That makes the side rule a read of two keys and the
  bridge rule a read of one.
- **56 unique tiles** (combinations with repetition of 3 numbers, 0–5). A tile's identity is its
  multiset (`id` = sorted digits, e.g. `'245'`), and no tile can be repeated.
- **Only what is needed is drawn**: `renderBoard()` rebuilds the whole SVG from `state`
  (empty cells, targets, placed tiles). There are no per-tile nodes to keep in sync.
- **Camera / viewBox**: zoom and pan change the `viewBox`; dragging and pinching (or the wheel)
  move `view.cx/cy/w`. When a placed tile would be off screen, the view shifts halfway to keep
  it visible.

## Game rules

- **One face**: every tile has a single printed face; it turns (3 rotations) and is never
  flipped. So `4-2-3` and `4-3-2` are different when placing, and the engine only tries
  rotations of the tile's clockwise reading.
- **Clockwise reading**: on screen, clockwise is top → bottom-right → bottom-left (screen `y`
  grows downwards, which is why flip `t=1` reverses the order of its vertices relative to
  `t=0`).
- **Typing in drawing order**: when adding a tile to the hand the three taps are top,
  bottom-left, bottom-right. That order fixes the face (`state.arr`) and the hand tile is
  drawn exactly like that. It was chosen because it matches what you see on the tile.
- **Known vs unknown face**: a tile's face is learned when it enters your hand. If it is not
  known (tiles that never went through your hand, such as the candidates of other players'
  moves), both faces are accepted so the move can be recorded; the candidate is drawn in the
  orientation that fits that cell, to compare with the real tile.
- **Duplicates by multiset**: typing the same tile in another order is rejected as "already in
  your hand" and does not change the stored face (there is only one tile of each combination).
  To fix a mistyped order: remove it from the hand ("Edit") and add it again.
- **By side**: if the cell shares a side with placed tiles, **every** shared side must match
  (two numbers per side).
- **Contradictory corners**: two tiles that only share a vertex may carry different numbers at
  that vertex; the cell touching both by side has no solution (conflict) and accepts no
  candidates. It is a legitimate block of the game and nothing is forced.
- **House rule — "bridge"**: a tile enters a cell **with no shared side** if it matches on **at
  least two corners** with tiles that only touch it at the vertex. Corners that do not match
  are ignored (as in normal play). Among the valid options, the one with most matches wins. A
  single corner is not enough. Once placed, its sides are normal open sides. Cells that only
  accept a bridge are drawn dotted.
- **First tile**: placed freely in any of the 4 cells of the start patch (a diamond around the
  origin) and keeps its face. With an empty board the picker lists the **triples** first, from
  highest to lowest (555 → 000) and then the rest, because whoever holds the highest triple
  opens.
- **Turning the first tile**: only while the board holds a single tile, from its sheet
  ("Turn ⟳"). It is meant to match the table. With a known face it cycles through its 3
  rotations; with an unknown face it cycles through all 6 orders (both faces) so it can match.
  Each turn is one undo step.
- **Placing never opens a sheet**. After a tile is placed you are back on the board; if it is
  the first tile and it can turn, a brief hint says it may be tapped to turn it. A placed
  tile's sheet (turn / remove) opens by tapping the tile.

## Use and interface

- **Hand keypad 0–5**: three taps per tile, laid out as a triangle (top, bottom-left,
  bottom-right), no sorting. No limit on hand size. "Edit" shows a ✕ on each tile to remove it.
- **"7 random" (demos)**: adds 7 distinct random tiles, never the ones already in the hand or
  on the board, each with a random face; a single undo step; if the deck runs short it adds
  what is left and warns when nothing is left.
- **Cell picker** (when someone else plays): tapping an empty cell lists only the candidates
  that fit **that** cell, minus spent tiles. Choosing one places it; no sheet opens afterwards.
- **Highlight**: selecting a tile from the hand marks in green every cell where it fits, with
  the numbers already in place. A green dot on a tile = it fits right now. Amber lines are the
  board's open sides.
- **Header**: undo (stack of JSON snapshots, max 80, one entry per mutation), recenter, new
  game (with confirmation), help. State is saved in `localStorage` as `{v: 2, state}`; version
  1 (which had no typing order) is discarded.
- **Status line** in the header: how many hand tiles fit right now, or where the selected tile
  fits, or "no tile fits — draw from the well".
- **What is served**: the whole repo (app, tests, docs); there are no secrets in it.

## Technical traps and reasons

- **No `setPointerCapture`** on `pointerdown` over the `<svg>`: it redirects the `click` to the
  `<svg>` itself and cells stop responding (a real-Chromium QA caught it; jsdom cannot see it).
  Dragging is handled with listeners on `window`.
- **jsdom has no layout**: `stageDims()` falls back to 390×480 when `getBoundingClientRect`
  returns 0, and the tests tap elements by selector, not by coordinates.
- **Object comparison**: the tests' `eq` uses `JSON.stringify`; for `at` (vertex maps) `eqObj`
  is used because key order must not matter.
- **Scope**: outside the app are the camera, scoring and any strategy hint.
