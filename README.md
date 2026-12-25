# Dominó triangular · asistente

Asistente para **Tri-Ominos** (dominó triangular, 56 piezas con números 0–5 en las esquinas).
Dice, en cada turno, **qué piezas de tu mano encajan y en qué casilla del tablero**, y lleva
el espejo del tablero.

Es **un solo archivo**: `index.html` (sin dependencias, sin instalación, sin red).
Funciona en el navegador del móvil (se puede añadir a la pantalla de inicio) y en escritorio.

```
index.html              la app (HTML + CSS + JS en un archivo)
scripts/serve.sh        servidor HTTP local para abrirla desde el móvil
tests/qa.js             20 pruebas de reglas y UI con jsdom
tests/browser-qa.js     humo en Chromium real (puppeteer-core)
AGENTS.md               mapa del código, modelo de datos e invariantes para continuar
docs/DECISIONES.md      decisiones de reglas y de interfaz, con su motivo
docs/captura.png        captura de la app en el móvil
```

## Arranque rápido

- **Publicada**: https://marcelgb-dev.github.io/triominos-cheater/
- **Solo el archivo**: abre `index.html` en el navegador (móvil u ordenador). No necesita red.
- **Servirlo al móvil**: `scripts/serve.sh` (o `npm run serve`) levanta un `http.server` de
  Python en el puerto 8080 (admite otro: `scripts/serve.sh 9000`) y lista las direcciones de
  la máquina para abrirlo desde el móvil en la misma red. No hay IPs guardadas en el repo.

## Uso

1. **Tu mano**: «+ Pieza» y toca los tres números (0–5) de cada pieza **en el orden
   del dibujo: arriba, abajo-izquierda, abajo-derecha**. Ese orden es la cara impresa de la
   pieza (solo se puede girar, no dar la vuelta), así que 4‑2‑3 y 4‑3‑2 no son lo mismo. Se
   guarda en `localStorage`, así que sobrevive a recargas.
2. **El tablero**: cuando alguien ponga una pieza en la mesa, toca la casilla vacía (triángulo
   discontinuo) donde va y elige cuál es de las candidatas que salen abajo. La app ya filtra por
   los números del lado compartido y descarta las piezas gastadas. Con el tablero vacío, el
   selector pone primero los triples, de 555 a 000 (empieza quien tiene el triple más alto).
3. **Jugar**: toca una pieza de tu mano. Se marcan en verde las casillas donde entra, con los
   números ya colocados; toca una casilla verde para jugarla (desaparece de la mano).
   Las líneas ámbar son los lados libres del tablero. El punto verde en una pieza = encaja ahora.
4. Quitar/deshacer: toca una pieza puesta para quitarla; ↶ deshace; «Editar» borra piezas de la
   mano; ⟲ nueva partida; ◎ recentra; arrastra y pellizca (o rueda) para mover/zoom.
   **«7 al azar»** añade 7 piezas aleatorias a la mano (para demos): nunca repite las que ya
   tienes ni las que están en el tablero, cada una con una cara al azar, y se deshace de una vez.
5. **Girar la pieza inicial**: al colocar una pieza no se abre ninguna ventana (si la inicial
   se puede girar, sale un aviso pasajero). Mientras el tablero solo tenga la primera pieza,
   toca esa pieza y pulsa «Girar ⟳». Si la pieza pasó por tu mano, solo la gira (3 posiciones, las menos si
   hay números repetidos); si entró desde el selector y su cara no se conoce, permite las 6
   para poder cuadrarla con la mesa. Eso cambia qué números miran a cada lado y, con ellos,
   todas las formas que se pueden construir después.

## Reglas que implementa

- Hay 56 piezas: combinaciones con repetición de 3 números de 0 a 5.
- Una pieza se coloca compartiendo **un lado completo** con una pieza puesta: los **dos**
  números de ese lado deben coincidir.
- **Una sola cara**: la pieza es una secuencia en sentido horario (arriba → abajo-derecha →
  abajo-izquierda) y solo se puede girar (3 rotaciones); no se puede voltear. Por eso 4‑2‑3 y
  4‑3‑2 son piezas distintas para colocar. La cara se aprende cuando la piezas entra en tu
  mano; mientras no se conozca (candidatas del selector, pieza inicial del selector) se
  admiten las dos caras posibles y el selector dibuja la pieza en la orientación que encaja
  en la casilla.
- Si la casilla toca a **varios** vecinos, debe coincidir con todos. Si dos vecinos que solo
  comparten una esquina tienen números distintos en esa esquina, la casilla es imposible
  (queda sin candidatas); es un bloqueo legítimo del juego.
- **Regla de la casa — «puente»**: una pieza también puede entrar en una casilla **sin
  compartir ningún lado**, si coincide por **al menos dos esquinas** con piezas ya puestas
  (cada esquina contra una pieza que solo la toca en ese punto). Las esquinas que no coinciden
  se ignoran. Las casillas que solo admiten puente se dibujan con puntos; una pieza con un
  único contacto de esquina no es legal. Tras colocarla, sus lados quedan como lados libres
  normales.
- No se puede repetir una pieza (solo hay una de cada tipo) ni colocar piezas colgando sin
  tocar el tablero.

## Pruebas

- `tests/qa.js` — motor de reglas + flujos de UI con **jsdom** (sin navegador):
  ```sh
  npm install     # instala jsdom (devDependency)
  npm test
  ```
  Cubre: 56 piezas, casilla inicial, vecino único (6 candidatas menos gastadas), esquina de
  hexágono (pieza forzada única), puente (dos esquinas coincidentes sin lado común; una sola
  esquina no basta), fuzz de 400 jugadas legales con puentes comprobando consistencia,
  teclado de añadir con duplicados/borrado, picker de casilla, resaltado verde con números,
  girar la pieza inicial (6 giros vuelven al inicio; desaparece el control con la 2.ª pieza),
  una sola cara (orden tecleado = cara; el espejo no encaja; con cara conocida el giro tiene
  3 posiciones; duplicado con otro orden se rechaza y no cambia la cara), primer selector con
  los triples delante (555→000) y el resto después, botón «7 al azar» (7 piezas distintas, sin
  tocar las del tablero, deshacer en un paso, y aviso cuando no quedan piezas),
  jugar desde la mano, quitar pieza, editar mano, nueva partida y persistencia.
- `tests/browser-qa.js` — humo en **Chromium real** (layout a 390×844, teclado, jugar,
  girar, selector, puente, zoom) con puppeteer-core:
  ```sh
  npm install
  CHROME=/ruta/a/chrome npm run qa:browser     # APP_URL=... para probar contra un servidor
  ```
  Aviso aprendido ahí: **no** usar `setPointerCapture` en `pointerdown` sobre el `<svg>`,
  redirige el `click` al propio `<svg>` y las casillas dejan de responder.
- `scripts/serve.sh` sirve también la carpeta del repo; no expone nada más que estos archivos.

## Documentación para continuar

- `AGENTS.md` — mapa de `index.html`, modelo de datos e invariantes, trampas, receta para
  añadir algo.
- `docs/DECISIONES.md` — cada decisión de regla o de interfaz y su motivo.

## Licencia

MIT — ver [LICENSE](LICENSE).
