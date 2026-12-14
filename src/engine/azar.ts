/** El estado tras una tirada también sirve para restaurar el generador. */
export class Azar {
  private actual: number

  constructor(semilla: number) {
    if (!Number.isInteger(semilla) || semilla < 0 || semilla > 0xffffffff) {
      throw new RangeError('Se requiere una semilla uint32')
    }
    this.actual = semilla
  }

  get estado(): number {
    return this.actual
  }

  muestra(): number {
    this.actual = (this.actual + 0x6d2b79f5) >>> 0
    let bits = this.actual
    bits = Math.imul(bits ^ (bits >>> 15), bits | 1)
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61)
    return ((bits ^ (bits >>> 14)) >>> 0) / 0x100000000
  }

  indice(cantidad: number): number {
    if (!Number.isSafeInteger(cantidad) || cantidad < 1 || cantidad > 0x100000000) {
      throw new RangeError('Cantidad de opciones fuera de rango')
    }
    return cantidad === 1 ? 0 : Math.floor(this.muestra() * cantidad)
  }

  barajar<T>(cartas: readonly T[]): T[] {
    const copia = [...cartas]
    for (let i = copia.length - 1; i > 0; i--) {
      const j = this.indice(i + 1)
      ;[copia[i], copia[j]] = [copia[j], copia[i]]
    }
    return copia
  }
}
