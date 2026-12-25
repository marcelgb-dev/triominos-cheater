# AGENTS.md — guía para continuar este repo

App de un solo archivo: **`index.html`** (HTML + CSS + JS vanilla, sin build, sin dependencias).
Asistente para Tri-Ominos (dominó triangular, 56 piezas, números 0–5): llevas el espejo del
tablero y la app te dice qué piezas de tu mano encajan y en qué casilla.

- Usuario: abre `index.html` en el móvil u ordenador, o la versión publicada en GitHub Pages.
- Para servirla en la red local: `scripts/serve.sh [puerto]` (Python `http.server`).
- Pruebas: `npm install && npm test` (jsdom, sin navegador). Opcional, en Chromium real:
  `CHROME=/ruta/a/chrome npm run qa:browser`.

## Convenciones

- **UI, README y docs en español. Identificadores y comentarios de código en inglés.**
- Los números de la mano se teclean en **orden de dibujo**: arriba, abajo-izquierda,
  abajo-derecha. En pantalla, el sentido **horario** es arriba → abajo-derecha → abajo-izquierda.
- Cada pieza tiene **una sola cara** impresa: se gira (3 rotaciones), no se da la vuelta.
- Al tocar código: `node --check` del `<script>` extraído y `npm test` antes de dar por bueno.
  Los cambios de reglas van con test nuevo en `tests/qa.js` (los nombres de los tests son la
  especificación).

## Mapa de `index.html`

Todo el JS vive en un IIFE `(function(){ 'use strict'; … })()` al final del archivo, en este orden:

| Bloque | Qué hace |
|---|---|
| *(CSS, líneas ~15–140)* | Tema oscuro; `.cell-*` (vacías / puente / objetivo / puestas), `.hand-*`, `.sheet`, `.cand` |
| **triangular lattice** | `cellKey`/`parseKey` (`"t:i:j"`), `vkey` (`"i,j"`), `px`, `cellVerts`, `cellsAtVertex`, `info(key)` (precalcula vértices, vecinos por lado `edges` y por esquina `corner`, y `cwIdx`/`cwVs`), `cellPath`, `centroidOf` |
| **the 56 tiles** | `TILES` (ids = dígitos ordenados, p. ej. `'245'`) y `BY_ID` |
| **state** | `STORE_KEY`/`STORE_V`, `state`, `ui`, `history`, `persist()`, `snapshot()`, `emptyBoard()` |
| **rules** | `constraints` (números exigidos por vecinos de lado), `normCw`, `cwFromArr`, `rotationsOf`, `arrangements`, `cwOptions`, `cornerHits`, `cornerNumbers`, `atFromCw`, **`placement(key, id)`** (decide si una pieza entra y con qué reparto), `usedIds`, `frontier`, `candidates`, `placementsFor`, `isTilePlayable` |
| **mutations** | `playTile`, `isBridgeCell`, `initialArrangements`, `rotateInitial`, `removePlaced`, `resetGame`, `undo` |
| **view** | `view` (centro + ancho visible), `centerOnBoard`, `stageDims`, `applyViewBox`, `ensureVisible`, `clamp` |
| **DOM refs / toast** | referencias por id y `toast(msg)` |
| **rendering** | `numPos`, `renderBoard`, `glyph` (triángulo de la mano), `renderHand`, `statusText`, `renderSheet` (hojas: `pick`, `add`, `placed`, `newgame`, `help`), `render()` |
| **actions** | `closeSheet`, `openSheet`, `onCellClick`, `afterPlace`, `addRandomTiles`, `finishAdd` |
| **events** | click delegado en `#board` (casillas), `#hand` (fichas), `#sheet` (botones), botones de cabecera, `#btn-demo`, `#btn-add`, `#btn-edit`, scrim |
| **pan & zoom** | punteros en `window` + rueda; **no** hay `setPointerCapture` (ver trampas) |
| **boot / test hook** | `load()` valida el guardado; `window.TM` expone el motor y el estado para tests |

## Modelo de datos (invariantes)

```js
state = {
  board: { "t:i:j": { id: "245", at: { "0,0": 5, "1,0": 2, "0,1": 4 } } },
  hand:  ["014", "223"],          // ids de pieza, ordenados; UNA pieza por multiconjunto
  arr:   { "234": [4, 2, 3] }     // cara conocida tal como se tecleó: [arriba, abajo-izq, abajo-der]
}
```

