import type { Azar } from './azar.js'
import type { Nodo,NodoTipo } from './mapa.js'

/** Una entrada, dos bifurcaciones, un cruce y un jefe. Todos los caminos llegan al final. */
export function generarActoClásico(acto:number, azar:Azar):Nodo[] {
  const capas:NodoTipo[][] = [
    ['combate'],azar.barajar(['evento','combate'] as const),
    azar.barajar(['élite','mercader','hoguera'] as const),
    azar.barajar(['mercader','hoguera'] as const),['jefe'],
  ]
  const id = (c:number,i:number)=>'a'+acto+'-'+c+'-'+i
  return capas.flatMap((tipos,capa)=>tipos.map((tipo,carril)=>{
    const siguiente=capas[capa+1] ?? []
    const destinos=siguiente.flatMap((_,i)=>{
      const conectado = tipos.length===1 || siguiente.length===1 ||
        (tipos.length<siguiente.length ? i===carril || i===carril+1 : carril===i || carril===i+1)
      return conectado ? [id(capa+1,i)] : []
    })
    return {id:id(capa,carril),tipo,capa,carril,destinos}
  }))
}
