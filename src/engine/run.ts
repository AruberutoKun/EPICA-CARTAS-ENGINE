import { Azar } from './azar.js'
import { crearCombate, ejecutar } from './combate.js'
import { pasoIA } from './ia.js'
import { generarActo, limitarCombatesNormales } from './mapa.js'
import { generarActoClásico } from './mapa-clasico.js'
import type { Nodo } from './mapa.js'
import { observar } from './eventos.js'
import type { EventoMesa } from './eventos.js'
import { copiar } from './mesa.js'
import type { Acción, Carta, FaseJefe, Mesa, PerfilIA } from './mesa.js'
import { cartaDeMazo, firmaDelMazo, validarMazoEditor } from './mazos-personalizados.js'
import type { MazoParaEditor } from './mazos-personalizados.js'

export type Arquetipo = 'marcial'|'arcano'|'tactico'
type Rareza = 'common'|'uncommon'|'rare'|'mythic'
export type Ficha = Carta & {rarity:Rareza, pool?:'jugador'|'rival'}
type TipoEncuentro = 'combate'|'élite'|'jefe'
export interface Facción {
  id:string
  nombre:string
  estilo:'muro'|'control'|'sombra'
  emblema:string
}
export interface EncuentroRun {
  id:string
  nombre?:string
  actos:number[]
  tipo:TipoEncuentro
  mazo:string[]
  fasesJefe?:FaseJefe[]
  reliquiasRival?:string[]
  firma?:string
  facción?:Facción
  perfilIA?:PerfilIA
}
type Mejora = 'atk'|'res'|'cost'
export interface Copia { instancia:number, carta:string, mejora:Mejora|null }
export interface Premio { oro?:number, pv?:number, carta?:string, reliquia?:string, mejora?:'aleatoria' }
export interface OpciónEvento {
  id:string, texto:string, costeOro:number, costePV:number,
  resultados:{peso:number,premio:Premio,desenlace?:string}[]
}
export interface Contenido {
  versión:string
  calibración?:number
  topeÉter?:6|7
  umbralReposición?:Mesa['umbralReposición']
  versiónAnterior?:string
  anterior?:Contenido
  versiónMapa?:1|2|3
  bloqueadas?:readonly string[]
  cartasEditor?:readonly string[]
  cartas:Ficha[]
  iniciales:Record<Arquetipo,string[]>
  encuentros:EncuentroRun[]
  eventos:{id:string, titulo?:string, relato?:string, actos:number[], opciones:OpciónEvento[]}[]
}
type Fase = 'mapa'|'combate'|'recompensa'|'mercader'|'hoguera'|'evento'|'victoria'|'derrota'
export type Orden =
  | {tipo:'visitar',nodo:string} | {tipo:'jugada',acción:Acción} | {tipo:'ia'}
  | {tipo:'recompensa',carta:string|null} | {tipo:'comprar',carta:string}
  | {tipo:'purgar',instancia:number} | {tipo:'salir'} | {tipo:'descansar'}
  | {tipo:'mejorar',instancia:number,mejora:Mejora} | {tipo:'elegir',opción:string}
