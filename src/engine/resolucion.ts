import { ataque, cuerpo, ETER_MAXIMO, fuentes, héroe, presentes, puntos, rival, tiene } from './mesa.js'
import type { Cuerpo, Efecto, Lado, Mesa, Ventana } from './mesa.js'
import { emitir } from './eventos.js'
import type { OrigenRobo } from './eventos.js'
import { Azar } from './azar.js'

export function comprobarPV(m: Mesa) {
  if (m.ganador !== null) return
  if (m.bandos[0].pv <= 0) m.ganador = 1
  else if (m.bandos[1].pv <= 0) m.ganador = 0
  if (m.ganador !== null) emitir(m,{type:'combatEnded',ganador:m.ganador})
  else if (m.fasesJefe && m.faseJefe!==undefined) {
    let siguiente=m.fasesJefe[m.faseJefe+1]
    while (siguiente && m.bandos[1].pv<=siguiente.hastaPV) {
      m.faseJefe++
      emitir(m,{type:'bossPhaseChanged',fase:m.faseJefe,anuncio:siguiente.anuncio})
      siguiente=m.fasesJefe[m.faseJefe+1]
    }
  }
}
export function robar(m: Mesa, lado: Lado, cantidad = 1, origen: OrigenRobo = 'efecto', fuente?: string) {
  const b = m.bandos[lado]
  for (let i=0; i<cantidad && m.ganador === null; i++) {
    const id = b.mazo.pop()
    if (id !== undefined) {
      b.mano.push(id)
      emitirRobo(m,lado,id,origen,fuente)
    }
    else { b.pv -= ++b.fatiga; emitir(m,{type:'fatigueTick',lado,amount:b.fatiga}); comprobarPV(m) }
  }
}
function emitirRobo(m:Mesa,lado:Lado,id:number,origen:OrigenRobo,fuente?:string) {
  const datos={type:'cardDrawn',origen,...(fuente === undefined ? {} : {fuente})} as const
  emitir(m,lado===0 ? {...datos,lado,instanceId:id} : {...datos,lado})
}

interface Evento { atacante?: number, objetivo?: number, entrada?: number, elecciones?: ReadonlyArray<number|undefined> }
interface Fuente { id: number, lado: Lado, ventana: Ventana }
function moverCarta(desde:number[],a:number[],id:number) {
  desde.splice(desde.indexOf(id),1)
  a.push(id)
}
function alAzar<T>(m:Mesa,candidatas:T[]):T|undefined {
  if (candidatas.length<2) return candidatas[0]
  const azar=new Azar(m.azar)
  const elegida=candidatas[azar.indice(candidatas.length)]
  m.azar=azar.estado
  return elegida
}
function notificarRegreso(m:Mesa,lado:Lado,id:number) {
  emitir(m,{type:'cardReturned',lado,instanceId:id,cardId:m.cartas[id].id})
}
function recuperarDescarte(m:Mesa,lado:Lado,filtro:Efecto['filtro']) {
  const b=m.bandos[lado]
  const id=alAzar(m,b.descarte.filter(id=>{
    const carta=m.cartas[id]
    return carta.type!=='relic' && (filtro?.tipos??['creature']).includes(carta.type)
  }))
  if (id===undefined) return
  moverCarta(b.descarte,b.mano,id)
  notificarRegreso(m,lado,id)
}
function resolverMazo(m:Mesa,lado:Lado,e:Efecto,f:Fuente) {
  const b=m.bandos[lado], valor=e.value??1, fuente=m.cartas[f.id].id
  switch (e.action) {
    case 'buscar': {
      const filtro=e.filtro
      if (!filtro) return
      const candidatas=b.mazo.filter(id=>{
        const {cost,type}=m.cartas[id]
        return cost!==undefined && type!=='relic' && filtro.tipos.includes(type) &&
          cost>=(filtro.costeMínimo??0) && cost<=(filtro.costeMáximo??Infinity)
      })
      if (!candidatas.length) return
      const azar=new Azar(m.azar)
      moverCarta(b.mazo,b.mano,candidatas.length===1 ? candidatas[0] : candidatas[azar.indice(candidatas.length)])
      if (filtro.barajar) b.mazo=azar.barajar(b.mazo)
      m.azar=azar.estado
      return
    }
    case 'reciclar': {
      if (b.descarte.length) {
        const azar=new Azar(m.azar)
        b.mazo=azar.barajar([...b.mazo,...b.descarte])
        m.azar=azar.estado
        b.descarte=[]
      }
      robar(m,lado,valor,'efecto',fuente)
      return
    }
    case 'descubrir':
    case 'ciclar': {
      const opciones=e.action==='descubrir' ? b.mazo.slice(-valor).reverse() : [...b.mano]
      if (!opciones.length || m.fase==='eleccion') return
      m.elección={lado,opciones,origen:f.id,tipo:e.action,faseAnterior:m.fase,cantidad:valor}
      m.fase='eleccion'
      emitir(m,{type:'choiceOpened',lado,opciones:lado===0 ? [...opciones] : [],tipo:e.action})
      return
    }
    case 'ganarÉter': {
      const cantidad=Math.max(0,Math.min(valor,ETER_MAXIMO-b.éter))
      b.éter+=cantidad
      if (cantidad) emitir(m,{type:'etherGained',lado,cantidad,límite:b.límite})
      return
    }
    case 'subirLímite': {
      const aumento=Math.max(0,Math.min(valor,ETER_MAXIMO-b.límite))
      b.límite+=aumento
      if (aumento) b.aumentoLímite=(b.aumentoLímite??0)+aumento
    }
  }
}

