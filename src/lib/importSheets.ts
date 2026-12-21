import type { Area, Place, Stop, TripData } from '../types'
import { BASE_AREAS, slug } from './areas'
import { nowIso, uid } from './id'
import { matchName, norm, sameName } from './match'
import { fromMin, toMin, validateStop } from './time'

type Cell = string | number | boolean | Date | null | undefined
export type Sheet = { sheet: string; data: Cell[][] }
export type ImportReport = { places: number; stops: number; areas: number; links: number; skipped: string[] }

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, mei: 5, jun: 6, jul: 7, aug: 8, agu: 8, agt: 8,
  sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, des: 12,
}
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`

/** "24 Dec", "Dec 5th, 2026", "5 Desember 2026", atau sel tanggal Excel → "YYYY-MM-DD". */
export function parseDate(v: Cell, year: number): string | undefined {
  if (v instanceof Date) return iso(v.getFullYear(), v.getMonth() + 1, v.getDate())
  if (typeof v !== 'string') return
  const s = v.toLowerCase()
  let m = s.match(/^\s*(\d{1,2})\s+([a-z]{3})[a-z]*\.?,?\s*(\d{4})?\s*$/)
  if (m && MONTHS[m[2]]) return iso(m[3] ? +m[3] : year, MONTHS[m[2]], +m[1])
  m = s.match(/^\s*([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})?\s*$/)
  if (m && MONTHS[m[1]]) return iso(m[3] ? +m[3] : year, MONTHS[m[1]], +m[2])
  m = s.match(/^\s*(\d{4})-(\d{2})-(\d{2})/)
  if (m) return iso(+m[1], +m[2], +m[3])
}

/** "11.30 - 13.00" → {start, end}. "15.00 - selesai" → 1 jam, ditandai open. */
export function parseRange(v: Cell): { start: string; end: string; open: boolean } | undefined {
  if (typeof v !== 'string') return
  const m = v.match(/^\s*(\d{1,2})[.:](\d{2})\s*[-–—]\s*(?:(\d{1,2})[.:](\d{2})|(.*))\s*$/)
  if (!m) return
  const start = +m[1] * 60 + +m[2]
  if (m[3] != null) return { start: fromMin(start), end: fromMin(+m[3] * 60 + +m[4]), open: false }
  return { start: fromMin(start), end: fromMin(start + 60), open: true }
}

const text = (v: Cell) => (v == null || typeof v === 'boolean' ? '' : String(v).trim())

function findHeader(rows: Cell[][], label: string, maxRow = 10) {
  for (let r = 0; r < Math.min(rows.length, maxRow); r++) {
    const c = rows[r].findIndex((v) => typeof v === 'string' && norm(v) === label)
    if (c >= 0) return { row: r, col: c }
  }
}
const colIn = (rows: Cell[][], rowIdx: number[], label: string) => {
  for (const r of rowIdx) {
    const c = rows[r]?.findIndex((v) => typeof v === 'string' && norm(v) === label) ?? -1
    if (c >= 0) return c
  }
  return -1
}

/**
 * Gabungkan isi workbook ke data yang ada. Dikenali dua bentuk sheet:
 *  - daftar daerah: kolom Kota | Kecamatan | Destinasi | Tanggal | Checkbox (+ catatan di kanan)
 *  - itinerary: Tanggal | Tema | Dresscode | Jam | Destinasi | Kegiatan | note, lalu tabel Referensi (Destinasi | Link)
 */
export function mergeSheets(sheets: Sheet[], current: TripData, year: number) {
  const d: TripData = structuredClone(current)
  const rep: ImportReport = { places: 0, stops: 0, areas: 0, links: 0, skipped: [] }
  const areas = () => [...BASE_AREAS, ...d.customAreas]

  const getArea = (name: string, city: string): Area => {
    const found = matchName(name, areas())
    if (found) return found
    const a: Area = { id: `x-${slug(name)}`, name, city: city || 'Lainnya' }
    d.customAreas.push(a)
    return a
  }
  const findPlace = (name: string, areaId?: string) =>
    d.places.find((p) => sameName(p.name, name) && (!areaId || !p.areaId || p.areaId === areaId))
  const addPlace = (p: Partial<Place> & { name: string }) => {
    const place: Place = { id: uid(), links: [], visited: false, createdAt: nowIso(), ...p }
    d.places.push(place)
    rep.places++
    return place
  }

  for (const { data } of sheets) {
    const rows = data.map((r) => r.map((c) => (typeof c === 'string' ? c.trim() : c)))

    const kec = findHeader(rows, 'kecamatan')
    if (kec) {
      const h = kec.row
      const cKota = colIn(rows, [h], 'kota')
      const cDest = colIn(rows, [h], 'destinasi')
      const cTgl = colIn(rows, [h], 'tanggal')
      const cChk = colIn(rows, [h], 'checkbox')
      const lastCol = Math.max(cKota, kec.col, cDest, cTgl, cChk)
      let city = ''
      for (const row of rows.slice(h + 1)) {
        const kota = text(row[cKota])
        if (kota) city = kota
        const areaName = text(row[kec.col]) || kota
        if (!areaName) continue
        const area = getArea(areaName, kec.col >= 0 && text(row[kec.col]) ? city : 'Sekitar Jakarta')
        rep.areas++
        const checked = row[cChk] === true
        const date = parseDate(row[cTgl], year)
        const note = row.slice(lastCol + 1).map(text).filter(Boolean).join(' · ')
        const dest = text(row[cDest])
        if (dest) {
          const existing = findPlace(dest, area.id)
          if (existing) {
            existing.areaId ??= area.id
            if (checked) Object.assign(existing, { visited: true, visitedAt: existing.visitedAt ?? date })
            if (note && !existing.note?.includes(note)) existing.note = [existing.note, note].filter(Boolean).join('\n')
          } else addPlace({ name: dest, areaId: area.id, visited: checked, visitedAt: checked ? date : undefined, note: note || undefined })
        } else if (checked || note) {
          const mark = (d.areas[area.id] ??= {})
          if (checked) Object.assign(mark, { visited: true, visitedAt: date ?? mark.visitedAt })
          if (note && !mark.note?.includes(note)) mark.note = [mark.note, note].filter(Boolean).join('\n')
        }
      }
    }

    const jam = findHeader(rows, 'jam')
    if (jam) {
      const hr = [jam.row - 1, jam.row]
      const cTgl = colIn(rows, hr, 'tanggal')
      const cTema = colIn(rows, hr, 'tema')
      const cDress = colIn(rows, hr, 'dresscode')
      const cDest = colIn(rows, hr, 'destinasi')
      const cKeg = colIn(rows, hr, 'kegiatan')
      const cNote = colIn(rows, hr, 'note')
      let date: string | undefined
      let refMode = false
      let refCols: number[] = []
      for (const row of rows.slice(jam.row + 1)) {
        const first = text(row[0])
        if (refMode) {
          if (!first) continue
          const links = refCols.map((c) => text(row[c])).filter((v) => /^https?:\/\//.test(v))
          const notes = refCols.map((c) => text(row[c])).filter((v) => v && !/^https?:\/\//.test(v))
          const p = findPlace(first) ?? addPlace({ name: first })
          for (const l of links) {
            if (p.links.includes(l)) continue
            p.links.push(l)
            rep.links++
          }
          for (const n of notes) if (!p.note?.includes(n)) p.note = [p.note, n].filter(Boolean).join('\n')
          continue
        }
        if (norm(first) === 'destinasi' && row.some((v) => typeof v === 'string' && /^link/i.test(v))) {
          refMode = true
          refCols = row.map((v, i) => (i > 0 && typeof v === 'string' && v ? i : -1)).filter((i) => i > 0 && i <= 3)
          continue
        }
        const tgl = row[cTgl]
        if (tgl != null && tgl !== '') {
          date = parseDate(tgl, year)
          if (date) {
            const info = (d.days[date] ??= {})
            info.theme ||= text(row[cTema]) || undefined
            info.dresscode ||= text(row[cDress]) || undefined
          }
        }
        if (!date) continue
        const range = parseRange(row[jam.col])
        const dest = text(row[cDest])
        const keg = text(row[cKeg])
        const note = text(row[cNote])
        if (!range) {
          const extra = [text(row[jam.col]), dest, keg, note].filter(Boolean).join(' · ')
          const info = (d.days[date] ??= {})
          if (extra && !info.note?.includes(extra)) info.note = [info.note, extra].filter(Boolean).join('\n')
          continue
        }
        const title = dest || keg || 'Kegiatan'
        const stop: Stop = {
          id: uid(), date, start: range.start, end: range.end, title,
          activity: dest ? keg || undefined : undefined,
          note: [range.open ? 'Sampai selesai (jam selesai perkiraan)' : '', note].filter(Boolean).join(' · ') || undefined,
          inRoute: true,
        }
        if (d.stops.some((s) => s.date === date && s.start === stop.start && norm(s.title) === norm(title))) continue
        const err = validateStop(stop, d.stops)
        if (err) {
          rep.skipped.push(`${date} ${stop.start}–${stop.end} "${title}": ${err}`)
          continue
        }
        if (dest && dest.length <= 40) stop.placeId = (findPlace(dest) ?? addPlace({ name: dest })).id
        d.stops.push(stop)
        rep.stops++
      }
    }
  }
  d.stops.sort((a, b) => a.date.localeCompare(b.date) || toMin(a.start) - toMin(b.start))
  return { data: d, report: rep }
}
