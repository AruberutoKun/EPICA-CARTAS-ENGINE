import { Azar } from './azar.js'
import { acciones, ataquesLegales, resolverLegal } from './combate.js'
import { ataque, copiar, presentes, rival, tiene, topeNatural } from './mesa.js'
import type { Acción, Carta, Lado, Mesa, PerfilIA } from './mesa.js'

const desconocida: Carta = { id:'desconocida',type:'reaction',cost:3,keywords:[],effects:[] }

/** Conserva las zonas, los contadores y la identidad pública de cada instancia. */
export function perspectiva(m: Mesa, lado: Lado): Mesa {
  const copia = copiar(m)
  const cartas = [...m.cartas]
  const o = copia.bandos[rival(lado)]
  const visibles=m.elección?.lado===lado ? m.elección.opciones : []
  for (const id of [...o.mano,...o.mazo,...copia.bandos[lado].mazo]) if (!visibles.includes(id)) cartas[id] = desconocida
  for (const id of presentes(o.soporte)) if (cartas[id].type === 'reaction') cartas[id] = desconocida
  copia.cartas = cartas
  return copia
}
type Pesos = {
  pv:number, presencia:number, atq:number, res:number, escudo:number, guardia:number,
  reacción:number, veneno:number, sigilo:number
}
const neutro:Pesos={pv:3,presencia:2,atq:2,res:1,escudo:1,guardia:2,reacción:0,veneno:0,sigilo:0}
const perfiles:Record<PerfilIA,{aliado:Pesos,rival:Pesos}>={
  muro:{aliado:{...neutro,res:2,escudo:2,guardia:5},rival:neutro},
  control:{aliado:neutro,rival:{...neutro,presencia:4,atq:3.4,res:1.35}},
  sombra:{aliado:{...neutro,reacción:8,sigilo:1},rival:{...neutro,veneno:2.5}},
  agresivo:{aliado:neutro,rival:{...neutro,pv:5}},
}
export function puntuar(m: Mesa, lado: Lado): number {
  if (m.ganador !== null) return m.ganador === lado ? 10000 : -10000
  const perfil=lado===1 && m.perfilIA ? perfiles[m.perfilIA] : undefined
  function valor(l: Lado,p:Pesos) {
    const b = m.bandos[l]
    let suma = p.pv*b.pv + 2*b.mano.length
    for (const id of presentes(b.soporte)) {
      suma+=2
      if (p.reacción && m.cartas[id].type==='reaction') suma+=p.reacción
    }
    for (const c of presentes(b.fila)) {
      suma += p.presencia + p.atq*ataque(m,l,c) + p.res*c.res + p.escudo*c.escudo
      if (c.oculta) suma+=p.sigilo
      if (p.veneno && c.veneno) suma-=p.veneno*Math.min(c.res,c.veneno*2)
      if (tiene(m,c,'Guardia')) suma += p.guardia
      if (tiene(m,c,'A distancia')) suma++
    }
    return suma
  }
  return valor(lado,perfil?.aliado??neutro)-valor(rival(lado),perfil?.rival??neutro)
}
function evaluar(m: Mesa, a: Acción) {
  const lado = m.activo
  const p = copiar(m)
  resolverLegal(p,a)
  let valor = puntuar(p,lado)
  if (p.ganador !== null) return valor
  if (p.elección) {
    const b=p.bandos[lado]
    return valor+2.5*(p.elección.tipo==='descubrir' ? 1 : Math.min(b.mazo.length,p.elección.cantidad)-1)
  }
  if (a.tipo==='elegirCarta' && m.elección) {
    const carta=m.cartas[a.id], b=p.bandos[lado], coste=carta.cost??0
    const calidad=(carta.atk??0)+(carta.res??0)+carta.effects.length-Math.max(0,coste-b.éter)*2
    return valor+(m.elección.tipo==='descubrir'?calidad:-calidad)/4
  }
  if ((m.calibración??0)>=6 && a.tipo==='jugar') {
    const carta=m.cartas[a.id], b=p.bandos[lado], adversaria=p.bandos[rival(lado)]
    if (carta.type==='reaction' && adversaria.fila.some(Boolean)) valor+=2.5
    if (carta.subtype==='equipo' || carta.subtype==='continuo') {
      valor+=b.fila.some(Boolean)?2:0
      if (carta.effects.some(e=>e.action==='ganarÉter')) valor+=1.25
    }
    if (carta.effects.some(e=>e.action==='subirLímite') && b.límite>m.bandos[lado].límite) valor+=3
    if (carta.effects.some(e=>e.action==='ganarÉter' && e.trigger==='alJugar') &&
        b.mano.some(id=>p.cartas[id].cost===b.éter)) valor+=3
    if (carta.effects.some(e=>e.action==='buscar') && b.mazo.length && b.mano.length===m.bandos[lado].mano.length-1) valor+=2.25
  }
  if (m.fase === 'principal1') {
    p.fase = 'batalla'
    for (const golpe of ataquesLegales(p)) {
      const futuro = copiar(p)
      resolverLegal(futuro,golpe)
      valor = Math.max(valor,puntuar(futuro,lado))
    }
  }
  if (m.fase === 'principal2' && a.tipo === 'jugar') valor += m.cartas[a.id].cost!
  return valor
}
function comparar(m: Mesa, a: Acción,b: Acción): number {
  const lexical = (x:string,y:string) => x < y ? -1 : x > y ? 1 : 0
  const tipo = lexical(a.tipo,b.tipo)
  if (tipo || !('id' in a) || !('id' in b)) return tipo
  const instancia = lexical(m.cartas[a.id].id,m.cartas[b.id].id) || a.id-b.id
  if (instancia) return instancia
  function posición(id:number) {
    if (id < 0) return id
    for (const lado of [0,1] as const) {
      const bando = m.bandos[lado]
      const zona = bando.fila.findIndex(c=>c?.id === id)
      if (zona >= 0) return lado*8+zona
      const soporte = bando.soporte.indexOf(id)
      if (soporte >= 0) return lado*8+5+soporte
    }
    return id
  }
  if (a.tipo === 'jugar' && b.tipo === 'jugar') {
    if (a.zona !== b.zona) return m.cartas[a.id].subtype === 'equipo' ? posición(a.zona)-posición(b.zona) : a.zona-b.zona
    for (let i=0;i<a.objetivos.length;i++) if (a.objetivos[i] !== b.objetivos[i]) return posición(a.objetivos[i])-posición(b.objetivos[i])
  }
  if (a.tipo === 'atacar' && b.tipo === 'atacar') return posición(a.objetivo)-posición(b.objetivo)
  return 0
}
function prioridadMano(m: Mesa,id:number) {
  const b = m.bandos[m.activo], carta = m.cartas[id], coste = carta.cost!
  return [Number(coste <= Math.min(8,topeNatural(m)+(b.aumentoLímite??0),b.límite+1)),Number(!b.fila.some(Boolean) && carta.type === 'creature'),-coste]
}
export function decidir(m: Mesa): { acción: Acción, azar: number } {
  if (m.ganador !== null) throw Error('Combate terminado')
  const vista = perspectiva(m,m.activo)
  const legales = acciones(vista)
  let candidatas: Acción[]
  if (m.fase === 'descarte') {
    const orden = (a: Acción,b: Acción) => {
      if (a.tipo !== 'descartar' || b.tipo !== 'descartar') throw Error('Descarte inválido')
      const va = prioridadMano(vista,a.id), vb = prioridadMano(vista,b.id)
      return va[0]-vb[0] || va[1]-vb[1] || va[2]-vb[2]
    }
    legales.sort(orden)
    candidatas = legales.filter(a=>orden(a,legales[0]) === 0)
  } else {
    let mejor = evaluar(vista,legales[0]) // Pasar gana cualquier empate con el máximo.
    candidatas = [legales[0]]
    for (const a of legales.slice(1)) {
      const nota = evaluar(vista,a)
      if (nota > mejor) { mejor = nota; candidatas = [a] }
      else if (nota === mejor && candidatas[0].tipo !== 'pasar') candidatas.push(a)
    }
  }
  const flujo = new Azar(m.azar)
  candidatas.sort((a,b)=>comparar(vista,a,b))
  return {acción:candidatas[flujo.indice(candidatas.length)],azar:flujo.estado}
}
export function pasoIA(m: Mesa): Acción {
  const {acción,azar} = decidir({...m,azar:m.azarIA ?? m.azar})
  m.azarIA = azar
  resolverLegal(m,acción)
  return acción
}
