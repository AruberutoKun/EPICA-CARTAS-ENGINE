# API · 0.1

Build with `npm run build`. Inside this checkout, import ESM subpaths as in [duel.mjs](examples/duel.mjs). To use the library in another local project, build here first, then run `npm install ../EPICA-CARTAS-ENGINE` from a sibling project. Type declarations live beside the emitted JavaScript in `dist/`.

## One turn

```js
import { crearCombate, acciones, ejecutar } from 'epica-cartas-engine/combate'

const unit = { id: 'unit', type: 'creature', cost: 2, atk: 2, res: 4, keywords: [], effects: [] }
const deck = Array.from({ length: 20 }, () => ({ ...unit }))
const board = crearCombate({ mazos: [deck, deck] }, 42)
const legal = acciones(board)
ejecutar(board, legal[0])
```

- [crearCombate](src/engine/combate.ts) takes an encounter, seed and optional opening settings. The result is a mutable [Mesa](src/engine/mesa.ts). Side indices are 0 and 1.
- Recompute `acciones(board)` after each move. `ejecutar` checks legality before mutating the board. A legal action may leave the same player active.
- [pasoIA](src/engine/ia.ts) chooses and applies a move for the active side. Stop when `board.ganador !== null`. Use an action budget for unattended simulations.
- [observar](src/engine/eventos.ts) records events during a callback. See [event tests](tests/eventos.test.ts).

## Longer runs

[crearRun](src/engine/run.ts) takes content, archetype and seed. Pass the current revision and an order to `avanzar(run, content, run.revisión, order)` and retain its returned state. A stale revision throws. Use [exportarRun and importarRun](src/engine/guardado.ts) with matching content. Treat replays as trusted local input and bound their size before processing external data. For concrete catalogue and order examples see [run.test.ts](tests/run.test.ts).
