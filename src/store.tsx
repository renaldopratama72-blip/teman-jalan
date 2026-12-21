import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import * as auth from './lib/auth'
import { db } from './lib/db'
import { nowIso, uid } from './lib/id'
import { compressImage } from './lib/photos'
import { Ctx, type Store } from './storeContext'
import { emptyTrip, type PhotoRecord, type PhotoView, type TripData, type User } from './types'

const SESSION = 'teman-jalan-session'

const toView = (p: PhotoRecord): PhotoView => ({ id: p.id, url: URL.createObjectURL(p.blob), createdAt: p.createdAt })

function groupPhotos(list: PhotoRecord[]) {
  const m: Record<string, PhotoView[]> = {}
  for (const p of list.sort((a, b) => a.createdAt.localeCompare(b.createdAt))) (m[p.placeId] ??= []).push(toView(p))
  return m
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [user, setUser] = useState<User | null>(null)
  const [data, setData] = useState<TripData>(emptyTrip)
  const [photos, setPhotos] = useState<Record<string, PhotoView[]>>({})
  const saveTimer = useRef<number | undefined>(undefined)
  const currentUser = useRef<string | null>(null)

  const loadUser = useCallback(async (u: User) => {
    const trip = { ...emptyTrip(), ...(await db.getTrip(u.username)) }
    setPhotos((old) => {
      Object.values(old).flat().forEach((p) => URL.revokeObjectURL(p.url))
      return {}
    })
    setPhotos(groupPhotos(await db.userPhotos(u.username)))
    setData(trip)
    setUser(u)
    currentUser.current = u.username
    try { localStorage.setItem(SESSION, u.username) } catch { /* sandbox tanpa storage */ }
    navigator.storage?.persist?.()
  }, [])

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

  const update = useCallback((fn: (d: TripData) => TripData) => {
    setData((prev) => {
      const next = fn(prev)
      clearTimeout(saveTimer.current)
      const name = currentUser.current
      if (name) saveTimer.current = window.setTimeout(() => db.putTrip(name, next), 250)
      return next
    })
  }, [])

  const store: Store = {
    ready, user, data, photos, update,
    async login(u, p) { await loadUser(await auth.login(u, p)) },
    async register(n, u, p) {
      const user = await auth.register(n, u, p)
      await db.putTrip(user.username, emptyTrip())
      await loadUser(user)
    },
    logout() {
      try { localStorage.removeItem(SESSION) } catch { /* sandbox tanpa storage */ }
      currentUser.current = null
      setUser(null)
      setData(emptyTrip())
      setPhotos({})
      location.hash = '#/jadwal'
    },
    async addPhotos(placeId, files) {
      if (!user) return
      const added: PhotoRecord[] = []
      for (const f of Array.from(files)) {
        if (!f.type.startsWith('image/')) continue
        const rec: PhotoRecord = { id: uid(), userId: user.username, placeId, blob: await compressImage(f), createdAt: nowIso() }
        await db.putPhoto(rec)
        added.push(rec)
      }
      setPhotos((m) => ({ ...m, [placeId]: [...(m[placeId] ?? []), ...added.map(toView)] }))
    },
    async removePhoto(placeId, photoId) {
      await db.deletePhoto(photoId)
      setPhotos((m) => {
        m[placeId]?.filter((p) => p.id === photoId).forEach((p) => URL.revokeObjectURL(p.url))
        return { ...m, [placeId]: (m[placeId] ?? []).filter((p) => p.id !== photoId) }
      })
    },
    async deletePlace(placeId) {
      if (!user) return
      await db.deleteUserPhotos(user.username, placeId)
      setPhotos(({ [placeId]: _gone, ...rest }) => rest)
      update((d) => ({
        ...d,
        places: d.places.filter((p) => p.id !== placeId),
        stops: d.stops.map((s) => (s.placeId === placeId ? { ...s, placeId: undefined } : s)),
      }))
    },
    async replaceAll(next, list) {
      if (!user) return
      await db.deleteUserPhotos(user.username)
      for (const p of list) await db.putPhoto({ ...p, userId: user.username })
      await db.putTrip(user.username, next)
      await loadUser(user)
    },
  }
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}
