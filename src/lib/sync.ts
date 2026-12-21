import type { Impression, PhotoRecord, TripData } from '../types'
import { emptyTrip } from '../types'
import { norm } from './match'
import { supabase } from './supabase'
import { toMin, validateStop } from './time'

export type Kind = 'place' | 'stop' | 'day' | 'area' | 'customArea' | 'impression' | 'photo'
export type Row = { kind: Kind; id: string; data: unknown; deleted: boolean; updated_at: string; updated_by?: string | null }
export type Member = { id: string; username: string; name: string }
export type SyncMeta = { tripId: string; tripName: string; lastPull?: string; outbox: string[] }
export type Membership = { tripId: string; tripName: string; me: Member; partners: Member[] }

export const keyOf = (kind: Kind, id: string) => `${kind}:${id}`
export function splitKey(key: string): [Kind, string] {
  const i = key.indexOf(':')
  return [key.slice(0, i) as Kind, key.slice(i + 1)]
}

/** Semua isi perjalanan sebagai pasangan kunci → nilai (tanpa foto). */
export function entries(d: TripData) {
  const m = new Map<string, unknown>()
  for (const p of d.places) {
    const { kesan: _k, pesan: _p, rating: _r, ...rest } = p
    m.set(keyOf('place', p.id), rest)
  }
  for (const s of d.stops) m.set(keyOf('stop', s.id), s)
  for (const [date, v] of Object.entries(d.days)) m.set(keyOf('day', date), v)
  for (const [id, v] of Object.entries(d.areas)) m.set(keyOf('area', id), v)
  for (const a of d.customAreas) m.set(keyOf('customArea', a.id), a)
  for (const i of d.impressions) m.set(keyOf('impression', i.id), i)
  return m
}

/** Kunci yang berubah, bertambah, atau terhapus antara dua versi data. */
export function diffKeys(prev: TripData, next: TripData) {
  const a = entries(prev)
  const b = entries(next)
  const out: string[] = []
  for (const [k, v] of b) if (!a.has(k) || JSON.stringify(a.get(k)) !== JSON.stringify(v)) out.push(k)
  for (const k of a.keys()) if (!b.has(k)) out.push(k)
  return out
}

/** Terapkan baris dari server ke data lokal; kunci yang masih menunggu dikirim (protect) tidak ditimpa. */
export function applyRows(d: TripData, rows: Row[], protect: Set<string>): TripData {
  const n: TripData = { ...d, places: [...d.places], stops: [...d.stops], days: { ...d.days }, areas: { ...d.areas }, customAreas: [...d.customAreas], impressions: [...d.impressions] }
  const upsert = <T extends { id: string }>(list: T[], v: T) => {
    const i = list.findIndex((x) => x.id === v.id)
    if (i >= 0) list[i] = v
    else list.push(v)
  }
  const drop = <T extends { id: string }>(list: T[], id: string) => list.filter((x) => x.id !== id)
  for (const r of rows) {
    if (r.kind === 'photo' || protect.has(keyOf(r.kind, r.id))) continue
    const v = r.data as never
    switch (r.kind) {
      case 'place': if (r.deleted) n.places = drop(n.places, r.id); else upsert(n.places, v); break
      case 'stop': if (r.deleted) n.stops = drop(n.stops, r.id); else upsert(n.stops, v); break
      case 'customArea': if (r.deleted) n.customAreas = drop(n.customAreas, r.id); else upsert(n.customAreas, v); break
      case 'impression': if (r.deleted) n.impressions = drop(n.impressions, r.id); else upsert(n.impressions, v); break
      case 'day': if (r.deleted) delete n.days[r.id]; else n.days[r.id] = v; break
      case 'area': if (r.deleted) delete n.areas[r.id]; else n.areas[r.id] = v; break
    }
  }
  n.stops.sort((a, b) => a.date.localeCompare(b.date) || toMin(a.start) - toMin(b.start))
  return n
}

/**
 * Sambungan pertama sebuah HP: gabungkan data lokal ke data bersama tanpa dobel.
 * Tempat bernama sama dipakai satu (id lokal dialihkan), jadwal yang sama/bentrok dilewati.
 */
