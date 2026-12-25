# Decisiones de la app (qué hay y por qué)

Ordenadas por tema. Cada una: decisión → motivo. Si se cambia una, se cambia aquí.

## Formato y publicación

- **Un solo `index.html`, sin build ni dependencias.** Se abre en el móvil u ordenador, sin red,
  y no hay nada que instalar. El CSS y el JS van dentro; el estado se guarda en `localStorage`.
- **Servidor local opcional**: `scripts/serve.sh` usa `python3 -m http.server` y lee las
  direcciones de la máquina en tiempo de ejecución (el repo no guarda IPs).
- **Publicada en GitHub Pages** desde `main` / raíz; HTTPS y URL fija.
- **Licencia MIT**.

## Modelo del tablero

- **Enrejado triangular con claves `"t:i:j"`** (`t` = 0/1, los dos flips del triángulo). Todo
  lo que hace el motor con la posición (vecinos, esquinas, emparejar) trabaja con coordenadas
  enteras: no hay geometría real en las reglas.
- **Los números de una pieza puesta se guardan por clave de vértice `"i,j"`**, no por índice:
  dos celdas que comparten vértice comparan la misma clave. Con eso, la regla del lado es
  leer dos claves y la del puente, una.
- **56 piezas únicas** (combinaciones con repetición de 3 números 0–5). La identidad de una
  pieza es su multiconjunto (`id = dígitos ordenados`, p. ej. `'245'`), y no se puede repetir.
- **Solo se dibuja lo que hace falta**: `renderBoard()` regenera el SVG entero desde `state`
  (vacías, destinos y puestas). No hay nodos por pieza que sincronizar.
- **Cámaras/viewBox**: el zoom y el desplazamiento se hacen cambiando el `viewBox`; arrastrar y
  pellizcar (o rueda) mueven `view.cx/cy/w`. Al poner una pieza fuera de pantalla, la vista se
  desplaza a medias para mantenerla visible.

## Reglas de juego

- **Una cara**: cada pieza tiene una sola cara impresa; se gira (3 rotaciones) y no se da la
  vuelta. Por eso `4-2-3` y `4-3-2` son distintos a la hora de colocar, y el motor solo prueba
  rotaciones de la lectura horaria de la pieza.
- **Lectura horaria**: en pantalla, sentido horario = arriba → abajo-derecha → abajo-izquierda
  (los ejes de pantalla tienen la `y` hacia abajo, y por eso `t=1` invierte el orden de sus
  vértices respecto a `t=0`).
- **Tecleo en orden de dibujo**: al añadir una pieza a la mano los tres toques son arriba,
  abajo-izquierda, abajo-derecha. Ese orden fija la cara (`state.arr`), y la ficha de la mano
  se dibuja tal cual. Se eligió así porque coincide con lo que se ve en la ficha.
- **Cara conocida / desconocida**: la cara de una pieza se aprende cuando entra en tu mano. Si
  no se conoce (piezas que nunca pasaron por tu mano, como las candidatas de las jugadas de
  otros), se aceptan las dos caras posibles para poder registrar la jugada; la candidata se
  dibuja en la orientación que encaja en esa casilla, para comparar con la pieza real.
- **Duplicados por multiconjunto**: teclear la misma pieza en otro orden se rechaza como «ya
  está en tu mano» y no cambia la cara guardada (solo hay una pieza de cada combinación). Para
  corregir un orden mal tecleado: bórrala de la mano («Editar») y vuelve a meterla.
- **Por lado**: si la casilla comparte lado con piezas puestas, **todos** los lados
  compartidos deben coincidir (dos números por lado).
- **Esquinas contradictorias**: dos piezas que solo comparten un vértice pueden llevar números
  distintos en ese vértice; la casilla que las toca por lado queda sin solución (conflicto) y
  no admite candidatas. Es un bloqueo legítimo del juego y no se fuerza nada.
- **Regla de la casa — «puente»**: una pieza entra en una casilla **sin lado en común** si
  coincide por **al menos dos esquinas** con piezas que solo la tocan por el vértice. Las
  esquinas que no coinciden se ignoran (como en juego normal). Entre las opciones válidas se
  elige la de más coincidencias. Una sola esquina no basta. Tras colocarla, sus lados son
  lados libres normales. Las casillas que solo admiten puente se dibujan con puntos.
- **Primera pieza**: se coloca libre en cualquiera de las 4 casillas del parche inicial
  (forman un rombo alrededor del origen) y conserva su cara. El selector, con el tablero vacío,
  muestra primero los **triples** y de mayor a menor (555 → 000) y luego el resto, porque
  empieza quien tiene el triple más alto.
- **Girar la primera pieza**: solo con el tablero en una pieza, desde su ficha («Girar ⟳»).
  Sirve para cuadrar con la mesa. Con cara conocida pasa por sus 3 rotaciones; si la cara es
  desconocida, por las 6 ordenaciones posibles (las dos caras) para poder acertar. Cada giro
  es un paso de deshacer.
- **No se abre ninguna ventana al colocar**. Tras poner una pieza se vuelve al tablero; si es
  la inicial y además es giratoria, sale un aviso pasajero de que se puede tocar para girarla.
  La ficha (girar / quitar) se abre tocando la pieza puesta.

## Uso e interfaz

- **Mano con teclado 0–5**: tres toques por pieza, en triángulo (arriba, abajo-izq, abajo-der),
  sin ordenar. Sin tope de piezas. «Editar» muestra una ✕ en cada ficha para quitarlas.
- **«7 al azar» (demos)**: mete 7 piezas distintas al azar, sin repetir las que ya tienes ni las
  que están en el tablero, cada una con una cara aleatoria; un solo paso de deshacer; si el
  mazo se queda corto añade las que haya y avisa cuando no queda ninguna.
- **Selector de casilla** (cuando alguien pone una pieza): al tocar una casilla vacía salen
  solo las candidatas que encajan en **esa** casilla, sin las ya gastadas. Al elegir una se
  coloca; no se abre ficha después.
- **Resaltado**: al seleccionar una pieza de la mano se marcan en verde todas las casillas
  donde encaja con los números ya puestos. Punto verde en la ficha = encaja ahora. Las líneas
  ámbar son los lados libres del tablero.
- **Cabecera**: deshacer (pila de snapshots JSON, máx. 80, una entrada por mutación), centrar,
  nueva partida (con confirmación), ayuda. El estado se guarda en `localStorage` con
  `{v: 2, state}`; la versión 1 (sin orden de piezas) se descarta.
- **Aviso de estado** en la cabecera: cuántas piezas de la mano encajan ahora, o en qué
  casillas encaja la seleccionada, o «ninguna encaja — roba del pozo».
- **Lo que se sirve**: el repo entero (app, tests y docs); no hay secretos en él.

## Trampas y porqués técnicos

- **Sin `setPointerCapture`** en `pointerdown` sobre el `<svg>`: redirige el `click` al propio
  `<svg>` y las casillas dejan de responder (un QA en Chromium real lo cazó; jsdom no lo ve).
  El arrastre se gestiona con listeners en `window`.
- **jsdom no tiene layout**: `stageDims()` cae a 390×480 cuando `getBoundingClientRect` da 0,
  y las pruebas pulsan elementos por selector, no por coordenadas.
- **Comparación de objetos**: `eq` de los tests usa `JSON.stringify`; para `at` (mapas de
  vértices) se compara con `eqObj` porque el orden de claves no importa.
- **Alcance**: fuera de la app la cámara, la puntuación y cualquier sugerencia de estrategia.
