import type { Stop } from '../types'

export const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
export const fromMin = (n: number) => {
  const c = Math.max(0, Math.min(n, 23 * 60 + 59))
  return `${String(Math.floor(c / 60)).padStart(2, '0')}:${String(c % 60).padStart(2, '0')}`
}

export const byTime = (a: Stop, b: Stop) => a.date.localeCompare(b.date) || toMin(a.start) - toMin(b.start)

/** Kegiatan lain di tanggal yang sama yang jamnya bertumpuk. Bersambung (10:00–11:00 lalu 11:00–12:00) boleh. */
export function conflicts(s: Pick<Stop, 'id' | 'date' | 'start' | 'end'>, all: Stop[]) {
  const a = toMin(s.start)
  const b = toMin(s.end)
  return all.filter((o) => o.id !== s.id && o.date === s.date && a < toMin(o.end) && toMin(o.start) < b)
}

export function validateStop(s: Pick<Stop, 'id' | 'date' | 'start' | 'end' | 'title'>, all: Stop[]): string | null {
  if (!s.title.trim()) return 'Isi nama tempat atau kegiatan'
  if (!s.date) return 'Pilih tanggal'
  if (!s.start || !s.end) return 'Isi jam mulai dan jam selesai'
  if (toMin(s.end) <= toMin(s.start)) return 'Jam selesai harus setelah jam mulai'
  const c = conflicts(s, all)[0]
  if (c) return `Bentrok dengan "${c.title}" (${c.start}–${c.end}). Jam tidak boleh bersamaan.`
  return null
}

/**
 * Tukar urutan dua kegiatan yang berurutan (a lebih dulu dari b).
 * Rentang total dan jeda di antaranya tetap; durasi masing-masing ikut pindah.
 */
export function swapStops(a: Stop, b: Stop): [Stop, Stop] {
  const durA = toMin(a.end) - toMin(a.start)
  const durB = toMin(b.end) - toMin(b.start)
  const startB = toMin(a.start)
  const endA = toMin(b.end)
  return [
    { ...b, start: fromMin(startB), end: fromMin(startB + durB) },
    { ...a, start: fromMin(endA - durA), end: fromMin(endA) },
  ]
}

export function parseIso(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const fmtDate = (iso: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  parseIso(iso).toLocaleDateString('id-ID', opts)

export function fmtDuration(min: number) {
  const h = Math.floor(min / 60)
  const m = min % 60
  return [h && `${h} jam`, m && `${m} mnt`].filter(Boolean).join(' ')
}
