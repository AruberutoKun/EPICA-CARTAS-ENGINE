import { describe, expect, it } from 'vitest'
import { Azar } from '../src/engine/azar.js'

describe('flujo único de la run', () => {
  it('reproduce el primer valor de Mulberry32 incluso con semilla cero', () => {
    expect(new Azar(0).muestra() * 2 ** 32).toBe(1144304738)
  })
  it('restaura la secuencia desde el estado y conserva el mazo original', () => {
    const a = new Azar(0xffffffff)
    a.muestra()
    const b = new Azar(a.estado)
    const mazo = [1, 2, 3, 4, 5]
    const resultado = a.barajar(mazo)
    expect(resultado).toEqual(b.barajar(mazo))
    expect([...resultado].sort()).toEqual(mazo)
    expect(a.estado).toBe(b.estado)
  })
  it('no gasta azar para una única elección y rechaza el dominio inválido', () => {
    const a = new Azar(0)
    expect(a.indice(1)).toBe(0)
    expect(a.estado).toBe(0)
    expect(() => a.indice(0)).toThrow()
    expect(() => new Azar(-1)).toThrow()
  })
})
