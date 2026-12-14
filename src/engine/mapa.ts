import { Azar } from './azar.js'

export type NodoTipo = 'combate' | 'élite' | 'jefe' | 'hoguera' | 'mercader' | 'evento'
export interface Nodo { id:string, tipo:NodoTipo, capa:number, carril:number, destinos:string[] }

/** Reconvierte los nodos que permitirían un combate normal más que facciones disponibles. */
export function limitarCombatesNormales(mapa:Nodo[],máximo:number) {
  const llegadas=new Map<string,number>()
  for (const nodo of mapa) {
    let combates=llegadas.get(nodo.id)??0
    if (nodo.tipo==='combate') {
      if (combates<máximo) combates++
      else nodo.tipo='evento'
    }
    for (const destino of nodo.destinos) {
      llegadas.set(destino,Math.max(combates,llegadas.get(destino)??0))
    }
  }
  return mapa
}

/**
 * Mapa procedural de un acto. Antes era una plantilla fija de nueve casillas.
 * Capa 0: un combate de entrada. Capas 1–5: entre dos y cuatro casillas con tipos sorteados por peso
 * (élite solo desde la capa 2). Capa 6: refugio (hoguera o mercader) antes del jefe. Capa 7: jefe.
 * Cada casilla tiene al menos un camino de entrada y otro de salida, y siempre hay élite, mercader, hoguera y evento.
 */
export function generarActo(acto:number, azar:Azar, primeraVersión=false, másRefugios=false):Nodo[] {
  const CAPAS=8
  const anchos=Array.from({length:CAPAS},(_,c)=>c===0||c===CAPAS-1?1:c===CAPAS-2?2:2+azar.indice(3))
  const pesos:[NodoTipo,number][]=másRefugios ? [['combate',42],['evento',20],['mercader',14],['hoguera',14],['élite',10]] : [['combate',44],['evento',20],['mercader',12],['hoguera',10],['élite',14]]
  function sortearTipo(capa:number):NodoTipo {
    const válidos=pesos.filter(([t])=>t!=='élite'||capa>=2)
    let tiro=azar.indice(válidos.reduce((s,[,p])=>s+p,0))
    for (const [t,p] of válidos) { if (tiro<p) return t; tiro-=p }
    return 'combate'
  }
  const tipos:NodoTipo[][]=anchos.map((w,c)=>Array.from({length:w},(_,i)=>
    c===0?'combate':c===CAPAS-1?'jefe':c===CAPAS-2?(i===0?'hoguera':'mercader'):sortearTipo(c)))
  // Garantiza los seis tipos: si falta alguno, ocupa una casilla de combate de las capas medias.
  for (const falta of ['élite','evento','mercader','hoguera'] as NodoTipo[]) {
    if (tipos.some(t=>t.includes(falta))) continue
    const candidatas=tipos.flatMap((t,c)=>t.map((x,i)=>[c,i,x] as const)).filter(([c])=>c>=(falta==='élite'?2:1)&&c<=CAPAS-3)
    let huecos=candidatas.filter(([,,x])=>x==='combate')
    if(!huecos.length&&!primeraVersión)huecos=candidatas.filter(([,,x])=>tipos.flat().filter(tipo=>tipo===x).length>1)
    if (huecos.length) { const [c,i]=huecos[azar.indice(huecos.length)]; tipos[c][i]=falta }
  }
  const id=(c:number,i:number)=>'a'+acto+'-'+c+'-'+i
  const x=(c:number,i:number)=>(i+.5)/anchos[c]
  const destinos:Set<number>[][]=anchos.map(w=>Array.from({length:w},()=>new Set<number>()))
  for (let c=0;c<CAPAS-1;c++) {
    const sig=anchos[c+1]
    for (let i=0;i<anchos[c];i++) {
      const orden=[...Array(sig).keys()].sort((a,b)=>Math.abs(x(c+1,a)-x(c,i))-Math.abs(x(c+1,b)-x(c,i)))
      destinos[c][i].add(orden[0])
      if (orden.length>1 && Math.abs(x(c+1,orden[1])-x(c,i))<.5 && azar.indice(2)===0) destinos[c][i].add(orden[1])
    }
    // Ninguna casilla queda sin entrada: se enlaza desde la más cercana de la capa anterior.
    for (let j=0;j<sig;j++) {
      if (destinos[c].some(d=>d.has(j))) continue
      const cerca=[...Array(anchos[c]).keys()].sort((a,b)=>Math.abs(x(c,a)-x(c+1,j))-Math.abs(x(c,b)-x(c+1,j)))[0]
      destinos[c][cerca].add(j)
    }
  }
  return tipos.flatMap((fila,capa)=>fila.map((tipo,carril)=>({
    id:id(capa,carril),tipo,capa,carril,destinos:[...destinos[capa][carril]].sort((a,b)=>a-b).map(j=>id(capa+1,j))})))
}
