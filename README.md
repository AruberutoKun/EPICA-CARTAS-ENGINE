# ÉPICA Cards Engine

[Español](README.es.md) · [API](API.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

Simulate a turn-based card duel, replay a bug from its seed or run a branching roguelike campaign without a browser. This TypeScript engine powers the rules of ÉPICA-Cartas. It ships with synthetic test data and has no runtime dependencies. Bring your own cards, encounters and interface.

## Run a reproducible duel

Use Node.js 22.12+ and npm.

```sh
git clone https://github.com/AruberutoKun/EPICA-CARTAS-ENGINE.git
cd EPICA-CARTAS-ENGINE
npm ci
npm run check
```

The check runs type checking, tests, an ESM build with TypeScript declarations and [a duel](examples/duel.mjs) between two automated players. It runs the duel twice and compares every action. For seed 42 the expected result in v0.1.0 is side 0 winning on turn 15 after 88 actions.

To experiment, edit the deck in the example and run `npm run demo`. After changing engine code run `npm run build` first.

## Integration

Use the [combat API](API.md) for a single match. For longer sessions, [the run tests](tests/run.test.ts) show how to supply a catalogue, visit nodes, apply rewards and restore a saved run. Identifiers and rule messages are in Spanish. The source and test suite are maintained here by [AruberutoKun](https://github.com/AruberutoKun).

The 0.x API can change. Pin the version and keep the original catalogue with each replay. Distribution is through GitHub. The package is marked private to prevent accidental npm publication. The playable client, campaign catalogue, art and music are separate.

[MIT license](LICENSE). Development tools are installed separately under their own licenses.
