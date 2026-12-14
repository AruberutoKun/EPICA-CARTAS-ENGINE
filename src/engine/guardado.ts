import { avanzar, contenidoDeRun, crearRun } from './run.js'
import type { Arquetipo, Contenido, Run } from './run.js'
import type { EventoMesa } from './eventos.js'
import { cartasDisponibles, importarMazoInicial, máximoMazos, validarMazoEditor } from './mazos-personalizados.js'
import type { DesbloqueosEditor, MazoGuardado, MazoParaEditor, PerfilEditor } from './mazos-personalizados.js'

const clásico='EPICA-RUN-1\n'
const prefijo='EPICA-RUN-2\n'
const afinado='EPICA-RUN-3\n'
const recompensas='EPICA-RUN-4\n'
export const claveLocal='epica-cartas.run.v1'
export function exportarRun(run:Run):string {
  return recompensas+JSON.stringify(run)
}
/** El replay reconstruye también una batalla a medio turno o una oferta ya revelada. */
export function importarRun(c:Contenido,código:string,alReproducir?:(run:Run,eventos:EventoMesa[])=>void):Run {
  const actual=código.startsWith(recompensas), conAfinado=código.startsWith(afinado)
  if (!actual && !conAfinado && !código.startsWith(prefijo) && !código.startsWith(clásico)) throw Error('Formato de guardado desconocido')
  const s=JSON.parse(código.slice(prefijo.length))
  if (s?.reglas!=='0.3' || typeof s.catálogo!=='string' || !Array.isArray(s.decisiones) ||
    !['marcial','arcano','tactico'].includes(s.arquetipo) || s.revisión!==s.decisiones.length) throw Error('Guardado incompatible')
  c=contenidoDeRun(c,s.catálogo)
  if (s.versiónMapa!==undefined && ![2,3].includes(s.versiónMapa)) throw Error('Versión de mapa desconocida')
  const calibración=s.calibración??0
  if (!Number.isInteger(calibración) || calibración<0 || calibración>(c.calibración??0) ||
      (!actual && conAfinado!==(calibración>=6))) throw Error('Calibración de guardado desconocida')
  // La primera mesa procedural guardaba ocho capas sin número de versión.
  const proceduralSinVersión=s.versiónMapa===undefined && Array.isArray(s.mapa) && s.mapa.some((n:{capa:number})=>n?.capa===7)
  const versiónMapa=s.versiónMapa??(proceduralSinVersión?2:1)
  if (!actual && s.mazoPersonalizado!==undefined) throw Error('Formato de mazo personalizado desconocido')
  // El guardado es portátil. La colección actual del perfil no condiciona su replay.
  const mazoPersonalizado=s.mazoPersonalizado
  let r=crearRun({...c,calibración,versiónMapa,bloqueadas:s.bloqueadas,cartasEditor:mazoPersonalizado?.cartas},
    s.arquetipo,s.semilla,{mazoPersonalizado})
  r.catálogo=s.catálogo
  const revisiónRecompensas=actual?s.revisiónRecompensas:s.revisión
  if (revisiónRecompensas!==undefined && (!Number.isInteger(revisiónRecompensas) || revisiónRecompensas<0 ||
      revisiónRecompensas>s.revisión)) throw Error('Revisión de recompensas desconocida')
  const históricas=new Set<string>()
  if (revisiónRecompensas!==undefined) delete r.ofrecidas

  function migrarRecompensas() {
    const mazo=new Set(r.mazo.map(p=>p.carta))
    const oferta=r.oferta
    if (r.fase==='recompensa') {
      r.oferta=oferta.filter(id=>!históricas.has(id) && !mazo.has(id))
      for (const id of oferta) históricas.add(id)
    }
    r.ofrecidas=[...históricas]
    r.revisiónRecompensas=r.revisión
  }

  for (const orden of s.decisiones) {
    if (actual && r.revisión===revisiónRecompensas) migrarRecompensas()
    const eventos=alReproducir?[] as EventoMesa[]:undefined
    const siguiente=avanzar(r,c,r.revisión,orden,eventos)
    if (r.ofrecidas===undefined) {
      if (r.fase==='recompensa') for (const id of r.oferta) históricas.add(id)
      // La victoria élite entrega la carta directamente al final del mazo.
      if ((r.fase==='combate' || orden.tipo==='visitar') && siguiente.mesa?.ganador===0 && siguiente.siguiente>r.siguiente) {
        históricas.add(siguiente.mazo.at(-1)!.carta)
      }
    }
    r=siguiente
    if(eventos) alReproducir!(r,eventos)
  }
  if (actual && r.revisión===revisiónRecompensas) migrarRecompensas()
  const comparable={...r}
  if (proceduralSinVersión) delete comparable.versiónMapa
  if (JSON.stringify(comparable)!==JSON.stringify(s)) throw Error('El estado guardado diverge de sus decisiones')
  if (!actual) migrarRecompensas()
  return r
}
interface Almacén { getItem(clave:string):string|null, setItem(clave:string,valor:string):void }
type AlmacénEditable = Almacén & {removeItem(clave:string):void}

