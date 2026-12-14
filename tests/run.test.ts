import { describe,expect,it } from 'vitest'
import { Azar } from '../src/engine/azar.js'
import { decidir } from '../src/engine/ia.js'
import { generarActo } from '../src/engine/mapa.js'
import { crearRun,avanzar,cartaEfectiva } from '../src/engine/run.js'
import type { Contenido,Ficha,Orden,Run } from '../src/engine/run.js'
import { órdenesRun,vistaRun } from '../src/engine/vista-run.js'
import { cargarLocal,exportarRun,guardarLocal,importarRun } from '../src/engine/guardado.js'
import type { EventoMesa } from '../src/engine/eventos.js'

const unidad:Ficha={id:'u',type:'creature',cost:1,atk:40,res:8,rarity:'common',keywords:['Arrollar'],effects:[]}
const débil:Ficha={...unidad,id:'r',atk:0,res:1,rarity:'rare',keywords:[]}
const conjuro:Ficha={id:'h',type:'spell',subtype:'inmediato',cost:2,rarity:'common',keywords:[],effects:[{trigger:'alJugar',action:'daño',target:'héroeRival',value:40}]}
const reacción:Ficha={id:'s',type:'reaction',cost:1,rarity:'uncommon',keywords:[],effects:[{trigger:'entradaRival',action:'daño',target:'reciénEntrada',value:1}]}
const objeto:Ficha={...conjuro,id:'o',type:'item',subtype:'consumible'}
const reliquia:Ficha={id:'p',type:'relic',rarity:'mythic',keywords:[],effects:[{trigger:'finPropio',action:'daño',target:'héroeRival',value:1}]}
const lista=(...cantidades:number[])=>cantidades.flatMap((n,i)=>Array(n).fill(['u','h','s','o'][i]))
const c:Contenido={
  versión:'fixture-1',cartas:[unidad,débil,conjuro,reacción,objeto,reliquia],
  iniciales:{marcial:lista(12,3,2,3),arcano:lista(8,8,2,2),tactico:lista(10,3,5,2)},
  encuentros:(['combate','élite','jefe'] as const).map(tipo=>({id:tipo,actos:[1,2,3],tipo,mazo:Array(20).fill('r')})),
  eventos:[{id:'mecánico',actos:[1,2,3],opciones:[
    {id:'seguir',texto:'Seguir',costeOro:0,costePV:0,resultados:[{peso:1,premio:{}}]},
    {id:'curar',texto:'Curar',costeOro:8,costePV:0,resultados:[{peso:1,premio:{pv:5}}]},
    {id:'azar',texto:'Arriesgar',costeOro:0,costePV:3,resultados:[{peso:1,premio:{oro:16}},{peso:1,premio:{}}]}
  ]}]
}
const iniciar=()=>crearRun(c,'marcial',0)

it('conserva los desbloqueos de la partida al cambiar de perfil y reconstruir el guardado',()=>{
  const bloqueadas=['r','p']
  const partida=crearRun({...c,bloqueadas},'marcial',0)
  bloqueadas.length=0
  const oferta=duelo(visitar(partida))
  expect(oferta.bloqueadas).toEqual(['p','r'])
  expect(oferta.oferta).not.toContain('r')
  expect(importarRun({...c,bloqueadas:['o']},exportarRun(oferta))).toEqual(oferta)
  const antigua=iniciar()
  expect(importarRun({...c,bloqueadas:['p']},exportarRun(antigua))).toEqual(antigua)
  expect(()=>crearRun({...c,bloqueadas:['desconocida']},'marcial',0)).toThrow(/fuera del catálogo/)
})

