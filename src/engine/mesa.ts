import type { TipoElección } from './eventos.js'

export type Lado = 0 | 1
export const rival = (lado: Lado): Lado => lado === 0 ? 1 : 0
export const héroe = (lado: Lado) => -1 - lado
export type Palabra = 'Guardia' | 'A distancia' | 'Arrollar' | 'Furia' | 'Sigilo' | 'Volador' | 'Provocar' | 'Asalto'
export type Clave = Palabra | { name: 'Veneno' | 'Escudo', value: number }
export type Ventana = 'alJugar' | 'alEntrar' | 'alAtacar' | 'alMorir' | 'inicioPropio' | 'finPropio' | 'ataqueRival' | 'entradaRival' | 'mientrasActiva'
export type Objetivo = 'estaCriatura' | 'portadora' | 'unaAliada' | 'unaRival' | 'rivalAlAzar' | 'todasAliadas' | 'todasRivales' | 'héroePropio' | 'héroeRival' | 'atacante' | 'objetivoAtaque' | 'reciénEntrada' | 'soporteRival'
export type PerfilIA = 'muro' | 'control' | 'sombra' | 'agresivo'
export interface Efecto {
  trigger: Ventana
  action: 'daño' | 'curar' | 'darEscudo' | 'modificarATQ' | 'robar' | 'recuperarÉter' | 'descartarSoporte'
    | 'buscar' | 'descubrir' | 'reciclar' | 'ciclar' | 'ganarÉter' | 'subirLímite'
    | 'devolverAMano' | 'recuperarDescarte' | 'envenenar'
  target: Objetivo
  value?: number
  duration?: 'mientrasActiva' | 'finTurno'
  mismoObjetivo?: true
  filtro?: {tipos: (Exclude<Carta['type'],'relic'>)[], costeMínimo?:number, costeMáximo?:number, barajar?:boolean}
}
export interface Carta {
  id: string
  type: 'creature' | 'item' | 'reaction' | 'spell' | 'relic'
  subtype?: 'consumible' | 'equipo' | 'inmediato' | 'continuo'
  cost?: number
  agotar?: boolean
  atk?: number
  res?: number
  keywords: readonly Clave[]
  effects: readonly Efecto[]
}
export interface Cuerpo {
  id: number
  res: number
  escudo: number
  veneno: number
  furia: number
  temporal: number
  oculta: boolean
  usada: boolean
  marca: number | null
  equipos: number[]
}
export interface Bando {
  pv: number
  máximo: number
  éter: number
  límite: number
  aumentoLímite?: number
  fatiga: number
  mano: number[]
  mazo: number[]
  descarte: number[]
  agotadas?: number[]
  fila: (Cuerpo | null)[]
  soporte: (number | null)[]
  reliquias: number[]
}
type FaseMesa = 'principal1' | 'batalla' | 'principal2' | 'descarte'
export interface Elección {
  lado: Lado
  opciones: number[]
  origen: number
  tipo: TipoElección
  faseAnterior: FaseMesa
  cantidad: number
}
export interface Mesa {
  reglas: '0.3'
  semilla: number
  azarIA?: number
  perfilIA?: PerfilIA
  azar: number
  turno: number
  activo: Lado
  fase: FaseMesa | 'eleccion'
  elección?: Elección
  calibración?: number
  topeÉter?: 6|7
  umbralReposición?: 1
  ganador: Lado | null
  fasesJefe?: readonly FaseJefe[]
  faseJefe?: number
  // Índice de instancia. Las definiciones se comparten entre vistas previas sin mutarlas.
  cartas: readonly Carta[]
  bandos: [Bando, Bando]
}
/** Cada fase sustituye el modificador de la anterior al cruzar su umbral. */
export interface FaseJefe { hastaPV:number, anuncio:string, atqCriaturas?:number }
export type Acción =
  | { tipo: 'pasar' }
  | { tipo: 'atacar', id: number, objetivo: number }
  | { tipo: 'jugar', id: number, zona: number, objetivos: number[] }
  | { tipo: 'elegirCarta', id: number }
  | { tipo: 'retirar' | 'descartar', id: number }
