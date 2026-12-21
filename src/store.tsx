import type { RealtimeChannel } from '@supabase/supabase-js'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import * as auth from './lib/auth'
import { db, isMemoryOnly } from './lib/db'
import { nowIso, uid } from './lib/id'
import { compressImage } from './lib/photos'
import { emailOf, supabase } from './lib/supabase'
import {
  applyRows, deletePhotoRemote, diffKeys, downloadPhoto, entries, fetchMembership, keyOf, latest, mergeFirst, overlap,
  pullRows, serverTrip, splitKey, uploadPhoto, upsertRows, type Member, type Row, type SyncMeta,
} from './lib/sync'
import { Ctx, type Store, type SyncState } from './storeContext'
import { emptyTrip, normalizeTrip, type PhotoRecord, type PhotoView, type TripData, type User } from './types'

const SESSION = 'teman-jalan-session'
type Meta = SyncMeta & { partners: Member[] }
const metaKey = (u: string) => `${u}#sync`

const toView = (p: PhotoRecord): PhotoView => ({ id: p.id, url: URL.createObjectURL(p.blob), createdAt: p.createdAt, by: p.by })

function groupPhotos(list: PhotoRecord[]) {
  const m: Record<string, PhotoView[]> = {}
  for (const p of list.sort((a, b) => a.createdAt.localeCompare(b.createdAt))) (m[p.placeId] ??= []).push(toView(p))
  return m
}

