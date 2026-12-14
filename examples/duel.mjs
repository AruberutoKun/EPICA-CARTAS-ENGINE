import assert from 'node:assert/strict'
import { crearCombate } from 'epica-cartas-engine/combate'
import { pasoIA } from 'epica-cartas-engine/ia'

function deck() {
  return Array.from({ length: 20 }, (_, i) => ({
    id: 'unit-' + i, type: 'creature', cost: 2,
    atk: 2 + i % 3, res: 4, keywords: [], effects: []
  }))
}

function duel(seed) {
  const board = crearCombate({ mazos: [deck(), deck()] }, seed)
  const actions = []
  while (board.ganador === null && actions.length < 500) {
    actions.push(pasoIA(board))
  }
  assert.notEqual(board.ganador, null, 'Duel exceeded 500 actions')
  return { winner: board.ganador, turn: board.turno, actions }
}

const result = duel(42)
assert.deepEqual(duel(42), result)
console.log('Seed 42 | winning side', result.winner, '| turn', result.turn,
  '| actions', result.actions.length, '| replay matched')
