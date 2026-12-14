export const RANGO_MAX=15
export const umbral=(r:number)=>30*(r-1)*r

export function rangoDe(xp:number) {
  let rango=1
  while (rango<RANGO_MAX && xp>=umbral(rango+1)) rango++
  return rango
}