it('respeta las bloqueadas en tienda, élite y eventos sin retirarlas del mazo del rival',()=>{
  const inicial=crearRun({...c,bloqueadas:['p','r','o']},'marcial',0)
  const entrar=(tipo:string)=>{
    const nodo=inicial.mapa.find(n=>n.tipo===tipo)!.id
    return visitar({...inicial,accesibles:[nodo]},nodo)
  }
  const oferta=entrar('mercader').oferta
  expect(oferta).toHaveLength(2)
  expect(oferta.every(id=>['h','s','u'].includes(id))).toBe(true)
  const élite=duelo(entrar('élite'))
  expect(élite.oro).toBe(24)
  expect(élite.reliquias).toEqual([])
  expect(élite.mazo).toHaveLength(20)
  const evento=entrar('evento')
  const opción={id:'premio',texto:'Premio',costeOro:0,costePV:0,resultados:[{peso:1,premio:{oro:4,carta:'o',reliquia:'p'}}]}
  const catálogo={...c,eventos:[{...c.eventos[0],opciones:[c.eventos[0].opciones[0],opción]}]}
  const fin=avanzar(evento,catálogo,evento.revisión,{tipo:'elegir',opción:'premio'})
  expect([fin.oro,fin.mazo.length,fin.reliquias]).toEqual([4,20,[]])
})
const actuar=(r:Run,orden:Orden)=>avanzar(r,c,r.revisión,orden)
function duelo(r:Run) {
  let pasos=0
  while(r.fase==='combate') {
    if (++pasos>2000) throw Error('Bucle en prueba')
    r=actuar(r,r.mesa!.activo===1 ? {tipo:'ia'} : {tipo:'jugada',acción:decidir(r.mesa!).acción})
  }
  return r
}
function visitar(r:Run,id=r.accesibles[0]) {return actuar(r,{tipo:'visitar',nodo:id})}

it('cada acto contiene seis tipos, bifurcaciones y un único jefe alcanzable por todas las rutas',()=>{
  for (let seed=0;seed<15;seed++) for (const acto of [1,2,3]) {
    const mapa=generarActo(acto,new Azar(seed)), vistas=new Set([mapa[0].id])
    for (const n of mapa) {
      expect(vistas.has(n.id)).toBe(true)
      if (!n.destinos.length) expect(n.tipo).toBe('jefe')
      for (const d of n.destinos) {
        expect(mapa.find(x=>x.id===d)?.capa).toBe(n.capa+1)
        vistas.add(d)
      }
    }
    expect(new Set(mapa.map(n=>n.tipo)).size).toBe(6)
    expect(mapa.filter(n=>n.tipo==='jefe')).toHaveLength(1)
  }
})
it('alcanza el tercer jefe desde el mapa inicial con combates reales, guardado y un solo cobro por nodo',()=>{
  let r=iniciar(), jefes=0, oro=0
  while(r.fase!=='victoria') {
    const disponibles=r.mapa.filter(n=>r.accesibles.includes(n.id))
    const n=disponibles.find(n=>n.tipo==='combate') ?? disponibles[0]
    const acto=r.acto
    r=visitar(r,n.id)
    if(r.fase==='combate') {
      expect(r.mesa!.bandos[1].pv).toBe(({combate:18,'élite':25,jefe:35} as Record<string,number>)[n.tipo])
      r=duelo(r); expect(r.fase).not.toBe('derrota')
      if(n.tipo==='jefe') { jefes++; oro+=acto===3 ? 0 : 30 }
      else oro+=n.tipo==='élite' ? 24 : 12
    }
    if(r.fase==='recompensa') r=actuar(r,{tipo:'recompensa',carta:null})
    else if(r.fase==='evento') r=actuar(r,{tipo:'elegir',opción:'seguir'})
    else if(r.fase==='mercader') r=actuar(r,{tipo:'salir'})
    else if(r.fase==='hoguera') r=actuar(r,{tipo:'descansar'})
    expect(r.oro).toBe(oro)
  }
  expect(jefes).toBe(3); expect(r.recorrido).toHaveLength(24) // ocho capas por acto
  expect(importarRun(c,exportarRun(r))).toEqual(r)
  expect(()=>visitar(r)).toThrow()
})
it('una derrota termina la run sin recompensa incluso frente al primer rival',()=>{
  const duro={...c,encuentros:c.encuentros.map(e=>({...e,mazo:Array(20).fill('h')}))}
  let r=crearRun(duro,'marcial',4)
  r=avanzar(r,duro,0,{tipo:'visitar',nodo:r.accesibles[0]})
  while(r.fase==='combate') r=avanzar(r,duro,r.revisión,r.mesa!.activo ? {tipo:'ia'} : {tipo:'jugada',acción:{tipo:'pasar'}})
  expect([r.fase,r.oro,r.pv]).toEqual(['derrota',0,0]); expect(órdenesRun(r,duro)).toEqual([])
})
it('rechaza saltos, dobles clics y elecciones ajenas sin gastar azar',()=>{
  const inicial=iniciar(), código=exportarRun(inicial)
  expect(()=>visitar(inicial,inicial.mapa.at(-1)!.id)).toThrow()
  const batalla=visitar(inicial)
  expect(()=>avanzar(batalla,c,0,{tipo:'visitar',nodo:inicial.accesibles[0]})).toThrow()
  expect(exportarRun(inicial)).toBe(código)
  const r=duelo(batalla); expect(r.oferta).toEqual(['r']); expect(r.ofrecidas).toEqual(['r'])
  expect(()=>actuar(r,{tipo:'recompensa',carta:'fantasma'})).toThrow()
  const siguiente=actuar(r,{tipo:'recompensa',carta:r.oferta[0]})
  expect(siguiente.mazo).toHaveLength(21); expect(()=>actuar(siguiente,{tipo:'recompensa',carta:null})).toThrow()
})
// Posiciones de borde aisladas. Los tests anteriores recorren las transiciones públicas de extremo a extremo.
function antesDe(tipo:string) {
  const r=iniciar(), n=r.mapa.find(x=>x.tipo===tipo)!
  return {...r,accesibles:[n.id],oro:100,pv:15}
}
it('conserva las ofertas descartadas y deja el oro y la reliquia al agotar las raras del élite',()=>{
  const combate=duelo(visitar(iniciar()))
  const omitida=actuar(combate,{tipo:'recompensa',carta:null})
  expect(importarRun(c,exportarRun(omitida)).ofrecidas).toEqual(['r'])
  const otro=duelo(visitar({...antesDe('combate'),ofrecidas:omitida.ofrecidas}))
  expect(otro.oferta).toEqual([])
  expect(órdenesRun(otro,c)).toEqual([{tipo:'recompensa',carta:null}])
  const élite=duelo(visitar({...antesDe('élite'),ofrecidas:omitida.ofrecidas}))
  expect([élite.mazo.length,élite.oro,élite.reliquias,élite.ofrecidas]).toEqual([20,124,['p'],['r']])
})