const withTimeout = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))])

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [user, setUser] = useState<User | null>(null)
  const [data, setData] = useState<TripData>(emptyTrip)
  const [photos, setPhotos] = useState<Record<string, PhotoView[]>>({})
  const [sync, setSync] = useState<SyncState>({ status: 'local', partners: [], pending: 0 })

  const userRef = useRef<User | null>(null)
  const dataRef = useRef<TripData>(emptyTrip())
  const metaRef = useRef<Meta | null>(null)
  const saveTimer = useRef<number | undefined>(undefined)
  const syncTimer = useRef<number | undefined>(undefined)
  const syncing = useRef(false)
  const again = useRef(false)
  const channel = useRef<RealtimeChannel | null>(null)
  const syncNowRef = useRef<() => Promise<void>>(async () => {})

  const scheduleSync = useCallback((ms = 1500) => {
    clearTimeout(syncTimer.current)
    syncTimer.current = window.setTimeout(() => syncNowRef.current(), ms)
  }, [])

  const [saveError, setSaveError] = useState<string>()
  const dirty = useRef(false)

  /** Tulis data sekarang juga. Nilainya diambil saat dipanggil, jadi aman dipakai tepat sebelum keluar. */
  const flushSave = useCallback(async () => {
    clearTimeout(saveTimer.current)
    const name = userRef.current?.username
    if (!dirty.current || !name) return
    dirty.current = false
    const trip = dataRef.current
    const meta = metaRef.current
    try {
      await db.putTrip(name, trip)
      if (meta) await db.putMeta(metaKey(name), meta)
      setSaveError(undefined)
    } catch (e) {
      dirty.current = userRef.current?.username === name
      setSaveError(`Gagal menyimpan di HP: ${(e as Error)?.message || e}`)
    }
  }, [])

  const saveSoon = useCallback(() => {
    if (!userRef.current) return
    dirty.current = true
    clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => void flushSave(), 250)
  }, [flushSave])

  const enqueue = useCallback((keys: string[]) => {
    const m = metaRef.current
    if (!m || !keys.length) return
    m.outbox = [...new Set([...m.outbox, ...keys])]
    setSync((s) => ({ ...s, pending: m.outbox.length }))
    saveSoon()
    scheduleSync()
  }, [saveSoon, scheduleSync])

  const commit = useCallback((next: TripData) => {
    dataRef.current = next
    setData(next)
    saveSoon()
  }, [saveSoon])

  const reloadPhotos = useCallback(async (username: string) => {
    const list = await db.userPhotos(username)
    setPhotos((old) => {
      Object.values(old).flat().forEach((p) => URL.revokeObjectURL(p.url))
      return groupPhotos(list)
    })
  }, [])

  // ---------- sinkronisasi ----------

  async function applyPhotoRows(u: string, tripId: string, rows: Row[]) {
    const photoRows = rows.filter((r) => r.kind === 'photo')
    if (!photoRows.length) return
    const pending = new Set(metaRef.current?.outbox ?? [])
    const local = new Map((await db.userPhotos(u)).map((p) => [p.id, p]))
    let changed = false
    for (const r of photoRows) {
      if (pending.has(keyOf('photo', r.id))) continue
      const have = local.get(r.id)
      const d = r.data as { placeId: string; by?: string; createdAt: string } | null
      if (r.deleted) {
        if (have) {
          await db.deletePhoto(r.id)
          changed = true
        }
      } else if (d && !have) {
        try {
          const blob = await downloadPhoto(tripId, r.id)
          await db.putPhoto({ id: r.id, userId: u, placeId: d.placeId, by: d.by, createdAt: d.createdAt, blob })
          changed = true
        } catch { /* dicoba lagi di sinkron berikutnya */ }
      } else if (d && have && have.placeId !== d.placeId) {
        await db.putPhoto({ ...have, placeId: d.placeId })
        changed = true
      }
    }
    if (changed) await reloadPhotos(u)
  }

  async function push(u: string, m: Meta) {
    const keys = [...m.outbox]
    if (!keys.length) return
    const ent = entries(dataRef.current)
    const rows: { kind: Row['kind']; id: string; data: unknown; deleted: boolean }[] = []
    const snap = new Map<string, string>()
    const photoKeys: string[] = []
    for (const k of keys) {
      const [kind, id] = splitKey(k)
      if (kind === 'photo') { photoKeys.push(k); continue }
      const v = ent.get(k)
      snap.set(k, JSON.stringify(v))
      rows.push({ kind, id, data: v ?? null, deleted: v === undefined })
    }
    await upsertRows(m.tripId, rows)
    const done = new Set<string>()
    const now = entries(dataRef.current)
    for (const [k, v] of snap) if (JSON.stringify(now.get(k)) === v) done.add(k)
    const local = new Map((await db.userPhotos(u)).map((p) => [p.id, p]))
    for (const k of photoKeys) {
      const id = splitKey(k)[1]
      const rec = local.get(id)
      if (rec) await uploadPhoto(m.tripId, rec)
      else await deletePhotoRemote(m.tripId, id)
      done.add(k)
    }
    m.outbox = metaRef.current === m ? m.outbox.filter((k) => !done.has(k)) : m.outbox
    await db.putMeta(metaKey(u), m)
  }

  const syncNow = async () => {
    const u = userRef.current?.username
    const m = metaRef.current
    if (!u || !m) return
    if (syncing.current) { again.current = true; return }
    if (!navigator.onLine) { setSync((s) => ({ ...s, status: 'offline' })); return }
    syncing.current = true
    setSync((s) => ({ ...s, status: 'syncing' }))
    try {
      if (!m.lastPull) {
        // Pertama kali HP ini tersambung: gabungkan data yang sudah ada di HP.
        const rows = await pullRows(m.tripId)
        const merged = mergeFirst(dataRef.current, serverTrip(rows))
        const serverPhotos = new Set(rows.filter((r) => r.kind === 'photo').map((r) => r.id))
        const extra: string[] = []
        for (const p of await db.userPhotos(u)) {
          const placeId = merged.remap.get(p.placeId) ?? p.placeId
          if (placeId !== p.placeId) await db.putPhoto({ ...p, placeId })
          if (!serverPhotos.has(p.id)) extra.push(keyOf('photo', p.id))
        }
        m.outbox = [...new Set([...m.outbox, ...merged.outbox, ...extra])]
        commit(merged.data)
        m.lastPull = latest(rows)
        await applyPhotoRows(u, m.tripId, rows)
        await reloadPhotos(u)
      }
      await push(u, m)
      const rows = await pullRows(m.tripId, overlap(m.lastPull!))
      if (rows.length) {
        commit(applyRows(dataRef.current, rows, new Set(m.outbox)))
        await applyPhotoRows(u, m.tripId, rows)
        m.lastPull = latest(rows, m.lastPull)
      }
      await db.putMeta(metaKey(u), m)
      setSync((s) => ({ ...s, status: 'synced', message: undefined, lastSync: nowIso(), pending: m.outbox.length }))
    } catch (e) {
      setSync((s) => ({ ...s, status: navigator.onLine ? 'error' : 'offline', message: (e as Error).message, pending: m.outbox.length }))
    } finally {
      syncing.current = false
      if (again.current) {
        again.current = false
        scheduleSync(300)
      }
    }
  }

  useEffect(() => {
    syncNowRef.current = syncNow
  })

  const stopSync = useCallback(() => {
    if (channel.current) supabase.removeChannel(channel.current)
    channel.current = null
    metaRef.current = null
    clearTimeout(syncTimer.current)
  }, [])

  const startSync = useCallback(async (u: User) => {
    stopSync()
    const cached = await db.getMeta<Meta>(metaKey(u.username))
    const { data: s } = await supabase.auth.getSession()
    if (!s.session || s.session.user.email !== emailOf(u.username)) {
      setSync({ status: cached ? 'relogin' : 'local', partners: cached?.partners ?? [], tripName: cached?.tripName, pending: cached?.outbox.length ?? 0 })
      return
    }
    let meta: Meta | null = cached ?? null
    try {
      const mem = await withTimeout(fetchMembership(), 15000)
      if (!mem) {
        setSync({ status: 'local', partners: [], pending: 0, message: 'Akun ini belum tergabung di perjalanan bersama.' })
        return
      }
      meta = cached && cached.tripId === mem.tripId
        ? { ...cached, tripName: mem.tripName, partners: mem.partners }
        : { tripId: mem.tripId, tripName: mem.tripName, partners: mem.partners, outbox: [] }
    } catch {
      if (!meta) {
        setSync({ status: 'offline', partners: [], pending: 0 })
        return
      }
    }
    if (userRef.current?.username !== u.username) return
    metaRef.current = meta
    await db.putMeta(metaKey(u.username), meta)
    setSync({ status: 'syncing', partners: meta.partners, tripName: meta.tripName, pending: meta.outbox.length })
    channel.current = supabase
      .channel(`items-${meta.tripId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'items', filter: `trip_id=eq.${meta.tripId}` }, () => scheduleSync(400))
      .subscribe()
    await syncNowRef.current()
  }, [scheduleSync, stopSync])

  const loadUser = useCallback(async (u: User) => {
    const trip = normalizeTrip(await db.getTrip(u.username), u)
    userRef.current = u
    dataRef.current = trip
    setData(trip)
    setUser(u)
    await reloadPhotos(u.username)
    try { localStorage.setItem(SESSION, u.username) } catch { /* sandbox tanpa storage */ }
    navigator.storage?.persist?.()
    startSync(u).catch(() => setSync((s) => ({ ...s, status: 'error' })))
  }, [reloadPhotos, startSync])

  useEffect(() => {
    let s: string | null = null
    try { s = localStorage.getItem(SESSION) } catch { /* sandbox tanpa storage */ }
    ;(async () => {
      try {
        const u = s ? await db.getUser(s) : undefined
        if (u) await loadUser(u)
      } finally {
        setReady(true)
      }
    })()
  }, [loadUser])

  useEffect(() => {
    if (!user) return
    const kick = () => scheduleSync(200)
    const vis = () => (document.visibilityState === 'visible' ? kick() : void flushSave())
    const hide = () => void flushSave()
    addEventListener('pagehide', hide)
    addEventListener('online', kick)
    addEventListener('offline', () => setSync((s) => (metaRef.current ? { ...s, status: 'offline' } : s)))
    document.addEventListener('visibilitychange', vis)
    const t = setInterval(() => document.visibilityState === 'visible' && syncNowRef.current(), 60_000)
    return () => {
      removeEventListener('pagehide', hide)
      removeEventListener('online', kick)
      document.removeEventListener('visibilitychange', vis)
      clearInterval(t)
    }
  }, [user, scheduleSync, flushSave])

  const update = useCallback((fn: (d: TripData) => TripData) => {
    const prev = dataRef.current
    const next = fn(prev)
    if (next === prev) return
    commit(next)
    if (metaRef.current) enqueue(diffKeys(prev, next))
  }, [commit, enqueue])

  const store: Store = {
    ready, user, data, photos, sync, update, saveError, memoryOnly: isMemoryOnly(), flush: flushSave,
    syncNow: () => scheduleSync(0),
    async login(username, password) {
      const name = auth.normUsername(username)
      let local: User | undefined
      let localErr: Error | undefined
      try { local = await auth.login(name, password) } catch (e) { localErr = e as Error }
      let remoteOk = false
      try {
        const { error } = await withTimeout(supabase.auth.signInWithPassword({ email: emailOf(name), password }), 12000)
        remoteOk = !error
      } catch { /* offline: cukup masuk lokal */ }
      const u = remoteOk && !local ? await auth.adoptRemote(name, password) : local
      if (!u) throw localErr ?? new Error('Username atau kata sandi salah')
      await loadUser(u)
    },
    async register(n, u, p) {
      const created = await auth.register(n, u, p)
      await auth.ensureTrip(created.username)
      await loadUser(created)
    },
    async logout() {
      await flushSave()
      stopSync()
      supabase.auth.signOut({ scope: 'local' }).catch(() => {})
      try { localStorage.removeItem(SESSION) } catch { /* sandbox tanpa storage */ }
      userRef.current = null
      dataRef.current = emptyTrip()
      setUser(null)
      setData(emptyTrip())
      setPhotos({})
      setSync({ status: 'local', partners: [], pending: 0 })
      location.hash = '#/jadwal'
    },
    async addPhotos(placeId, files) {
      if (!user) return
      const added: PhotoRecord[] = []
      try {
        for (const f of Array.from(files)) {
          if (!f.type.startsWith('image/')) continue
          const rec: PhotoRecord = { id: uid(), userId: user.username, placeId, by: user.username, blob: await compressImage(f), createdAt: nowIso() }
          await db.putPhoto(rec)
          added.push(rec)
        }
      } catch (e) {
        setSaveError(`Foto gagal disimpan: ${(e as Error)?.message || e}`)
      }
      setPhotos((m) => ({ ...m, [placeId]: [...(m[placeId] ?? []), ...added.map(toView)] }))
      enqueue(added.map((r) => keyOf('photo', r.id)))
    },
    async removePhoto(placeId, photoId) {
      await db.deletePhoto(photoId)
      setPhotos((m) => {
        m[placeId]?.filter((p) => p.id === photoId).forEach((p) => URL.revokeObjectURL(p.url))
        return { ...m, [placeId]: (m[placeId] ?? []).filter((p) => p.id !== photoId) }
      })
      enqueue([keyOf('photo', photoId)])
    },
    async deletePlace(placeId) {
      if (!user) return
      const gone = (await db.userPhotos(user.username)).filter((p) => p.placeId === placeId)
      await db.deleteUserPhotos(user.username, placeId)
      setPhotos(({ [placeId]: _gone, ...rest }) => rest)
      enqueue(gone.map((p) => keyOf('photo', p.id)))
      update((d) => ({
        ...d,
        places: d.places.filter((p) => p.id !== placeId),
        impressions: d.impressions.filter((i) => i.placeId !== placeId),
        stops: d.stops.map((s) => (s.placeId === placeId ? { ...s, placeId: undefined } : s)),
      }))
    },
    async replaceAll(next, list) {
      if (!user) return
      const old = await db.userPhotos(user.username)
      await db.deleteUserPhotos(user.username)
      for (const p of list) await db.putPhoto({ ...p, userId: user.username, by: p.by ?? user.username })
      enqueue([...old.map((p) => keyOf('photo', p.id)), ...list.map((p) => keyOf('photo', p.id))])
      update(() => normalizeTrip(next, user))
      await flushSave()
      await reloadPhotos(user.username)
    },
  }
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}
