import { acciones } from './combate.js'
import { ataque, ETER_MAXIMO, topeNatural } from './mesa.js'
import type { Lado, Mesa } from './mesa.js'
import { cartaEfectiva, contenidoDeRun, opcionesMejora, precio, premiosRun, pvMáximo, curaDescanso, facciónDelNodo } from './run.js'
import type { Contenido, Orden, Run } from './run.js'

/** Datos que puede pintar el jugador. El controlador conserva Mesa, el RNG y la cola de IA. */
export function vistaMesa(m:Mesa) {
  function bando(lado:Lado) {
    const b=m.bandos[lado]
    return {
      pv:b.pv,máximo:b.máximo,éter:b.éter,límite:b.límite,fatiga:b.fatiga,mazo:b.mazo.length,
      cartasEnMano:b.mano.length,mano:lado===0 ? b.mano.map(id=>({instancia:id,carta:m.cartas[id].id,coste:m.cartas[id].cost,atk:m.cartas[id].atk,res:m.cartas[id].res})) : [],
      descarte:b.descarte.map(id=>({instancia:id,carta:m.cartas[id].id})),
      agotadas:(b.agotadas??[]).map(id=>({instancia:id,carta:m.cartas[id].id})),
      fila:b.fila.map(c=>c && ({...c,carta:m.cartas[c.id].id,resMax:m.cartas[c.id].res,atq:ataque(m,lado,c),equipos:c.equipos.map(id=>({instancia:id,carta:m.cartas[id].id}))})),
      soporte:b.soporte.map(id=>id===null ? null : {instancia:id,carta:lado===1 && m.cartas[id].type==='reaction' ? null : m.cartas[id].id}),
      reliquias:b.reliquias.map(id=>m.cartas[id].id)
    }
  }
  const faseJefe=m.fasesJefe?.[m.faseJefe??-1]?.anuncio??null
  const e=m.elección
  const elección=e?.lado===0 ? {lado:e.lado,origen:e.origen,cartaOrigen:m.cartas[e.origen].id,tipo:e.tipo,
    opciones:e.opciones.map(id=>({instancia:id,carta:m.cartas[id].id,coste:m.cartas[id].cost,atk:m.cartas[id].atk,res:m.cartas[id].res}))} : null
  const topeÉter=(m.calibración??0)>=6?ETER_MAXIMO:topeNatural(m)
  return {turno:m.turno,activo:m.activo,fase:m.fase,ganador:m.ganador,faseJefe,topeÉter,elección,bandos:[bando(0),bando(1)]}
}
export function órdenesRun(r:Run,c:Contenido):Orden[] {
  c=contenidoDeRun(c,r.catálogo)
  switch (r.fase) {
    case 'mapa': return r.accesibles.map(nodo=>({tipo:'visitar',nodo}))
    case 'combate': return r.mesa!.activo===1 ? [{tipo:'ia'}] : acciones(r.mesa!).map(acción=>({tipo:'jugada',acción}))
    case 'recompensa': return [null,...r.oferta].map(carta=>({tipo:'recompensa',carta}))
    case 'hoguera': return [{tipo:'descansar'},...r.mazo.flatMap(p=>opcionesMejora(c,p).map((mejora):Orden=>({tipo:'mejorar',instancia:p.instancia,mejora})))]
    case 'mercader': {
      const o:Orden[]=[{tipo:'salir'}]
      for (const id of r.oferta) if (r.oro>=precio(c.cartas.find(f=>f.id===id)!)) o.push({tipo:'comprar',carta:id})
      if (!r.purgado && r.oro>=18 && r.mazo.length>15) for (const p of r.mazo) o.push({tipo:'purgar',instancia:p.instancia})
      return o
    }
    case 'evento': return c.eventos.find(e=>e.id===r.evento)!.opciones.filter(o=>r.oro>=o.costeOro && r.pv>o.costePV).map(o=>({tipo:'elegir',opción:o.id}))
    default: return []
  }
}
export function vistaRun(r:Run,c:Contenido) {
  c=contenidoDeRun(c,r.catálogo)
  const encuentro=c.encuentros.find(e=>e.id===r.encuentro)
  const vista = {
    máximo:pvMáximo(r),descanso:curaDescanso(r),premios:premiosRun(r),revisión:r.revisión,fase:r.fase,acto:r.acto,arquetipo:r.arquetipo,pv:r.pv,oro:r.oro,nodo:r.nodo,
    mapa:r.mapa.map(n=>({...n,destinos:[...n.destinos],facción:facciónDelNodo(r,c,n)})),recorrido:[...r.recorrido],accesibles:[...r.accesibles],
    mazo:r.mazo.map(p=>({...p,efectiva:cartaEfectiva(c,p)})),reliquias:[...r.reliquias],encuentro:r.encuentro,
    ...(r.mazoPersonalizado ? {tipoMazo:'personalizado',firmaMazo:r.mazoPersonalizado.firma} : {}),
    firma:encuentro?.firma??null,nombreEncuentro:encuentro?.nombre??null,facción:encuentro?.facción??null,
    oferta:r.oferta.map(id=>({carta:id,precio:r.fase==='mercader' ? precio(c.cartas.find(f=>f.id===id)!) : 0})),
    evento:c.eventos.find(e=>e.id===r.evento),desenlace:r.desenlace,
    opcionesEvento:c.eventos.find(e=>e.id===r.evento)?.opciones ?? [],mesa:r.mesa && vistaMesa(r.mesa),
    órdenes:órdenesRun(r,c)
  }
  // La UI también puede ordenar o decorar sus copias de fichas y opciones de evento.
  return JSON.parse(JSON.stringify(vista)) as typeof vista
}
