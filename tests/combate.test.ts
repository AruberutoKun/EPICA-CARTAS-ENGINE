import { expect, it } from 'vitest'
import { acciones, crearCombate, ejecutar } from '../src/engine/combate.js'
import { ataque, cuerpo } from '../src/engine/mesa.js'
import type { Carta, Efecto, Mesa } from '../src/engine/mesa.js'
import { decidir, perspectiva } from '../src/engine/ia.js'
import { duelo, E, mesa, pasar, poner, registrar, u, V } from './mesa-prueba.js'

const mazo = Array.from({length:20},()=>u())
const magia = (effects:Efecto[]):Carta => ({id:'magia',type:'spell',subtype:'inmediato',cost:1,keywords:[],effects})
function enMano(m:Mesa,c:Carta) {
  const id=registrar(m,c)
  m.bandos[m.activo].mano.push(id)
  return id
}
it('da cuatro cartas de apertura, roba al inicio y bloquea solo la primera batalla',()=>{
  const m=crearCombate({mazos:[mazo,mazo]},42)
  expect(m.bandos.map(b=>b.mano.length)).toEqual([5,4])
  const id=m.bandos[0].mano[0]
  ejecutar(m,{tipo:'jugar',id,zona:4,objetivos:[]})
  expect(m.bandos[0].éter).toBe(0)
  pasar(m); expect(acciones(m)).toEqual([{tipo:'pasar'}])
  pasar(m); pasar(m)
  const otro=m.bandos[1].mano[0]
  ejecutar(m,{tipo:'jugar',id:otro,zona:2,objetivos:[]})
  pasar(m); ejecutar(m,{tipo:'atacar',id:otro,objetivo:id})
  expect(cuerpo(m,id)?.res).toBe(2)
})
it('permite invertir el inicio sin cambiar el orden de cada mazo con flujos separados',()=>{
  const cartas=mazo.map((c,i)=>({...c,id:'c'+i}))
  const config={mazos:[cartas,cartas] as [Carta[],Carta[]],pvRival:25}
  const normal=crearCombate(config,42,{semillasMazo:[10,20]})
  const invertido=crearCombate(config,42,{inicia:1,semillasMazo:[10,20]})
  const reparto=(m:Mesa)=>m.bandos.map(b=>[...b.mano,...[...b.mazo].reverse()])
  expect(reparto(invertido)).toEqual(reparto(normal))
  expect(reparto(invertido)[0]).not.toEqual(reparto(invertido)[1].map(id=>id-20))
  expect(invertido.azar).toBe(42)
  expect(invertido.bandos.map(b=>[b.mano.length,b.éter])).toEqual([[4,0],[5,2]])
  const acción=acciones(invertido).find(a=>a.tipo==='jugar')!
  ejecutar(invertido,acción)
  pasar(invertido)
  expect(acciones(invertido)).toEqual([{tipo:'pasar'}])
  pasar(invertido); pasar(invertido)
  expect(invertido.activo).toBe(0)
  expect(invertido.bandos.map(b=>[b.mano.length,b.éter])).toEqual([[5,2],[4,0]])
})
it('recarga hasta seis, conserva mano y aplica fatiga individual creciente',()=>{
  const m=mesa(); m.fase='principal2'
  m.bandos[1].mazo=[]; m.bandos[1].límite=6
  pasar(m); expect([m.bandos[1].pv,m.bandos[1].éter]).toEqual([24,6])
  for(let i=0;i<6;i++) pasar(m)
  expect([m.bandos[1].pv,m.bandos[1].fatiga,m.bandos[0].fatiga]).toEqual([22,2,0])
})
it('descarta hasta siete después del efecto de fin y admite elegir la copia',()=>{
  const m=mesa(); m.fase='principal2'
  while(m.bandos[0].mano.length<8) m.bandos[0].mano.push(m.bandos[0].mazo.pop()!)
  const c=u(); c.effects=[{trigger:'finPropio',action:'robar',target:'héroePropio',value:1}]
  poner(m,0,c); pasar(m)
  expect(m.fase).toBe('descarte'); expect(acciones(m)).toHaveLength(9)
  const id=m.bandos[0].mano[4]; ejecutar(m,{tipo:'descartar',id}); ejecutar(m,acciones(m)[0])
  expect(m.bandos[0].descarte).toContain(id); expect(m.bandos[0].mano).toHaveLength(7); expect(m.activo).toBe(1)
})
it('cobra una reacción al colocarla y la consume al entrar la criatura contraria',()=>{
  const m=mesa(); m.fase='principal2'
  const id=enMano(m,{id:'trampa',type:'reaction',cost:1,keywords:[],effects:[{trigger:'entradaRival',action:'daño',target:'reciénEntrada',value:3}]})
  const antes=m.bandos[0].éter
  ejecutar(m,{tipo:'jugar',id,zona:1,objetivos:[]}); expect(m.bandos[0].éter).toBe(antes-1)
  pasar(m); const unidad=m.bandos[1].mano[0]
  ejecutar(m,{tipo:'jugar',id:unidad,zona:0,objetivos:[]})
  expect(cuerpo(m,unidad)?.res).toBe(1); expect(m.bandos[0].soporte[1]).toBeNull()
  expect(m.bandos[0].descarte).toContain(id); expect(m.bandos[0].éter).toBe(antes-1)
})
it('interrumpe el golpe si la reacción mata a la atacante, sin Furia ni sobrante',()=>{
  const {m,a,d,golpear}=duelo(u(6,1,'Arrollar','Furia'),u(0,2))
  const id=registrar(m,{id:'reacción',type:'reaction',cost:2,keywords:[],effects:[{trigger:'ataqueRival',action:'daño',target:'atacante',value:1}]})
  m.bandos[1].soporte[0]=id; golpear()
  expect(cuerpo(m,a.id)).toBeNull(); expect([d.res,m.bandos[1].pv,a.furia]).toEqual([2,25,0])
})
it('retira bajas simultáneas y ejecuta Al morir por bando activo antes del rival',()=>{
  const mortal=u(2,2)
  mortal.effects=[{trigger:'alMorir',action:'daño',target:'héroeRival',value:25}]
  const {m,golpear}=duelo(mortal,mortal)
  golpear(); expect(m.bandos.map(b=>b.fila.every(c=>!c))).toEqual([true,true])
  expect([m.ganador,m.bandos[0].pv]).toEqual([0,25])
})
it('la victoria por Arrollar precede a la habilidad de muerte',()=>{
  const última=u(1,2)
  última.effects=[{trigger:'alMorir',action:'daño',target:'héroeRival',value:99}]
  const {m,golpear}=duelo(u(4,1,'Arrollar'),última)
  m.bandos[1].pv=2; golpear(); expect(m.ganador).toBe(0)
})
it('equipo y continuo recalculan ATQ y el descarte de soporte cancela el aura',()=>{
  const m=mesa(); m.fase='principal2'
  const c=poner(m,0,u())
  const equipo=enMano(m,{id:'equipo',type:'item',subtype:'equipo',cost:0,keywords:[],effects:[{trigger:'mientrasActiva',action:'modificarATQ',target:'portadora',value:2}]})
  ejecutar(m,{tipo:'jugar',id:equipo,zona:c.id,objetivos:[]})
  const aura=enMano(m,{id:'aura',type:'spell',subtype:'continuo',cost:0,keywords:[],effects:[{trigger:'mientrasActiva',action:'modificarATQ',target:'todasAliadas',value:1}]})
  ejecutar(m,{tipo:'jugar',id:aura,zona:2,objetivos:[]}); expect(ataque(m,0,c)).toBe(5)
  pasar(m)
  const purga=enMano(m,magia([{trigger:'alJugar',action:'descartarSoporte',target:'soporteRival'}]))
  ejecutar(m,{tipo:'jugar',id:purga,zona:-1,objetivos:[aura]}); expect(ataque(m,0,c)).toBe(4)
  const golpe=enMano(m,magia([{trigger:'alJugar',action:'daño',target:'unaRival',value:4}]))
  ejecutar(m,{tipo:'jugar',id:golpe,zona:-1,objetivos:[c.id]})
  expect(m.bandos[0].descarte).toEqual([aura,c.id,equipo])
})
it('respeta Sigilo en selección dirigida y mantiene objetivos de varios efectos al morir el primero',()=>{
  const m=mesa(); m.fase='principal2'
  const visible=poner(m,1,u(1,2)), oculta=poner(m,1,u(1,2,'Sigilo'))
  const id=enMano(m,magia(Array(2).fill({trigger:'alJugar',action:'daño',target:'unaRival',value:2})))
  expect(()=>ejecutar(m,{tipo:'jugar',id,zona:-1,objetivos:[visible.id,oculta.id]})).toThrow()
  ejecutar(m,{tipo:'jugar',id,zona:-1,objetivos:[visible.id,visible.id]})
  expect(cuerpo(m,visible.id)).toBeNull(); expect(oculta.res).toBe(2)
})
it('una cura elimina el mayor Veneno, mantiene el escudo y respeta el máximo',()=>{
  const {m,d,golpear}=duelo(u(1,4,V(2)),u(0,6)); d.veneno=3
  golpear(); expect(d.veneno).toBe(3); pasar(m); pasar(m); d.escudo=1
  const cura=enMano(m,magia([{trigger:'alJugar',action:'curar',target:'unaAliada',value:4}]))
  ejecutar(m,{tipo:'jugar',id:cura,zona:-1,objetivos:[d.id]})
  expect([d.res,d.veneno,d.escudo]).toEqual([6,0,1])
})
it('roba por reliquia antes del robo ordinario y detiene la partida por fatiga',()=>{
  const r:Carta={id:'reliquia',type:'relic',keywords:[],effects:[{trigger:'inicioPropio',action:'robar',target:'héroePropio',value:1}]}
  const m=crearCombate({mazos:[mazo.slice(0,4),mazo],pvJugador:2,reliquias:[r]},7)
  expect([m.bandos[0].fatiga,m.ganador]).toEqual([2,1])
})
it('la IA desconoce manos, robos y reversos ajenos y consultar la decisión conserva la semilla',()=>{
  const {m,d}=duelo(u(4,4,E(2)),u(1,2)); d.escudo=1
  const id=registrar(m,{id:'oculta',type:'reaction',effects:[{trigger:'ataqueRival',action:'daño',target:'atacante',value:5}],keywords:[],cost:2})
  m.bandos[1].soporte[0]=id
  const otra=structuredClone(m)
  for(const k of [...otra.bandos[1].mano,...otra.bandos[0].mazo,...otra.bandos[1].mazo,id]) {
    const cartas=[...otra.cartas]; cartas[k]={...cartas[k],id:'distinta',effects:[]}; otra.cartas=cartas
  }
  expect(perspectiva(otra,0)).toEqual(perspectiva(m,0))
  const antes=JSON.stringify(m); expect(decidir(otra)).toEqual(decidir(m)); expect(JSON.stringify(m)).toBe(antes)
})

