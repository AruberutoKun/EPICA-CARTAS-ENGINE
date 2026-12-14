import { crearCombate, ejecutar } from '../src/engine/combate.js'
import { invocada, objetivosAtaque } from '../src/engine/mesa.js'
import type { Carta, Clave, Cuerpo, Lado, Mesa } from '../src/engine/mesa.js'

export const u = (atk=2,res=4,...keywords:Clave[]):Carta => ({id:'unidad',type:'creature',cost:2,atk,res,keywords,effects:[]})
export const E = (value:number):Clave => ({name:'Escudo',value})
export const V = (value:number):Clave => ({name:'Veneno',value})
export function registrar(m:Mesa,c:Carta) {
  m.cartas = [...m.cartas,c]
  return m.cartas.length-1
}
export function poner(m:Mesa,l:Lado,c:Carta):Cuerpo {
  const b = m.bandos[l], zona = b.fila.indexOf(null)
  if (zona < 0) throw Error('Fila llena')
  const unidad = invocada(m,registrar(m,c))
  b.fila[zona] = unidad
  return unidad
}
export function mesa() {
  const mazo = Array.from({length:20},()=>u())
  const m = crearCombate({mazos:[mazo,mazo],pvRival:25},0)
  m.turno=3
  m.fase='batalla'
  return m
}
export function duelo(ata:Carta,def:Carta) {
  const m=mesa(), a=poner(m,0,ata), d=poner(m,1,def)
  return {m,a,d, golpear:()=>ejecutar(m,{tipo:'atacar',id:a.id,objetivo:d.id}),
    legales:()=>objetivosAtaque(m,a)}
}
export function pasar(m:Mesa) { ejecutar(m,{tipo:'pasar'}) }
export function batallaRival(m:Mesa) { pasar(m); pasar(m); pasar(m) }
