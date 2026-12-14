import type { Arquetipo, Contenido, Ficha } from './run.js'
import { rangoDe } from './rangos.js'

export const máximoMazos=5
const tamañoMazo=20
const copiasMáximas=3
const tipos: Ficha['type'][]=['creature','spell','reaction','item']

export interface PerfilEditor { id:string, xp:number, obtenidas:readonly string[] }
export type DesbloqueosEditor=Record<string,readonly string[]>|null|undefined
export interface MazoParaEditor { nombre:string, cartas:readonly string[] }
export interface MazoGuardado { id:string, nombre:string, cartas:string[] }

export function cartaDeMazo(f:Ficha) {
  return f.pool!=='rival' && f.type!=='relic'
}

export function cartasDisponibles(contenido:Contenido, desbloqueos:DesbloqueosEditor, perfil:PerfilEditor) {
  const rango=rangoDe(perfil.xp)
  const porRango=Object.entries(desbloqueos??{}).filter(([r])=>Number(r)<=rango).flatMap(([,ids])=>ids)
  const desbloqueadas=new Set([...Object.values(contenido.iniciales).flat(),...perfil.obtenidas,...porRango])
  return contenido.cartas.filter(f=>cartaDeMazo(f)&&desbloqueadas.has(f.id))
    .sort((a,b)=>tipos.indexOf(a.type)-tipos.indexOf(b.type)||(a.cost??0)-(b.cost??0)||a.id.localeCompare(b.id))
    .map(f=>({id:f.id,copiasMax:copiasMáximas}))
}

export function validarCartasMazo(cartas:readonly string[], disponibles:ReadonlySet<string>, paraJugar=false) {
  if (!Array.isArray(cartas)) return {ok:false,errores:['La lista de cartas no es válida.'],total:0}
  const total=cartas.length, errores:string[]=[]
  if (total>tamañoMazo) errores.push(`El mazo admite como máximo ${tamañoMazo} cartas.`)
  if (paraJugar && total<tamañoMazo) errores.push(`Hacen falta ${tamañoMazo} cartas para jugar.`)
  const cantidades=new Map<string,number>()
  for (const id of cartas) cantidades.set(id,(cantidades.get(id)??0)+1)
  for (const [id,cantidad] of cantidades) {
    if (!disponibles.has(id)) errores.push(`Carta no disponible: ${id}.`)
    if (cantidad>copiasMáximas) errores.push(`Máximo ${copiasMáximas} copias de ${id}.`)
  }
  return {ok:!errores.length,errores,total}
}

export function validarMazoEditor(mazo:MazoParaEditor, disponibles:ReadonlySet<string>, paraJugar=false) {
  const {errores,total}=validarCartasMazo(mazo?.cartas,disponibles,paraJugar)
  const nombre=typeof mazo?.nombre==='string'?mazo.nombre.trim():''
  if (!nombre || [...nombre].length>24) errores.unshift('El nombre debe tener entre 1 y 24 caracteres.')
  return {ok:!errores.length,errores,total}
}

export function importarMazoInicial(contenido:Contenido,arquetipo:Arquetipo) {
  if (!Object.hasOwn(contenido.iniciales,arquetipo)) throw Error('Mazo inicial desconocido.')
  return [...contenido.iniciales[arquetipo]]
}

export function firmaDelMazo(cartas:readonly string[]) {
  let hash=0xcbf29ce484222325n
  const lista=JSON.stringify([...cartas].sort())
  for (let i=0;i<lista.length;i++) hash=BigInt.asUintN(64,(hash^BigInt(lista.charCodeAt(i)))*0x100000001b3n)
  return hash.toString(16).padStart(16,'0')
}