export const presentes = <T>(lista: (T | null)[]): T[] => lista.filter((x): x is T => x !== null)
export const tiene = (m: Mesa, c: Cuerpo, p: Palabra) => m.cartas[c.id].keywords.includes(p)
export const topeNatural = (m:Mesa) => m.topeÉter ?? ((m.calibración??0)>=6 ? 7 : 6)
export const ETER_MAXIMO = 8

export function puntos(c: Carta, nombre: 'Escudo' | 'Veneno') {
  for (const k of c.keywords) if (typeof k !== 'string' && k.name === nombre) return k.value
  return 0
}
export function invocada(m: Mesa, id: number): Cuerpo {
  const carta = m.cartas[id]
  return { id, res: carta.res!, escudo: puntos(carta,'Escudo'), veneno: 0, furia: 0, temporal: 0,
    oculta: carta.keywords.includes('Sigilo'), usada: false, marca: null, equipos: [] }
}
export function cuerpo(m: Mesa, id: number) {
  for (const b of m.bandos) for (const c of b.fila) if (c?.id === id) return c
  return null
}
export function fuentes(b: Bando) {
  return [...presentes(b.fila).flatMap(c => [c.id, ...c.equipos]), ...presentes(b.soporte), ...b.reliquias]
}
export function ataque(m: Mesa, lado: Lado, c: Cuerpo) {
  let total = m.cartas[c.id].atk! + c.temporal + c.furia
  if (lado===1 && m.faseJefe!==undefined) total+=m.fasesJefe?.[m.faseJefe]?.atqCriaturas??0
  for (const dueño of [lado, rival(lado)]) {
    const b = m.bandos[dueño]
    for (const id of [...presentes(b.fila).flatMap(u => u.equipos), ...presentes(b.soporte), ...b.reliquias]) {
      for (const e of m.cartas[id].effects) {
        if (e.trigger !== 'mientrasActiva') continue
        if ((e.target === 'portadora' && c.equipos.includes(id)) ||
          (e.target === 'todasAliadas' && dueño === lado) || (e.target === 'todasRivales' && dueño !== lado)) total += e.value!
      }
    }
  }
  return Math.max(0,total)
}
export function objetivosAtaque(m: Mesa, c: Cuerpo): number[] {
  if (m.ganador !== null || m.fase !== 'batalla' || m.turno === 1 || c.usada || !m.bandos[m.activo].fila.includes(c)) return []
  const otro = rival(m.activo)
  const fila = presentes(m.bandos[otro].fila)
  if (!fila.length) return [héroe(otro)]
  const visibles = fila.filter(d => !d.oculta && (!tiene(m,d,'Volador') || tiene(m,c,'A distancia')))
  if (c.marca !== null && fila.some(d=>d.id === c.marca)) return visibles.filter(d=>d.id === c.marca).map(d=>d.id)
  const guardias = visibles.filter(d=>tiene(m,d,'Guardia'))
  const objetivos=(!c.oculta && guardias.length ? guardias : visibles).map(d=>d.id)
  if ((m.calibración??0)>=6 && tiene(m,c,'Asalto')) objetivos.push(héroe(otro))
  return objetivos
}
function copiarBando(b: Bando): Bando {
  return { ...b, mano:[...b.mano], mazo:[...b.mazo], descarte:[...b.descarte], soporte:[...b.soporte],
    ...(b.agotadas ? {agotadas:[...b.agotadas]} : {}),
    reliquias:[...b.reliquias], fila:b.fila.map(c=>c && ({...c,equipos:[...c.equipos]})) }
}
export function copiar(m: Mesa): Mesa {
  const copia={...m, bandos:[copiarBando(m.bandos[0]),copiarBando(m.bandos[1])] as Mesa['bandos']}
  if (m.elección) copia.elección={...m.elección,opciones:[...m.elección.opciones]}
  return copia
}