export function resolverElección(m:Mesa,id:number) {
  const {lado,opciones,origen,tipo,faseAnterior,cantidad}=m.elección!
  const b=m.bandos[lado], fuente=m.cartas[origen].id
  delete m.elección
  m.fase=faseAnterior
  emitir(m,{type:'choiceResolved',lado,opciones:lado===0 ? [id] : [],tipo})
  if (tipo==='descubrir') {
    b.mazo.splice(-opciones.length)
    b.mazo.unshift(...opciones.filter(opción=>opción!==id).reverse())
    b.mano.push(id)
    emitirRobo(m,lado,id,'efecto',fuente)
  } else {
    moverCarta(b.mano,b.descarte,id)
    robar(m,lado,cantidad,'efecto',fuente)
  }
}
function objetivos(m: Mesa, f: Fuente, e: Efecto, ev: Evento, elegido?: number): number[] {
  const b = m.bandos[f.lado]
  switch (e.target) {
    case 'estaCriatura': return [f.id]
    case 'portadora': return presentes(b.fila).filter(c=>c.equipos.includes(f.id)).map(c=>c.id)
    case 'todasAliadas': return presentes(b.fila).map(c=>c.id)
    case 'todasRivales': return presentes(m.bandos[rival(f.lado)].fila).map(c=>c.id)
    case 'rivalAlAzar': {
      const elegida=alAzar(m,presentes(m.bandos[rival(f.lado)].fila))
      return elegida ? [elegida.id] : []
    }
    case 'héroePropio': return [héroe(f.lado)]
    case 'héroeRival': return [héroe(rival(f.lado))]
    case 'atacante': return [ev.atacante!]
    case 'objetivoAtaque': return [ev.objetivo!]
    case 'reciénEntrada': return [ev.entrada!]
    default: return elegido === undefined ? [] : [elegido]
  }
}
function herir(m:Mesa,c: Cuerpo, cantidad: number, causa:'efecto'|'intercambio') {
  const absorbido = Math.min(c.escudo,cantidad)
  c.escudo -= absorbido
  const resLost=Math.min(c.res,cantidad-absorbido)
  c.res -= cantidad - absorbido
  if (cantidad) emitir(m,{type:'damageApplied',targetId:c.id,shieldAbsorbed:absorbido,resLost,hpLost:0,causa})
  return cantidad - absorbido
}
function aplicar(m: Mesa, e: Efecto, ids: number[], f: Fuente) {
  const valor = e.value ?? 0
  for (const id of ids) {
    if (id < 0) {
      const dueño = id === -1 ? 0 : 1
      const b = m.bandos[dueño]
      switch (e.action) {
        case 'daño': b.pv -= valor; emitir(m,{type:'damageApplied',targetId:id,shieldAbsorbed:0,resLost:0,hpLost:valor,causa:'efecto'}); break
        case 'curar': b.pv = Math.min(b.máximo,b.pv + valor); break
        case 'recuperarÉter':
          b.éter = Math.max(b.éter,Math.min(b.límite,b.éter+valor))
          break
        case 'robar': robar(m,dueño,valor,'efecto',m.cartas[f.id].id); break
        case 'recuperarDescarte': recuperarDescarte(m,dueño,e.filtro); break
        default:
          if ((m.calibración??0)>=6) resolverMazo(m,dueño,e,f)
      }
    } else if (e.action === 'descartarSoporte') {
      const b = m.bandos[rival(f.lado)]
      const zona = b.soporte.indexOf(id)
      if (zona >= 0) { b.soporte[zona] = null; b.descarte.push(id); emitir(m,{type:'supportDiscarded',lado:rival(f.lado),slot:zona,instanceId:id}) }
    } else {
      const c = cuerpo(m,id)
      if (!c) continue
      switch (e.action) {
        case 'daño': herir(m,c,valor,'efecto'); break
        case 'curar': c.veneno = 0; c.res = Math.min(m.cartas[id].res!,c.res + valor); break
        case 'darEscudo': c.escudo += valor; break
        case 'modificarATQ': c.temporal += valor; break
        case 'envenenar': envenenar(m,c,valor); break
      }
    }
  }
  comprobarPV(m)
  if (m.ganador === null) resolver(m,retirarMuertas(m),{})
}
function envenenar(m:Mesa,c:Cuerpo,valor:number) {
  if (valor<=c.veneno) return
  c.veneno=valor
  emitir(m,{type:'poisoned',targetId:c.id,valor:c.veneno})
}
function retirarMuertas(m: Mesa): Fuente[] {
  const bajas: Fuente[] = []
  for (const lado of [m.activo,rival(m.activo)]) {
    const b = m.bandos[lado]
    b.fila.forEach((c,i)=>{
      if (!c || c.res > 0) return
      b.fila[i] = null
      const regresa=m.cartas[c.id].effects.some(e=>e.trigger==='alMorir' && e.action==='devolverAMano' && e.target==='estaCriatura')
      if (regresa) b.mano.push(c.id)
      else b.descarte.push(c.id)
      b.descarte.push(...c.equipos)
      bajas.push({id:c.id,lado,ventana:'alMorir'})
      emitir(m,{type:'unitDied',lado,instanceId:c.id,slot:i})
      if (regresa) notificarRegreso(m,lado,c.id)
    })
  }
  if (bajas.length) for (const b of m.bandos) for (const c of b.fila) {
    if (c && bajas.some(f=>f.id === c.marca)) c.marca = null
  }
  return bajas
}
export const elige = (e: Efecto) => !e.mismoObjetivo && ['unaAliada','unaRival','soporteRival'].includes(e.target)

