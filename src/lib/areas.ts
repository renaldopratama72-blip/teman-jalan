import type { Area, Place, TripData } from '../types'

// Titik tengah perkiraan tiap kecamatan (cukup untuk peta cakupan, bukan batas resmi).
const RAW: [string, [string, number, number][]][] = [
  ['Jakarta Pusat', [
    ['Gambir', -6.1765, 106.8227], ['Sawah Besar', -6.16, 106.8317], ['Kemayoran', -6.1622, 106.8555],
    ['Senen', -6.178, 106.844], ['Cempaka Putih', -6.1797, 106.87], ['Menteng', -6.1964, 106.8337],
    ['Tanah Abang', -6.204, 106.811], ['Johar Baru', -6.185, 106.856],
  ]],
  ['Jakarta Utara', [
    ['Cilincing', -6.118, 106.94], ['Kelapa Gading', -6.16, 106.905], ['Koja', -6.117, 106.907],
    ['Pademangan', -6.13, 106.84], ['Penjaringan', -6.115, 106.77], ['Tanjung Priok', -6.129, 106.88],
  ]],
  ['Jakarta Timur', [
    ['Matraman', -6.203, 106.86], ['Pulo Gadung', -6.19, 106.895], ['Jatinegara', -6.23, 106.875],
    ['Kramat Jati', -6.275, 106.87], ['Pasar Rebo', -6.325, 106.855], ['Cakung', -6.185, 106.94],
    ['Duren Sawit', -6.23, 106.915], ['Makasar', -6.265, 106.885], ['Ciracas', -6.325, 106.88],
    ['Cipayung', -6.32, 106.905],
  ]],
  ['Jakarta Barat', [
    ['Cengkareng', -6.15, 106.735], ['Grogol Petamburan', -6.165, 106.79], ['Taman Sari', -6.145, 106.815],
    ['Tambora', -6.145, 106.8], ['Kebon Jeruk', -6.195, 106.77], ['Kalideres', -6.14, 106.7],
    ['Palmerah', -6.2, 106.795], ['Kembangan', -6.19, 106.74],
  ]],
  ['Jakarta Selatan', [
    ['Cilandak', -6.29, 106.8], ['Jagakarsa', -6.335, 106.82], ['Kebayoran Baru', -6.24, 106.798],
    ['Kebayoran Lama', -6.245, 106.775], ['Mampang Prapatan', -6.25, 106.825], ['Pancoran', -6.25, 106.845],
    ['Pasar Minggu', -6.29, 106.84], ['Pesanggrahan', -6.25, 106.755], ['Setiabudi', -6.215, 106.83],
    ['Tebet', -6.23, 106.85],
  ]],
]
const NEARBY: [string, number, number][] = [
  ['Tangerang', -6.2, 106.64], ['Depok', -6.4025, 106.7942], ['Bogor', -6.595, 106.8166], ['Bekasi', -6.2383, 106.9756],
]

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export const BASE_AREAS: Area[] = [
  ...RAW.flatMap(([city, list]) =>
    list.map(([name, lat, lng]) => ({ id: slug(name), name, city, lat, lng, radius: 1300 })),
  ),
  ...NEARBY.map(([name, lat, lng]) => ({ id: slug(name), name, city: 'Sekitar Jakarta', lat, lng, radius: 4000 })),
]

export const allAreas = (d: TripData) => [...BASE_AREAS, ...d.customAreas]
export const areaById = (d: TripData, id?: string) => (id ? allAreas(d).find((a) => a.id === id) : undefined)

export function citiesOf(areas: Area[]) {
  const m = new Map<string, Area[]>()
  for (const a of areas) m.set(a.city, [...(m.get(a.city) ?? []), a])
  return [...m.entries()]
}

export type AreaStatus = { visited: boolean; date?: string; manual: boolean; places: Place[]; visitedPlaces: Place[] }

/** Daerah dianggap sudah dikunjungi jika ditandai manual atau ada tempat di dalamnya yang sudah dikunjungi. */
export function areaStatus(d: TripData): Map<string, AreaStatus> {
  const m = new Map<string, AreaStatus>()
  for (const a of allAreas(d)) {
    const mark = d.areas[a.id]
    m.set(a.id, { visited: !!mark?.visited, date: mark?.visitedAt, manual: !!mark?.visited, places: [], visitedPlaces: [] })
  }
  for (const p of d.places) {
    const s = p.areaId && m.get(p.areaId)
    if (!s) continue
    s.places.push(p)
    if (p.visited) {
      s.visitedPlaces.push(p)
      s.visited = true
      if (p.visitedAt && (!s.date || p.visitedAt > s.date)) s.date = p.visitedAt
    }
  }
  return m
}

const R = 6371
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLng = ((lng2 - lng1) * Math.PI) / 180
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

/** Kecamatan terdekat dari koordinat (maks. 8 km), untuk check-in GPS. */
export function nearestArea(lat: number, lng: number): Area | undefined {
  let best: Area | undefined
  let bestD = 8
  for (const a of BASE_AREAS) {
    if (a.lat == null || a.lng == null) continue
    const dist = distanceKm(lat, lng, a.lat, a.lng)
    if (dist < bestD) [best, bestD] = [a, dist]
  }
  return best
}
