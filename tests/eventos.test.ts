import { expect,it } from 'vitest'
import { ejecutar } from '../src/engine/combate.js'
import { observar } from '../src/engine/eventos.js'
import type { EventoMesa } from '../src/engine/eventos.js'
import { decidir,pasoIA } from '../src/engine/ia.js'
import { duelo,E,mesa,registrar,u } from './mesa-prueba.js'

it('emite el orden real de daño simultáneo, muerte, sobrante, Furia y Al morir',()=>{
  const defensa=u(1,2,E(1))
  defensa.effects=[{trigger:'alMorir',action:'daño',target:'héroeRival',value:1}]
  const {m,a,d,golpear}=duelo(u(5,3,'Arrollar','Furia'),defensa)
  const eventos:EventoMesa[]=[]
  observar(m,eventos,golpear)
  expect(eventos.map(e=>e.type)).toEqual(['attackDeclared','damageApplied','damageApplied','unitDied','damageApplied','furyTriggered','damageApplied'])
  expect(eventos[1]).toMatchObject({targetId:d.id,shieldAbsorbed:1,resLost:2})
  expect(eventos[2]).toMatchObject({targetId:a.id,resLost:1})
  expect(eventos[4]).toMatchObject({causa:'arrollar',hpLost:2})
  expect(eventos[6]).toMatchObject({causa:'efecto',targetId:-1})
})
it('distingue purgar soporte de revelar y observa invocaciones que mueren en la entrada',()=>{
  const m=mesa(); m.fase='principal2'
  const crearTrampa=()=>registrar(m,{id:'trampa',type:'reaction',cost:0,keywords:[],effects:[{trigger:'entradaRival',action:'daño',target:'reciénEntrada',value:9}]})
  const primera=crearTrampa(), segunda=crearTrampa()
  m.bandos[1].soporte=[primera,segunda,null]
  const purga=registrar(m,{id:'purga',type:'spell',subtype:'inmediato',cost:0,keywords:[],effects:[{trigger:'alJugar',action:'descartarSoporte',target:'soporteRival'}]})
  m.bandos[0].mano.push(purga)
  const eventos:EventoMesa[]=[]
  observar(m,eventos,()=>ejecutar(m,{tipo:'jugar',id:purga,zona:-1,objetivos:[primera]}))
  expect(eventos.map(e=>e.type)).toEqual(['cardPlayed','supportDiscarded'])
  eventos.length=0
  observar(m,eventos,()=>ejecutar(m,{tipo:'jugar',id:m.bandos[0].mano[0],zona:1,objetivos:[]}))
  expect(eventos.map(e=>e.type)).toEqual(['cardPlayed','unitSummoned','reactionRevealed','damageApplied','unitDied'])
})
it('excluye las simulaciones internas de la IA y registra solo el ataque comprometido',()=>{
  const {m}=duelo(u(3,3),u(0,1))
  const eventos:EventoMesa[]=[]
  observar(m,eventos,()=>decidir(m)); expect(eventos).toEqual([])
  observar(m,eventos,()=>pasoIA(m))
  expect(eventos.filter(e=>e.type==='attackDeclared')).toHaveLength(1)
})
