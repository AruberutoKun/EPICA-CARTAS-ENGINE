import type { Lado, Mesa } from './mesa.js'

export type OrigenRobo = 'turno' | 'efecto' | 'reposicion'
export type TipoElección = 'descubrir' | 'ciclar'

/** Hechos públicos en orden de resolución. Las previsualizaciones usan otras instancias de Mesa. */
export type EventoMesa =
  | {type:'attackDeclared',attackerId:number,targetId:number}
  | {type:'provokeApplied',victimId:number,sourceId:number}
  | {type:'cardPlayed',lado:Lado,instanceId:number,cardId:string|null,zona:number}
  | ({type:'cardDrawn',origen:OrigenRobo,fuente?:string} &
      ({lado:0,instanceId:number} | {lado:1,instanceId?:never}))
  | {type:'etherGained',lado:Lado,cantidad:number,límite:number}
  | {type:'cardExhausted',lado:Lado,instanceId:number,cardId:string}
  | {type:'cardReturned',lado:Lado,instanceId:number,cardId:string}
  | {type:'poisoned',targetId:number,valor:number}
  | {type:'replenishmentTriggered',lado:0,turno:number}
  | {type:'choiceOpened'|'choiceResolved',lado:Lado,opciones:number[],tipo:TipoElección}
  | {type:'fatigueTick',lado:Lado,amount:number}
  | {type:'unitSummoned'|'unitDied'|'supportPlaced'|'supportDiscarded',lado:Lado,instanceId:number,slot:number}
  | {type:'reactionRevealed',lado:Lado,instanceId:number,slot:number,cardId:string}
  | {type:'damageApplied',targetId:number,shieldAbsorbed:number,resLost:number,hpLost:number,causa:'intercambio'|'efecto'|'veneno'|'arrollar'}
  | {type:'furyTriggered',instanceId:number,furia:number}
  | {type:'phaseChanged',fase:Mesa['fase'],turno:number,activo:Lado}
  | {type:'discardRequired',lado:Lado,exceso:number}
  | {type:'combatEnded',ganador:Lado}
  | {type:'bossPhaseChanged',fase:number,anuncio:string}

const destinos=new WeakMap<Mesa,EventoMesa[]>()
export function emitir(m:Mesa,e:EventoMesa) { destinos.get(m)?.push(e) }
export function observar(m:Mesa,cola:EventoMesa[],operación:()=>void) {
  destinos.set(m,cola)
  try { operación() } finally { destinos.delete(m) }
}