function resolver(m: Mesa, lista: Fuente[], ev: Evento) {
  for (const f of lista) {
    if (m.ganador !== null) return
    const carta = m.cartas[f.id]
    const efectos = carta.effects.filter(e=>e.trigger === f.ventana)
    if (!efectos.length) continue
    const b = m.bandos[f.lado]
    const reacción = carta.type === 'reaction'
    if (reacción) {
      const i = b.soporte.indexOf(f.id)
      if (i < 0) continue
      if (ev.entrada !== undefined && !cuerpo(m,ev.entrada)) continue
      if (ev.atacante !== undefined && !cuerpo(m,ev.atacante)) continue
      if (ev.objetivo !== undefined && ev.objetivo >= 0 && !cuerpo(m,ev.objetivo)) continue
      if (efectos.every(e=>e.action === 'darEscudo' && e.target === 'objetivoAtaque') && (ev.objetivo ?? -1)<0) continue
      emitir(m,{type:'reactionRevealed',lado:f.lado,instanceId:f.id,slot:i,cardId:carta.id})
      b.soporte[i] = null
      b.descarte.push(f.id)
    }
    const independiente = reacción || f.ventana === 'alJugar' || f.ventana === 'alMorir'
    let índice = 0
    let elegido: number|undefined
    for (const e of efectos) {
      if (m.ganador !== null || (!independiente && !fuentes(b).includes(f.id))) break
      if (e.action==='devolverAMano') continue // El destino se resuelve al retirar el cuerpo.
      const eligeAhora=elige(e)
      if (eligeAhora) elegido=ev.elecciones?.[índice++]
      aplicar(m,e,objetivos(m,f,e,ev,eligeAhora||e.mismoObjetivo ? elegido : undefined),f)
    }
  }
}
export function jugarInmediato(m: Mesa, id: number, elecciones: number[]) {
  resolver(m,[{id,lado:m.activo,ventana:'alJugar'}],{elecciones})
}
function eventoConReacciones(m: Mesa, id: number, ventana: Ventana, reacción: Ventana, ev: Evento) {
  const otro = rival(m.activo)
  const lista: Fuente[] = [{ id, lado:m.activo, ventana }]
  for (const soporte of presentes(m.bandos[otro].soporte)) {
    if (m.cartas[soporte].type === 'reaction') lista.push({ id:soporte, lado:otro, ventana:reacción })
  }
  resolver(m,lista,ev)
}
export function entrada(m: Mesa, id: number, elecciones: ReadonlyArray<number|undefined>) {
  eventoConReacciones(m,id,'alEntrar','entradaRival',{entrada:id,elecciones})
}
export function efectosTurno(m: Mesa, ventana: 'inicioPropio' | 'finPropio') {
  resolver(m,fuentes(m.bandos[m.activo]).map(id=>({id,lado:m.activo,ventana})),{})
}
export function pulso(m: Mesa) {
  for (const c of presentes(m.bandos[m.activo].fila)) {
    if (c.veneno) emitir(m,{type:'damageApplied',targetId:c.id,shieldAbsorbed:0,resLost:Math.min(c.res,c.veneno),hpLost:0,causa:'veneno'})
    c.res -= c.veneno
  }
  resolver(m,retirarMuertas(m),{})
}
export function intercambio(m: Mesa, a: Cuerpo, objetivo: number) {
  const otro = rival(m.activo)
  const d = cuerpo(m,objetivo)
  a.usada = true
  a.oculta = false
  emitir(m,{type:'attackDeclared',attackerId:a.id,targetId:objetivo})
  if (d && tiene(m,a,'Provocar')) {
    d.marca = a.id
    emitir(m,{type:'provokeApplied',victimId:d.id,sourceId:a.id})
  }
  eventoConReacciones(m,a.id,'alAtacar','ataqueRival',{atacante:a.id,objetivo})
  if (m.ganador !== null || !cuerpo(m,a.id) || (d && !cuerpo(m,d.id))) return
  const fuerza = ataque(m,m.activo,a)
  if (!d) {
    m.bandos[otro].pv -= fuerza
    if (fuerza) emitir(m,{type:'damageApplied',targetId:objetivo,shieldAbsorbed:0,resLost:0,hpLost:fuerza,causa:'intercambio'})
    comprobarPV(m); return
  }
  const vuelta = tiene(m,a,'A distancia') ? 0 : ataque(m,otro,d)
  const previa = d.res
  const daño = herir(m,d,fuerza,'intercambio')
  if (daño > 0) envenenar(m,d,puntos(m.cartas[a.id],'Veneno'))
  if (herir(m,a,vuelta,'intercambio') > 0) envenenar(m,a,puntos(m.cartas[d.id],'Veneno'))
  const bajas = retirarMuertas(m)
  if (daño >= previa) {
    if (tiene(m,a,'Arrollar') && daño>previa) {
      m.bandos[otro].pv -= daño-previa
      emitir(m,{type:'damageApplied',targetId:héroe(otro),shieldAbsorbed:0,resLost:0,hpLost:daño-previa,causa:'arrollar'})
    }
    comprobarPV(m)
    if (m.ganador === null && a.res > 0 && tiene(m,a,'Furia') && a.furia<3) {
      a.furia++
      emitir(m,{type:'furyTriggered',instanceId:a.id,furia:a.furia})
    }
  }
  resolver(m,bajas,{})
}
