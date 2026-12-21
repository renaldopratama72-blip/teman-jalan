import type { Place, TripData } from '../types'
import { areaById } from './areas'

/** Teks lokasi untuk Google Maps: koordinat jika ada, kalau tidak nama + daerah. */
export function placeQuery(d: TripData, p: Pick<Place, 'name' | 'lat' | 'lng' | 'areaId'>) {
  if (p.lat != null && p.lng != null) return `${p.lat},${p.lng}`
  const a = areaById(d, p.areaId)
  const city = a ? (a.city.startsWith('Jakarta') ? `${a.name}, Jakarta` : a.name) : 'Jakarta'
  return `${p.name}, ${city}`
}

export const searchUrl = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`
export const embedUrl = (q: string) => `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=15&output=embed`

/** Rute Google Maps: titik pertama → titik terakhir, sisanya jadi persinggahan (maks. 9). */
export function routeUrl(points: string[]) {
  const pts = points.filter((p, i) => p && p !== points[i - 1])
  if (pts.length === 0) return null
  if (pts.length === 1) return searchUrl(pts[0])
  const u = new URL('https://www.google.com/maps/dir/')
  u.searchParams.set('api', '1')
  u.searchParams.set('origin', pts[0])
  u.searchParams.set('destination', pts[pts.length - 1])
  const mid = pts.slice(1, -1).slice(0, 9)
  if (mid.length) u.searchParams.set('waypoints', mid.join('|'))
  return u.toString()
}
