# Motor de ÉPICA-Cartas

[English](README.md) · [API](API.md) · [Contribuir](CONTRIBUTING.md) · [Seguridad](SECURITY.md)

Simula combates por turnos y reproduce una partida a partir de su semilla y sus decisiones. El motor incluye IA, mapas ramificados, eventos, construcción de mazos y guardado. Funciona sin navegador ni dependencias de ejecución.

## Primera partida

Con Node.js 22.12 o posterior y npm ejecuta

```sh
git clone https://github.com/AruberutoKun/EPICA-CARTAS-ENGINE.git
cd EPICA-CARTAS-ENGINE
npm ci
npm run check
```

El comando comprueba tipos, ejecuta las pruebas, compila el motor y compara dos duelos acción por acción. Con la semilla 42 en la versión 0.1.0 gana el bando 0 en el turno 15 tras 88 acciones.

Cambia las estadísticas de las cartas en [el ejemplo](examples/duel.mjs) y ejecuta `npm run demo`. Si cambias el motor, recompila con `npm run build`. Las [pruebas de partida](tests/run.test.ts) muestran cómo crear un catálogo y recuperar una partida guardada.

La API 0.x puede cambiar. Conserva la versión y el catálogo de cada partida. El código se distribuye por GitHub bajo [licencia MIT](LICENSE). La interfaz de la beta, su catálogo, ilustraciones y música quedan fuera de esta distribución.