export function mergeFirst(local: TripData, server: TripData) {
  const out: TripData = structuredClone(server)
  const outbox: string[] = []
  const remap = new Map<string, string>()
  const fix = (id?: string) => (id && remap.get(id)) || id

  for (const lp of local.places) {
    if (out.places.some((p) => p.id === lp.id)) continue
    const same = out.places.find((p) => norm(p.name) === norm(lp.name))
    if (same) {
      remap.set(lp.id, same.id)
      const patch = { ...same }
      let changed = false
      for (const k of ['areaId', 'lat', 'lng', 'note', 'visitedAt'] as const) {
        if (patch[k] != null || lp[k] == null) continue
        ;(patch as Record<string, unknown>)[k] = lp[k]
        changed = true
      }
      if (lp.visited && !patch.visited) {
        patch.visited = true
        changed = true
      }
      for (const l of lp.links) {
        if (patch.links.includes(l)) continue
        patch.links = [...patch.links, l]
        changed = true
      }
      if (changed) {
        out.places = out.places.map((p) => (p.id === same.id ? patch : p))
        outbox.push(keyOf('place', same.id))
      }
    } else {
      const { kesan: _k, pesan: _p, rating: _r, ...rest } = lp
      out.places.push(rest)
      outbox.push(keyOf('place', lp.id))
    }
  }
  for (const ls of local.stops) {
    if (out.stops.some((s) => s.id === ls.id)) continue
    const s = { ...ls, placeId: fix(ls.placeId) }
    if (out.stops.some((o) => o.date === s.date && o.start === s.start && norm(o.title) === norm(s.title))) continue
    if (validateStop(s, out.stops)) continue
    out.stops.push(s)
    outbox.push(keyOf('stop', s.id))
  }
  for (const [date, v] of Object.entries(local.days)) {
    if (out.days[date]) continue
    out.days[date] = v
    outbox.push(keyOf('day', date))
  }
  for (const [id, v] of Object.entries(local.areas)) {
    if (out.areas[id]) continue
    out.areas[id] = v
    outbox.push(keyOf('area', id))
  }
  for (const a of local.customAreas) {
    if (out.customAreas.some((x) => x.id === a.id)) continue
    out.customAreas.push(a)
    outbox.push(keyOf('customArea', a.id))
  }
  for (const li of local.impressions) {
    const placeId = fix(li.placeId)!
    const imp: Impression = { ...li, placeId, id: `${placeId}:${li.user}` }
    if (out.impressions.some((x) => x.id === imp.id)) continue
    out.impressions.push(imp)
    outbox.push(keyOf('impression', imp.id))
  }
  out.stops.sort((a, b) => a.date.localeCompare(b.date) || toMin(a.start) - toMin(b.start))
  return { data: out, outbox, remap }
}

// ---------- server ----------

export async function fetchMembership(): Promise<Membership | null> {
  const { data: auth } = await supabase.auth.getUser()
  const uid = auth.user?.id
  if (!uid) return null
  const { data: mine, error } = await supabase.from('trip_members').select('trip_id, trips(name)').eq('user_id', uid).limit(1)
  if (error) throw error
  if (!mine?.length) return null
  const tripId = mine[0].trip_id as string
  const tripName = ((mine[0] as { trips?: { name?: string } | { name?: string }[] }).trips as { name?: string })?.name ?? 'Perjalanan bersama'
  const { data: members, error: e2 } = await supabase.from('trip_members').select('user_id').eq('trip_id', tripId)
  if (e2) throw e2
  const ids = (members ?? []).map((m) => m.user_id as string)
  const { data: profiles, error: e3 } = await supabase.from('profiles').select('id, username, name').in('id', ids)
  if (e3) throw e3
  const list = (profiles ?? []) as Member[]
  const me = list.find((p) => p.id === uid) ?? { id: uid, username: '', name: '' }
  return { tripId, tripName, me, partners: list.filter((p) => p.id !== uid) }
}

export async function pullRows(tripId: string, since?: string): Promise<Row[]> {
  const out: Row[] = []
  for (let from = 0; ; from += 1000) {
    let q = supabase.from('items').select('kind, id, data, deleted, updated_at, updated_by').eq('trip_id', tripId)
    if (since) q = q.gt('updated_at', since)
    const { data, error } = await q.order('updated_at').range(from, from + 999)
    if (error) throw error
    out.push(...((data ?? []) as Row[]))
    if (!data || data.length < 1000) return out
  }
}

export async function upsertRows(tripId: string, rows: { kind: Kind; id: string; data: unknown; deleted: boolean }[]) {
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await supabase.from('items').upsert(rows.slice(i, i + 200).map((r) => ({ trip_id: tripId, ...r })))
    if (error) throw error
  }
}

export const photoPath = (tripId: string, id: string) => `${tripId}/${id}.jpg`

export async function uploadPhoto(tripId: string, p: PhotoRecord) {
  const { error } = await supabase.storage.from('photos').upload(photoPath(tripId, p.id), p.blob, { upsert: true, contentType: p.blob.type || 'image/jpeg' })
  if (error) throw error
  await upsertRows(tripId, [{ kind: 'photo', id: p.id, data: { placeId: p.placeId, by: p.by, createdAt: p.createdAt }, deleted: false }])
}

export async function deletePhotoRemote(tripId: string, id: string) {
  await upsertRows(tripId, [{ kind: 'photo', id, data: null, deleted: true }])
  await supabase.storage.from('photos').remove([photoPath(tripId, id)])
}

export async function downloadPhoto(tripId: string, id: string) {
  const { data, error } = await supabase.storage.from('photos').download(photoPath(tripId, id))
  if (error) throw error
  return data
}

export const latest = (rows: Row[], fallback?: string) =>
  rows.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), fallback ?? '1970-01-01T00:00:00Z')

/** Mundurkan sedikit titik ambil supaya baris yang ditulis bersamaan tidak terlewat. */
export const overlap = (iso: string) => new Date(new Date(iso).getTime() - 10_000).toISOString()

export const serverTrip = (rows: Row[]) => applyRows(emptyTrip(), rows, new Set())