it('migra una recompensa pendiente del guardado antiguo y reproduce las jugadas posteriores',()=>{
  const vieja=iniciar()
  delete vieja.ofrecidas
  const pendiente=duelo(visitar(vieja))
  expect(pendiente.oferta).toHaveLength(3)
  const migrada=importarRun(c,'EPICA-RUN-2\n'+JSON.stringify(pendiente))
  expect(migrada.ofrecidas).toEqual(pendiente.oferta)
  expect(migrada.oferta).toEqual(pendiente.oferta.filter(id=>!vieja.mazo.some(p=>p.carta===id)))
  const después=actuar(migrada,{tipo:'recompensa',carta:null})
  expect(importarRun(c,exportarRun(después))).toEqual(después)
})
describe('nodos',()=>{
  it('reserva plaza de objeto, respeta precios, compras únicas y purga hasta 15',()=>{
    let r=visitar(antesDe('mercader'))
    expect(r.oferta).toContain('o'); expect(r.oferta).toContain('p')
    r=actuar(r,{tipo:'comprar',carta:'o'}); expect(r.oro).toBe(88)
    expect(()=>actuar(r,{tipo:'comprar',carta:'o'})).toThrow()
    r=actuar(r,{tipo:'comprar',carta:'p'}); expect(r.reliquias).toEqual(['p']); expect(r.oro).toBe(48)
    r={...r,mazo:r.mazo.slice(0,16)}
    r=actuar(r,{tipo:'purgar',instancia:r.mazo[0].instancia}); expect(r.mazo).toHaveLength(15); expect(r.oro).toBe(30)
    expect(()=>actuar({...r,purgado:false},{tipo:'purgar',instancia:r.mazo[0].instancia})).toThrow()
    expect(()=>actuar({...r,mazo:[...iniciar().mazo]},{tipo:'purgar',instancia:1})).toThrow()
  })
  it('la élite concede 24, una rara y una reliquia nueva; agotar reliquias conserva el resto',()=>{
    for(const existentes of [[],['p']]) {
      const r=duelo(visitar({...antesDe('élite'),reliquias:existentes}))
      expect(r.oro).toBe(124); expect(r.reliquias).toEqual(['p']); expect(r.mazo.at(-1)?.carta).toBe('r'); expect(r.fase).toBe('mapa')
    }
  })
  it('mejora solo la copia elegida, descansa hasta 25 y aplica sus cifras en el próximo combate',()=>{
    for (const mejora of ['atk','res','cost'] as const) {
      const r=visitar(antesDe('hoguera'))
      const p=r.mazo.find(p=>p.carta===(mejora==='cost'?'h':'u'))!
      const siguiente=actuar(r,{tipo:'mejorar',instancia:p.instancia,mejora})
      const f=cartaEfectiva(c,siguiente.mazo.find(x=>x.instancia===p.instancia)!)
      expect(f[mejora]).toBe(({atk:41,res:10,cost:1})[mejora]); expect(p.mejora).toBeNull()
      const destino=siguiente.mapa.find(n=>n.tipo==='combate')!
      const batalla=visitar({...siguiente,accesibles:[destino.id]})
      expect(batalla.mesa!.cartas.filter(x=>x.id===p.carta && x[mejora]===f[mejora])).toHaveLength(1)
      expect(()=>actuar({...siguiente,fase:'hoguera'},{tipo:'mejorar',instancia:p.instancia,mejora})).toThrow()
    }
    const r=visitar({...antesDe('hoguera'),pv:22})
    expect(actuar(r,{tipo:'descansar'}).pv).toBe(25)
  })
  it('cobra eventos una vez, impide pagar los últimos PV y consume una sola muestra probabilística',()=>{
    const r=visitar(antesDe('evento'))
    const pagado=actuar(r,{tipo:'elegir',opción:'curar'})
    expect([pagado.oro,pagado.pv,pagado.azar]).toEqual([92,20,r.azar])
    expect(()=>actuar({...r,pv:3},{tipo:'elegir',opción:'azar'})).toThrow()
    expect(()=>actuar({...r,oro:7},{tipo:'elegir',opción:'curar'})).toThrow()
    const flujo=new Azar(r.azar), premio=flujo.indice(2)===0 ? 16 : 0
    const arriesgado=actuar(r,{tipo:'elegir',opción:'azar'})
    expect([arriesgado.oro,arriesgado.pv,arriesgado.azar]).toEqual([100+premio,12,flujo.estado])
  })
})
it('restaura combate y oferta estable, con código manual y almacenamiento local',()=>{
  const memoria=new Map<string,string>()
  const local={getItem:(k:string)=>memoria.get(k)??null,setItem:(k:string,v:string)=>memoria.set(k,v)}
  expect(cargarLocal(local,c)).toBeNull()
  const m=visitar(iniciar())
  for(const r of [m,duelo(m)]) {
    guardarLocal(local,r); expect(cargarLocal(local,c)).toEqual(r)
    const antes=exportarRun(r); const vista=vistaRun(r,c)
    expect(vista.mesa!.bandos[1].mano).toEqual([]); expect(vista).not.toHaveProperty('azar')
    expect(exportarRun(r)).toBe(antes)
    expect(()=>importarRun({...c,versión:'otra'},antes)).toThrow()
    expect(()=>importarRun(c,exportarRun({...r,oro:999}))).toThrow()
  }
})