export interface Run {
  versiónMapa?:2|3
  bloqueadas?:readonly string[]
  calibración?:number
  desenlace?:string
  eventosVistos?:string[]
  encuentrosVistos?:string[]
  topeÉter?:6|7
  reglas:'0.3', catálogo:string, semilla:number, azar:number, arquetipo:Arquetipo,
  revisión:number, decisiones:Orden[], acto:number, mapa:Nodo[], accesibles:string[], recorrido:string[],
  nodo:string|null, fase:Fase, pv:number, oro:number, mazo:Copia[], siguiente:number, reliquias:string[],
  mesa:Mesa|null, encuentro:string|null, evento:string|null, oferta:string[], purgado:boolean
  // El replay de guardados anteriores a v4 conserva sus sorteos hasta esta revisión.
  ofrecidas?:string[]
  revisiónRecompensas?:number
  mazoPersonalizado?:{nombre:string, cartas:string[], firma:string}
}
export interface OpcionesInicioRun { mazoPersonalizado?:MazoParaEditor }
const precios:Record<Rareza,number>={common:12,uncommon:20,rare:32,mythic:48}
export const precio = (f:Ficha) => f.type==='relic' ? 40 : precios[f.rarity]
export const pvMáximo=(r:{calibración?:number})=>(r.calibración??0)>=5?30:25
export const curaDescanso=(r:Run)=>(r.calibración??0)>=4?9:7
const pvRival = {combate:18,'élite':25,jefe:35}
export function premiosRun(reglas:Pick<Run,'calibración'>) {
  const oro=(base:number)=>(reglas.calibración??0)>=3?Math.round(base*1.2):base
  return {combate:oro(12),élite:oro(24),jefe:oro(30),jefeFinal:0}
}
const fórmulas:Record<Arquetipo,number[]>={marcial:[12,3,2,3],arcano:[8,8,2,2],tactico:[10,3,5,2]}
function exigir(b:unknown,msg:string):asserts b { if (!b) throw Error(msg) }
export function contenidoDeRun(c:Contenido,catálogo:string):Contenido {
  if (c.versión===catálogo) return c
  if (c.anterior) return contenidoDeRun(c.anterior,catálogo)
  exigir(c.versiónAnterior===catálogo,'Catálogo de la run desconocido')
  return c
}
function ficha(c:Contenido,id:string) {
  const f=c.cartas.find(x=>x.id===id)
  exigir(f,'Id fuera del catálogo de la run: '+id)
  return f
}
function comprobarContenido(c:Contenido) {
  exigir(c.versión && new Set(c.cartas.map(f=>f.id)).size===c.cartas.length,'Catálogo sin versión o con duplicados')
  for (const [arquetipo,roles] of Object.entries(fórmulas)) {
    const mazo=c.iniciales[arquetipo as Arquetipo].map(id=>ficha(c,id))
    exigir(mazo.every(f=>f.pool!=='rival' && f.type!=='relic') && mazo.length===20 &&
      ((c.calibración??0)>=6 || ['creature','spell','reaction','item'].every((t,i)=>mazo.filter(f=>f.type===t).length===roles[i])),
      'Composición inicial incorrecta: '+arquetipo)
    const baratas=mazo.filter(f=>f.cost===1 || f.cost===2)
    exigir(baratas.length>=6 && baratas.filter(f=>f.type==='creature').length>=4,'Curva inicial incorrecta')
  }
  for (const lista of [c.encuentros,c.eventos]) exigir(new Set(lista.map(x=>x.id)).size===lista.length,'Id de nodo de contenido repetido')
  for (const e of c.encuentros) {
    exigir(e.mazo.length>=15 && e.mazo.every(id=>ficha(c,id).type!=='relic'),'Mazo de encuentro inválido')
    exigir(!e.firma || e.mazo.includes(e.firma),'Carta firma fuera del mazo')
    exigir(e.reliquiasRival?.every(id=>ficha(c,id).type==='relic')??true,'Rasgo de encuentro inválido')
  }
  for (const acto of [1,2,3]) {
    for (const tipo of ['combate','élite','jefe']) exigir(c.encuentros.some(e=>e.tipo===tipo && e.actos.includes(acto)),'Falta encuentro en acto '+acto)
    exigir(c.eventos.some(e=>e.actos.includes(acto)),'Falta evento en acto '+acto)
    const normales=encuentrosDe(c,acto,'combate')
    exigir(!normales.some(e=>e.facción) || normales.every(e=>e.facción?.id),'Falta facción en un combate normal del acto '+acto)
  }
  const natural=(n:number)=>Number.isSafeInteger(n) && n>=0
  for (const e of c.eventos) {
    exigir([2,3].includes(e.opciones.length) && new Set(e.opciones.map(o=>o.id)).size===e.opciones.length,'Opciones de evento inválidas')
    exigir(e.opciones.filter(o=>o.costeOro===0 && o.costePV===0 && o.resultados.every(r=>Object.keys(r.premio).length===0)).length===1,'Se requiere una salida gratuita')
    for (const o of e.opciones) {
      exigir(o.texto && natural(o.costeOro) && natural(o.costePV) && o.resultados.length>0,'Coste u opción inválidos')
      let peso=0
      for (const r of o.resultados) {
        exigir(natural(r.peso) && r.peso>0 && natural(r.premio.oro??0) && Number.isSafeInteger(r.premio.pv??0),'Resultado inválido')
        exigir(r.premio.mejora===undefined || r.premio.mejora==='aleatoria','Mejora de evento inválida')
        if (r.premio.carta && r.premio.carta!=='oferta') exigir(ficha(c,r.premio.carta).pool!=='rival' && ficha(c,r.premio.carta).type!=='relic','Carta de premio inválida')
        if (r.premio.reliquia && r.premio.reliquia!=='oferta') exigir(ficha(c,r.premio.reliquia).pool!=='rival' && ficha(c,r.premio.reliquia).type==='relic','Reliquia de premio inválida')
        peso+=r.peso
      }
      exigir(peso<=2**32,'Pesos fuera de rango')
    }
  }
}
function añadir(r:Run,id:string) { r.mazo.push({instancia:r.siguiente++,carta:id,mejora:null}) }
function encuentrosDe(c:Contenido,acto:number,tipo:TipoEncuentro) {
  return c.encuentros.filter(e=>e.tipo===tipo && e.actos.includes(acto))
}
function mapaDelActo(c:Contenido,acto:number,azar:Azar,versión:Contenido['versiónMapa'],calibración:number) {
  const mapa=versión===1 ? generarActoClásico(acto,azar) : generarActo(acto,azar,versión===2,calibración>=2)
  const facciones=new Set(encuentrosDe(c,acto,'combate').flatMap(e=>e.facción ? [e.facción.id] : []))
  return facciones.size ? limitarCombatesNormales(mapa,facciones.size) : mapa
}
export function crearRun(c:Contenido,arquetipo:Arquetipo,semilla:number,{mazoPersonalizado}:OpcionesInicioRun={}):Run {
  comprobarContenido(c)
  exigir(Object.hasOwn(c.iniciales,arquetipo),'Arquetipo de run desconocido')
  const azar=new Azar(semilla)
  const mapa=mapaDelActo(c,1,azar,c.versiónMapa,c.calibración??0)
  const r:Run={reglas:'0.3',catálogo:c.versión,semilla,azar:azar.estado,arquetipo,revisión:0,decisiones:[],
    acto:1,mapa,accesibles:[mapa[0].id],recorrido:[],nodo:null,fase:'mapa',pv:pvMáximo(c),oro:0,mazo:[],siguiente:0,
    reliquias:[],mesa:null,encuentro:null,evento:null,oferta:[],purgado:false,ofrecidas:[]}
  if (c.calibración) r.calibración=c.calibración
  if ((c.calibración??0)>=6) {
    r.eventosVistos=[]
    r.encuentrosVistos=[]
    if (c.topeÉter!==undefined) r.topeÉter=c.topeÉter
  }
  if (c.encuentros.some(e=>e.facción)) r.encuentrosVistos??=[]
  if (c.versiónMapa!==1) r.versiónMapa=c.versiónMapa??3
  if (c.bloqueadas !== undefined) {
    exigir(Array.isArray(c.bloqueadas),'Lista de bloqueadas inválida')
    for (const id of c.bloqueadas) ficha(c,id)
    if (c.bloqueadas.length) r.bloqueadas=[...new Set(c.bloqueadas)].sort()
  }
  if (mazoPersonalizado!==undefined) {
    const desbloqueadas=new Set(c.cartasEditor??Object.values(c.iniciales).flat())
    const elegibles=new Set(c.cartas.filter(f=>cartaDeMazo(f)&&desbloqueadas.has(f.id)).map(f=>f.id))
    const validación=validarMazoEditor(mazoPersonalizado,elegibles,true)
    exigir(validación.ok,validación.errores.join(' '))
    const cartas=[...mazoPersonalizado.cartas]
    r.mazoPersonalizado={nombre:mazoPersonalizado.nombre.trim(),cartas,firma:firmaDelMazo(cartas)}
  }
  for (const id of r.mazoPersonalizado?.cartas??c.iniciales[arquetipo]) añadir(r,id)
  return r
}
export function opcionesMejora(c:Contenido,copia:Copia):Mejora[] {
  if (copia.mejora) return []
  const f=ficha(c,copia.carta)
  if (f.type==='creature') return ['atk','res']
  return (f.cost??0)>=2 ? ['cost'] : []
}
export function cartaEfectiva(c:Contenido,copia:Copia):Ficha {
  const f=ficha(c,copia.carta)
  switch (copia.mejora) {
    case 'atk': return {...f,atk:f.atk!+1}
    case 'res': return {...f,res:f.res!+2}
    case 'cost': return {...f,cost:f.cost!-1}
    default: return f
  }
}
function sortear<T>(r:Run,lista:T[],n:number):T[] {
  const azar=new Azar(r.azar), bolsa=[...lista], resultado:T[]=[]
  while(resultado.length<n && bolsa.length) resultado.push(bolsa.splice(azar.indice(bolsa.length),1)[0])
  r.azar=azar.estado
  return resultado
}
function cierre(r:Run,c:Contenido) {
  const nodo=r.mapa.find(n=>n.id===r.nodo)!
  r.recorrido.push(nodo.id)
  r.oferta=[]; r.evento=null; r.purgado=false; r.nodo=null
  r.fase='mapa'; r.accesibles=[...nodo.destinos]
  if (nodo.tipo==='jefe') {
    if (r.acto===3) { r.fase='victoria'; return }
    r.acto++
    if (r.encuentrosVistos) r.encuentrosVistos=[]
    const azar=new Azar(r.azar)
    r.mapa=mapaDelActo(c,r.acto,azar,r.versiónMapa??1,r.calibración??0)
    r.azar=azar.estado; r.accesibles=[r.mapa[0].id]
  }
}
function disponibles(r:Run,c:Contenido,reliquias=false) {
  return c.cartas.filter(f=>f.pool!=='rival' && !r.bloqueadas?.includes(f.id) &&
    (reliquias ? f.type==='relic' && !r.reliquias.includes(f.id) : f.type!=='relic'))
}
function recompensasDeCombate(r:Run,c:Contenido,élite:boolean) {
  let candidatas=disponibles(r,c).filter(f=>!élite || f.rarity==='rare').map(f=>f.id)
  const ofrecidas=r.ofrecidas
  if (ofrecidas) {
    const excluidas=new Set([...ofrecidas,...r.mazo.map(p=>p.carta)])
    candidatas=candidatas.filter(id=>!excluidas.has(id))
  }
  const oferta=sortear(r,candidatas,élite?1:3)
  if (ofrecidas && oferta.length) r.ofrecidas=[...ofrecidas,...oferta]
  return oferta
}
function bolsaEncuentro(r:Run,c:Contenido,tipo:TipoEncuentro) {
  const bolsa=encuentrosDe(c,r.acto,tipo), vistos=r.encuentrosVistos??[]
  const facciones=tipo==='combate' && bolsa.some(e=>e.facción)
  if (facciones) {
    const usadas=new Set(bolsa.filter(e=>vistos.includes(e.id)).map(e=>e.facción!.id))
    const nuevas=bolsa.filter(e=>!usadas.has(e.facción!.id))
    exigir(nuevas.length,'Se agotaron las facciones normales del acto')
    return {candidatas:nuevas,ciclo: vistos}
  }
  const nuevas=bolsa.filter(e=>!vistos.includes(e.id))
  if (nuevas.length) return {candidatas:nuevas,ciclo:vistos}
  const anterior=[...vistos].reverse().find(id=>bolsa.some(e=>e.id===id))
  const alternativas=bolsa.filter(e=>e.id!==anterior)
  return {candidatas:alternativas.length?alternativas:bolsa,ciclo:vistos.filter(id=>!bolsa.some(e=>e.id===id))}
}
export function facciónDelNodo(r:Run,c:Contenido,nodo:Nodo) {
  if (r.fase!=='mapa' || !r.accesibles.includes(nodo.id)) return null
  const tipo=nodo.tipo
  if (tipo!=='combate' && tipo!=='élite' && tipo!=='jefe') return null
  const {candidatas}=bolsaEncuentro(r,c,tipo)
  return candidatas[new Azar(r.azar).indice(candidatas.length)].facción??null
}
function visitar(r:Run,c:Contenido,id:string) {
  exigir(r.fase==='mapa' && r.accesibles.includes(id),'Nodo inaccesible')
  const nodo=r.mapa.find(n=>n.id===id)!
  r.nodo=id; r.accesibles=[]; r.mesa=null; r.encuentro=null
  const tipo=nodo.tipo
  if (tipo==='combate' || tipo==='élite' || tipo==='jefe') {
    const {candidatas,ciclo}=bolsaEncuentro(r,c,tipo)
    const [e]=sortear(r,candidatas,1)
    if (r.encuentrosVistos) r.encuentrosVistos=[...ciclo,e.id]
    r.encuentro=e.id
    r.mesa=crearCombate({pvJugador:r.pv,máximoJugador:pvMáximo(r),pvRival:(r.calibración??0)>=1 && tipo!=='combate' ? Math.floor(pvRival[tipo]*0.9) : pvRival[tipo],fasesJefe:e.fasesJefe,reliquias:r.reliquias.map(id=>ficha(c,id)),
      calibración:r.calibración,topeÉter:r.topeÉter,umbralReposición:c.umbralReposición,
      perfilIA:e.perfilIA,reliquiasRival:e.reliquiasRival?.map(id=>ficha(c,id)),
      mazos:[r.mazo.map(p=>cartaEfectiva(c,p)),e.mazo.map(id=>ficha(c,id))]},r.azar)
    r.azar=r.mesa.azar; r.fase='combate'
    revisarCombate(r,c)
  } else if (tipo==='mercader') {
    r.fase='mercader'
    const cartas=disponibles(r,c)
    const objetos=sortear(r,cartas.filter(f=>f.type==='item').map(f=>f.id),1)
    const resto=sortear(r,cartas.map(f=>f.id).filter(k=>!objetos.includes(k)),2)
    r.oferta=[...objetos,...resto,...sortear(r,disponibles(r,c,true).map(f=>f.id),1)]
  } else if (tipo==='evento') {
    const bolsa=c.eventos.filter(e=>e.actos.includes(r.acto) && (r.catálogo!==c.versiónAnterior || e.id==='descanso'))
    const vistos=r.eventosVistos
    const [e]=sortear(r,vistos ? bolsa.filter(x=>!vistos.includes(x.id)) : bolsa,1)
    if (e || c.eventos.some(x=>x.id==='descanso')) {
      r.fase='evento'
      r.evento=e?.id??'descanso'
      if (vistos && e) r.eventosVistos=[...vistos,e.id]
    } else r.fase='hoguera'
  } else r.fase='hoguera'
}
function revisarCombate(r:Run,c:Contenido) {
  const m=r.mesa!
  r.azar=m.azar
  r.pv=Math.max(0,m.bandos[0].pv)
  if (m.ganador===null) return
  if (m.ganador===1) { r.fase='derrota'; return }
  const tipo=r.mapa.find(n=>n.id===r.nodo)!.tipo
  const premios=premiosRun(r)
  if (tipo==='jefe') { r.oro+=r.acto<3?premios.jefe:premios.jefeFinal; cierre(r,c); return }
  if (tipo==='élite') {
    r.oro+=premios.élite
    for (const id of recompensasDeCombate(r,c,true)) añadir(r,id)
    r.reliquias.push(...sortear(r,disponibles(r,c,true).map(f=>f.id),1))
    cierre(r,c)
  } else {
    r.oro+=premios.combate; r.fase='recompensa'; r.oferta=recompensasDeCombate(r,c,false)
  }
}
function elegirEvento(r:Run,c:Contenido,id:string) {
  exigir(r.fase==='evento','Se requiere evento')
  const o=c.eventos.find(e=>e.id===r.evento)?.opciones.find(o=>o.id===id)
  exigir(o && r.oro>=o.costeOro && r.pv>o.costePV,'Opción o coste ilegal')
  let índice=0
  if (o.resultados.length>1) {
    const azar=new Azar(r.azar)
    let tiro=azar.indice(o.resultados.reduce((s,x)=>s+x.peso,0))
    while (tiro>=o.resultados[índice].peso) tiro-=o.resultados[índice++].peso
    r.azar=azar.estado
  }
  const premio=o.resultados[índice].premio
  r.oro=r.oro-o.costeOro+(premio.oro??0)
  r.pv=Math.max(1,Math.min(pvMáximo(r),r.pv-o.costePV+(premio.pv??0)))
  const resolverOferta=(id:string|undefined,reliquia:boolean)=>id==='oferta' ? sortear(r,disponibles(r,c,reliquia),1)[0]?.id : id
  const carta=resolverOferta(premio.carta,false), reliquia=resolverOferta(premio.reliquia,true)
  if (carta && !r.bloqueadas?.includes(carta)) añadir(r,carta)
  if (reliquia && !r.bloqueadas?.includes(reliquia) && !r.reliquias.includes(reliquia)) r.reliquias.push(reliquia)
  if (premio.mejora==='aleatoria') {
    const [copia]=sortear(r,r.mazo.filter(p=>opcionesMejora(c,p).length),1)
    if (copia) {
      const [mejora]=sortear(r,opcionesMejora(c,copia),1)
      r.mazo[r.mazo.indexOf(copia)]={...copia,mejora}
    } else r.oro+=12
  }
  if (r.catálogo!==c.versiónAnterior && o.resultados[índice].desenlace) r.desenlace=o.resultados[índice].desenlace
  cierre(r,c)
}
/** Devuelve el nuevo estado. Una orden atrasada o ilegal conserva íntegra la posición recibida. */
export function avanzar(anterior:Run,c:Contenido,revisión:number,orden:Orden,eventos?:EventoMesa[]):Run {
  exigir(anterior.revisión===revisión,'Revisión desfasada')
  c=contenidoDeRun(c,anterior.catálogo)
  exigir(anterior.fase!=='derrota' && anterior.fase!=='victoria','Run terminada')
  const r:Run={...anterior,mazo:[...anterior.mazo],reliquias:[...anterior.reliquias],oferta:[...anterior.oferta],
    recorrido:[...anterior.recorrido],decisiones:[...anterior.decisiones,JSON.parse(JSON.stringify(orden)) as Orden],revisión:revisión+1}
  delete r.desenlace
  switch(orden.tipo) {
    case 'visitar': visitar(r,c,orden.nodo); break
    case 'jugada':
    case 'ia':
      exigir(r.fase==='combate' && r.mesa && r.mesa.activo===(orden.tipo==='ia'?1:0),'Turno de combate incorrecto')
      r.mesa=copiar(r.mesa)
      {
        const mesa=r.mesa
        const resolver=()=>{ if (orden.tipo==='ia') pasoIA(mesa); else ejecutar(mesa,orden.acción) }
        if (eventos) observar(mesa,eventos,resolver)
        else resolver()
      }
      revisarCombate(r,c); break
    case 'recompensa':
      exigir(r.fase==='recompensa' && (orden.carta===null || r.oferta.includes(orden.carta)),'Recompensa ilegal')
      if (orden.carta!==null) añadir(r,orden.carta)
      cierre(r,c); break
    case 'comprar': {
      exigir(r.fase==='mercader' && r.oferta.includes(orden.carta),'Artículo agotado o inexistente')
      const f=ficha(c,orden.carta), coste=precio(f)
      exigir(r.oro>=coste,'Oro insuficiente')
      r.oro-=coste; r.oferta.splice(r.oferta.indexOf(f.id),1)
      if (f.type==='relic') r.reliquias.push(f.id)
      else añadir(r,f.id)
      break
    }
    case 'purgar':
      exigir(r.fase==='mercader' && !r.purgado && r.mazo.length>15 && r.oro>=18 && r.mazo.some(p=>p.instancia===orden.instancia),'Purga ilegal')
      r.oro-=18; r.purgado=true; r.mazo=r.mazo.filter(p=>p.instancia!==orden.instancia); break
    case 'salir': exigir(r.fase==='mercader','Se requiere mercader'); cierre(r,c); break
    case 'descansar': exigir(r.fase==='hoguera','Se requiere hoguera'); r.pv=Math.min(pvMáximo(r),r.pv+curaDescanso(r)); cierre(r,c); break
    case 'mejorar': {
      const i=r.mazo.findIndex(p=>p.instancia===orden.instancia)
      exigir(r.fase==='hoguera' && i>=0 && opcionesMejora(c,r.mazo[i]).includes(orden.mejora),'Mejora ilegal')
      r.mazo[i]={...r.mazo[i],mejora:orden.mejora}; cierre(r,c); break
    }
    case 'elegir': elegirEvento(r,c,orden.opción); break
    default: throw Error('Orden desconocida')
  }
  return r
}