- Comparte **clave de celda** `"t:i:j"` con `t ∈ {0,1}` (dos flips del triángulo en el enrejado):
  - `t=0`: vértices `(i,j) (i+1,j) (i,j+1)` — `cwIdx = [0,1,2]`.
  - `t=1`: vértices `(i+1,j) (i,j+1) (i+1,j+1)` — `cwIdx = [0,2,1]` (en pantalla va al revés).
- El reparto de números de una pieza puesta (`at`) va por **clave de vértice** `"i,j"`, no por
  índice: compartir un vértice entre celdas es comparar claves.
- `arr[id]` es la única verdad sobre la cara de una pieza; `cwOptions(id)` deriva de ahí su
  lectura horaria normalizada. **Si un id no está en `arr`, su cara es desconocida** y se
  admiten las dos posibles (lo usa el selector y la pieza inicial).
- `history` es una pila de `JSON.stringify(state)`; cada mutación llama `snapshot()` antes.
- `localStorage` guarda `{v: 2, state}`. Cambiar el esquema ⇒ subir `STORE_V` (v1 se descarta).
- `S = 72` es el lado del triángulo en unidades del `viewBox`; todo el dibujo es SVG generado
  por `renderBoard()` a partir de `state` (no hay DOM por pieza).
- Clases de celda vacía: `cell-empty` (lado), `cell-empty bridge` (solo puente), `picked`
  (casilla abierta en el selector); jugada: `cell-placed`; destino válido: `cell-target` +
  `num ghost`; lados libres: `line.open`.

## Reglas implementadas (resumen)

1. **Lado**: toda casilla con vecino de lado debe coincidir en los dos vértices del lado
   (`constraints`). Si dos vecinos de lado se contradicen en un vértice ⇒ casilla bloqueada.
2. **Una cara**: `placement` solo prueba rotaciones (`cwOptions`); con cara desconocida, las
   dos (`arrangements` = 6 permutaciones).
3. **Puente** (regla de la casa): sin vecino de lado y ≥2 esquinas que tocan piezas (solo
   vértice) con el número igual; entre las opciones válidas gana la de más coincidencias.
   Las esquinas que no coinciden se ignoran. Tras ponerla, sus lados son libres normales.
4. **Primera pieza**: se coloca libre en cualquier casilla del parche inicial de 4; conserva
   su cara. `rotateInitial` la gira mientras el tablero tenga solo esa pieza: 3 posiciones si
   la cara se conoce, 6 si no.
5. **Sin repetir pieza**: `usedIds()` excluye del selector/hand lo ya puesto.

## Trampas conocidas (verificadas)

- **No usar `setPointerCapture` en `pointerdown`** sobre el `<svg>`: redirige el `click` al
  propio `<svg>` y las casillas dejan de responder en un navegador real (jsdom no lo ve).
- jsdom no implementa layout (`getBoundingClientRect` da 0): `stageDims()` cae a 390×480 y la
  UI se prueba por clics delegados, no por coordenadas.
- En `tests/qa.js`, `eq` compara `JSON.stringify`, así que los objetos con distinto orden de
  claves salen distintos: para `at` usar `eqObj`.
- El botón de demo (`btn-demo`) y el de añadir (`btn-add`) comparten `state.arr`: una pieza
  añadida a mano fija su cara; borrarla y volver a teclearla en otro orden la cambia.
- Las hojas (`renderSheet`) se reconstruyen enteras con `innerHTML`: no guardan estado propio
  salvo `entry` en la hoja `add`.

## Cómo añadir algo (receta)

1. Toca el motor en la sección **rules** con una función pura (recibe `key`/`id`, lee `state`).
2. Haz que `render*` y `onCellClick` la usen; si cambia la UI, añade estilos arriba.
3. Añade caso(s) en `tests/qa.js`: uno de motor y, si toca flujo, uno de UI con `fresh()`.
4. `npm test` (20/20) y, si tienes Chromium, `CHROME=… npm run qa:browser`.
5. Actualiza `docs/DECISIONES.md` si cambia una regla y el README si cambia el uso.

## Documentación

- `README.md` — uso, reglas y pruebas para el usuario.
- `docs/DECISIONES.md` — cada decisión de regla/diseño y su motivo.
- `docs/captura.png` — captura de la app en el móvil.