it('cruzar el umbral de un jefe anuncia una vez su fase real y actualiza el ATQ visible',()=>{
  const ataque:Ficha={...conjuro,id:'pulso',cost:0,effects:[{trigger:'alJugar',action:'daño',target:'héroeRival',value:8}]}
  const catálogo:Contenido={...c,cartas:[...c.cartas,ataque],encuentros:c.encuentros.map(e=>e.tipo==='jefe' ?
    {...e,fasesJefe:[{hastaPV:30,anuncio:'Segunda fase',atqCriaturas:2}]} : e)}
  const base=crearRun(catálogo,'marcial',0)
  const jefe=base.mapa.find(n=>n.tipo==='jefe')!
  const r=avanzar({...base,accesibles:[jefe.id]},catálogo,0,{tipo:'visitar',nodo:jefe.id})
  const m=r.mesa!, id=m.cartas.length
  m.cartas=[...m.cartas,ataque,ataque]; m.bandos[0].mano.push(id,id+1)
  const eventos:EventoMesa[]=[]
  const golpe=(i:number):Orden=>({tipo:'jugada',acción:{tipo:'jugar',id:i,zona:-1,objetivos:[]}})
  const s=avanzar(r,catálogo,r.revisión,golpe(id),eventos)
  expect(eventos.map(x=>x.type)).toEqual(['cardPlayed','damageApplied','bossPhaseChanged'])
  expect(vistaRun(s,catálogo).mesa?.faseJefe).toBe('Segunda fase')
  const segunda:EventoMesa[]=[]
  const t=avanzar(s,catálogo,s.revisión,golpe(id+1),segunda)
  expect(segunda.map(x=>x.type)).toEqual(['cardPlayed','damageApplied'])
  let enemigo=t
  for(let i=0;i<3;i++) enemigo=avanzar(enemigo,catálogo,enemigo.revisión,{tipo:'jugada',acción:{tipo:'pasar'}})
  enemigo=avanzar(enemigo,catálogo,enemigo.revisión,{tipo:'ia'})
  expect(vistaRun(enemigo,catálogo).mesa?.bandos[1].fila.find(x=>x)?.atq).toBe(2)
})