it('Sigilo protege del consumible dirigido y permite la trampa automática de entrada',()=>{
  const m=mesa();m.fase='principal2'
  const oculta=poner(m,1,u(1,2,'Sigilo'))
  const id=enMano(m,{...magia([{trigger:'alJugar',action:'daño',target:'unaRival',value:2}]),type:'item',subtype:'consumible'})
  expect(acciones(m).some(a=>a.tipo==='jugar'&&a.id===id)).toBe(false)
  const antes=JSON.stringify(m)
  expect(()=>ejecutar(m,{tipo:'jugar',id,zona:-1,objetivos:[oculta.id]})).toThrow()
  expect(JSON.stringify(m)).toBe(antes)
  const trampa=registrar(m,{id:'F-REA',type:'reaction',cost:1,keywords:[],effects:[{trigger:'entradaRival',action:'daño',target:'reciénEntrada',value:2}]})
  const robo=registrar(m,{id:'F-ROBO',type:'reaction',cost:1,keywords:[],effects:[{trigger:'entradaRival',action:'robar',target:'héroePropio',value:1}]})
  m.bandos[1].soporte=[trampa,robo,null]
  const nueva=enMano(m,u(1,2,'Sigilo'))
  ejecutar(m,{tipo:'jugar',id:nueva,zona:0,objetivos:[]})
  expect(cuerpo(m,nueva)).toBeNull()
  expect(m.bandos[1].soporte).toEqual([null,robo,null])
  expect(m.bandos[1].descarte).toEqual([trampa])
})
it('un desempate entre entradas equivalentes avanza solo la semilla de IA',async()=>{
  const {pasoIA}=await import('../src/engine/ia')
  const m=mesa();m.fase='principal1'
  const antes=m.azar
  expect(pasoIA(m).tipo).toBe('jugar')
  expect(m.azarIA).not.toBe(antes)
  expect(m.azar).toBe(antes)
})
