# Triangular dominoes · assistant

Assistant for **Tri-Ominos** (triangular dominoes, 56 tiles with numbers 0–5 at the corners).
On every turn it tells you **which tiles in your hand fit and in which board cell**, and it
keeps the mirror of the board.

It is **one single file**: `index.html` (no dependencies, no install, no network).
Works in a phone browser (it can be added to the home screen) and on desktop.

```
index.html              the app (HTML + CSS + JS in one file)
scripts/serve.sh        local HTTP server to open it from the phone
tests/qa.js             20 rule + UI tests with jsdom
tests/browser-qa.js     smoke test in real Chromium (puppeteer-core)
AGENTS.md               code map, data model and invariants for whoever continues
docs/DECISIONS.md       rule and UI decisions, each with its reason
docs/capture.png        screenshot of the app on a phone
```

## Quick start

- **Published**: https://marcelgb-dev.github.io/triominos-cheater/
- **Just the file**: open `index.html` in the browser (phone or desktop). No network needed.
- **Serve it to the phone**: `scripts/serve.sh` (or `npm run serve`) starts Python's
  `http.server` on port 8080 (any other port: `scripts/serve.sh 9000`) and lists the machine's
  addresses to open it from a phone on the same network. No IPs are stored in the repo.

## Usage

1. **Your hand**: "+ Tile" and tap the three numbers (0–5) of each tile **in drawing order:
   top, bottom-left, bottom-right**. That order is the printed face of the tile (it can only be
   turned, not flipped), so 4‑2‑3 and 4‑3‑2 are not the same. It is saved in `localStorage`, so
   it survives reloads.
2. **The board**: when someone plays a tile on the table, tap the empty cell (dashed triangle)
   where it goes and pick which candidate shown below it is. The app already filters by the
   numbers on the shared side and leaves out spent tiles. With an empty board the picker lists
   the triples first, 555 down to 000 (whoever holds the highest triple opens).
3. **Playing**: tap a tile in your hand. The cells where it fits light up in green with the
   numbers already in place; tap a green cell to play it (it leaves your hand). Amber lines are
   the open sides of the board. A green dot on a tile = it fits right now.
4. Removing / undo: tap a placed tile to remove it; ↶ undoes; "Edit" removes tiles from the
   hand; ⟲ new game; ◎ recenter; drag and pinch (or wheel) to move/zoom.
   **"7 random"** adds 7 random tiles to the hand (for demos): it never repeats the tiles you
   already hold or the ones on the board, each with a random face, and one undo removes them.
5. **Turning the first tile**: placing a tile opens no window (if the first tile can be turned,
   a brief hint appears). While the board holds only the first tile, tap that tile and press
   "Turn ⟳". If the tile came through your hand it only turns (3 positions, fewer with repeated
   numbers); if it came from the picker and its face is unknown, all 6 are allowed so you can
   match your table. That changes which numbers face each side and, with them, every shape that
   can be built afterwards.

## Rules implemented

- 56 tiles: 3-number combinations with repetition of values 0 to 5.
- A tile is placed sharing **a whole side** with a placed tile: the **two** numbers on that
  side must match.
- **One face only**: a tile is a clockwise sequence (top → bottom-right → bottom-left) and can
  only be turned (3 rotations); it cannot be flipped. That is why 4‑2‑3 and 4‑3‑2 are different
  when placing. The face is learned when the tile enters your hand; while it is unknown (picker
  candidates, first tile from the picker) both faces are accepted and the picker draws the tile
  in the orientation that fits that cell.
- If the cell touches **several** neighbours, it must match all of them. If two neighbours that
  only share a corner carry different numbers at that corner, the cell is impossible (no
  candidates); that is a legitimate block of the game.
- **House rule — "bridge"**: a tile may also enter a cell **sharing no side**, if it matches on
  **at least two corners** with tiles already placed (each corner against a tile that only
  touches it at that point). Corners that do not match are ignored. Cells that only accept a
  bridge are drawn dotted; a tile with a single corner contact is not legal. Once placed, its
  sides become normal open sides.
- A tile cannot be repeated (there is only one of each kind), and no tile may hang without
  touching the board.

## Tests

- `tests/qa.js` — rules engine + UI flows with **jsdom** (no browser):
  ```sh
  npm install     # installs jsdom (devDependency)
  npm test
  ```
  Covers: 56 tiles, first cell, single neighbour (6 candidates minus spent ones), hexagon
  corner (single forced tile), bridge (two matching corners with no shared side; one corner is
  not enough), fuzz of 400 legal moves with bridges checking consistency, add-tile keypad with
  duplicates/backspace, cell picker, green highlight with numbers, turning the first tile
  (6 positions when the face is unknown, back to the start; the control disappears with the
  2nd tile), one face (typed order = face; the mirror does not fit; a known face turns in
  3 positions; a duplicate in another order is rejected and does not change the face), first
  picker with the triples first (555→000) and the rest after, the "7 random" button (7 distinct
  tiles, never the ones on the board, single undo, warning when none are left), playing from
  the hand, removing a tile, editing the hand, new game and persistence.
- `tests/browser-qa.js` — smoke test in **real Chromium** (390×844 layout, keypad, playing,
  turning, picker, bridge, zoom) with puppeteer-core:
  ```sh
  npm install
  CHROME=/path/to/chrome npm run qa:browser     # APP_URL=... to test a served copy
  ```
  Lesson learned there: **do not** use `setPointerCapture` on `pointerdown` over the `<svg>`;
  it redirects the `click` to the `<svg>` itself and cells stop responding.
- `scripts/serve.sh` also serves the repo folder; it exposes nothing beyond these files.

## Documentation for continuing

- `AGENTS.md` — map of `index.html`, data model and invariants, pitfalls, recipe to add
  something.
- `docs/DECISIONS.md` — every rule or UI decision and its reason.

## License

MIT — see [LICENSE](LICENSE).