export function crearEditorMazos({contenido,desbloqueos,perfilActivo,almacén}:{
  contenido:Contenido, desbloqueos:DesbloqueosEditor, perfilActivo:()=>PerfilEditor, almacén:Almacén,
}) {
  const clave=(perfil:PerfilEditor)=>'epica-cartas.mazos.v1.'+encodeURIComponent(perfil.id)
  function leer(perfil:PerfilEditor):{siguiente:number, mazos:MazoGuardado[]} {
    const datos=almacén.getItem(clave(perfil))
    if (datos===null) return {siguiente:1,mazos:[]}
    const {siguiente,mazos}=JSON.parse(datos)??{}
    if (!Number.isSafeInteger(siguiente) || siguiente<1 || !Array.isArray(mazos) ||
        mazos.length>máximoMazos || !mazos.every(m=>m && typeof m.id==='string' && /^m[1-9]\d*$/.test(m.id) &&
        Number(m.id.slice(1))<siguiente && typeof m.nombre==='string' && Array.isArray(m.cartas) &&
        m.cartas.every((id:unknown)=>typeof id==='string')) || new Set(mazos.map(m=>m.id)).size!==mazos.length) {
      throw Error('Los mazos guardados de este perfil tienen un formato desconocido.')
    }
    return {siguiente,mazos}
  }
  const cartasDisponiblesEditor=(perfil=perfilActivo())=>cartasDisponibles(contenido,desbloqueos,perfil)
  const ids=(perfil:PerfilEditor)=>new Set(cartasDisponiblesEditor(perfil).map(f=>f.id))
  function validarMazo(mazo:MazoParaEditor,perfil=perfilActivo(),{paraJugar=false}={}) {
    return validarMazoEditor(mazo,ids(perfil),paraJugar)
  }
  return {
    cartasDisponiblesEditor,validarMazo,
    listarMazos(perfil=perfilActivo()) {
      const elegibles=ids(perfil)
      return leer(perfil).mazos.map(mazo=>({...mazo,incompleto:!validarMazoEditor(mazo,elegibles,true).ok}))
    },
    guardarMazo(perfil:PerfilEditor,mazo:MazoParaEditor&{id?:string}) {
      const validación=validarMazo(mazo,perfil)
      if (!validación.ok) throw Error(validación.errores.join(' '))
      const datos=leer(perfil), {mazos}=datos
      const posición=mazos.findIndex(m=>m.id===mazo.id)
      if (mazo.id!==undefined && posición<0) throw Error('El mazo guardado ya no existe.')
      if (posición<0 && mazos.length>=máximoMazos) throw Error('El perfil ya tiene cinco mazos.')
      const guardado={id:mazo.id??'m'+datos.siguiente++,nombre:mazo.nombre.trim(),cartas:[...mazo.cartas]}
      mazos[posición<0?mazos.length:posición]=guardado
      almacén.setItem(clave(perfil),JSON.stringify(datos))
      return {...guardado,incompleto:!validarMazo(guardado,perfil,{paraJugar:true}).ok}
    },
    borrarMazo(perfil:PerfilEditor,id:string) {
      const {siguiente,mazos}=leer(perfil), restantes=mazos.filter(m=>m.id!==id)
      if (mazos.length===restantes.length) return false
      almacén.setItem(clave(perfil),JSON.stringify({siguiente,mazos:restantes}))
      return true
    },
    importarInicial(arquetipo:Arquetipo) { return importarMazoInicial(contenido,arquetipo) },
  }
}

/** Reúne las claves de un perfil, incluidas las dos formas históricas que puede cargar la mesa. */
export function almacénDeRun(almacén:AlmacénEditable, config:{
  versión:string, versiónAnterior?:string, versionesAnteriores?:string[], perfil?:string, rango:number,
}) {
  const {versión,versiónAnterior,perfil,rango}=config
  const clave=(base:string,v:string)=>base+'-'+(perfil ? perfil+'-' : '')+v
  function claves(base:string) {
    return [...new Set([versión,...(versiónAnterior ? [versiónAnterior] : []),...config.versionesAnteriores??[]])]
      .flatMap(v=>[clave(base,v),clave(base,v)+'-r'+rango])
  }
  return {
    getItem(base:string) {
      for (const k of claves(base)) {
        const dato=almacén.getItem(k)
        if (dato!==null) return dato
      }
      return null
    },
    setItem:(base:string,valor:string)=>almacén.setItem(clave(base,versión),valor),
    removeItem(base:string) {
      for (const k of claves(base)) almacén.removeItem(k)
    },
  }
}

export function descartarRunGuardada(almacén:Pick<AlmacénEditable,'removeItem'>) {
  almacén.removeItem(claveLocal)
}

export function guardarLocal(almacén:Almacén,run:Run) { almacén.setItem(claveLocal,exportarRun(run)) }
export function cargarLocal(almacén:Almacén,c:Contenido) {
  const código=almacén.getItem(claveLocal)
  return código===null ? null : importarRun(c,código)
}