it('los rivales no pueden salir en compras, recompensas ni mazos iniciales',()=>{
  const extra:Ficha={...débil,id:'F-ENEMIGO',pool:'rival'}
  const catálogo={...c,cartas:[...c.cartas,extra]}
  for(let seed=0;seed<25;seed++){
    const r=crearRun(catálogo,'marcial',seed)
    for(const tipo of ['mercader','combate','élite']){
      const id=r.mapa.find(n=>n.tipo===tipo)!.id
      let estado=avanzar({...r,accesibles:[id]},catálogo,0,{tipo:'visitar',nodo:id})
      while(estado.fase==='combate'){
        const orden:Orden=estado.mesa!.activo?{tipo:'ia'}:{tipo:'jugada',acción:decidir(estado.mesa!).acción}
        estado=avanzar(estado,catálogo,estado.revisión,orden)
      }
      expect(estado.oferta).not.toContain(extra.id)
      expect(estado.mazo.some(p=>p.carta===extra.id)).toBe(false)
    }
  }
  expect(()=>crearRun({...catálogo,iniciales:{...c.iniciales,marcial:[extra.id,...c.iniciales.marcial.slice(1)]}},'marcial',0)).toThrow()
})

it('N8-16 · una victoria con herida conserva sus PV y un mazo de 21 cartas en el combate siguiente',()=>{
  const arañazo:Ficha={...débil,effects:[{trigger:'alEntrar',action:'daño',target:'héroeRival',value:1}]}
  const contenido={...c,cartas:c.cartas.map(f=>f.id===débil.id?arañazo:f)}
  // Semilla cuyo mapa ofrece un combate en la segunda capa (el mapa es procedural desde el 4-12).
  const semilla=[...Array(200).keys()].find(s=>generarActo(1,new Azar(s)).some(n=>n.capa===1&&n.tipo==='combate'))!
  let r=crearRun(contenido,'marcial',semilla)
  const paso=(o:Orden)=>{r=avanzar(r,contenido,r.revisión,o)}
  paso({tipo:'visitar',nodo:r.accesibles[0]})
  // Permite la primera entrada rival antes de buscar la victoria.
  while(r.fase==='combate')paso(r.mesa!.activo?{tipo:'ia'}:{tipo:'jugada',acción:r.pv===25?{tipo:'pasar'}:decidir(r.mesa!).acción})
  expect(r.fase).toBe('recompensa')
  const pv=r.pv
  expect(pv).toBeLessThan(25)
  paso({tipo:'recompensa',carta:r.oferta[0]})
  const siguiente=r.mapa.find(n=>n.tipo==='combate'&&r.accesibles.includes(n.id))!
  paso({tipo:'visitar',nodo:siguiente.id})
  expect([r.oro,r.mazo.length,r.pv,r.mesa!.bandos[0].pv,r.mesa!.turno,r.mesa!.bandos[0].fatiga]).toEqual([12,21,pv,pv,1,0])
})
