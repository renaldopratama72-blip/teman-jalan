import type { PhotoRecord, TripData, User } from '../types'

let dbp: Promise<IDBDatabase> | undefined

function open() {
  return (dbp ??= new Promise((resolve, reject) => {
    const r = indexedDB.open('teman-jalan', 1)
    r.onupgradeneeded = () => {
      const db = r.result
      db.createObjectStore('users', { keyPath: 'username' })
      db.createObjectStore('trips')
      const p = db.createObjectStore('photos', { keyPath: 'id' })
      p.createIndex('byPlace', ['userId', 'placeId'])
      p.createIndex('byUser', 'userId')
    }
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  }))
}

function req<T>(r: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
}

async function os(name: string, mode: IDBTransactionMode = 'readonly') {
  return (await open()).transaction(name, mode).objectStore(name)
}

// Cadangan di memori hanya kalau IndexedDB memang tidak bisa dibuka (mis. mode privat atau sandbox).
// Data tetap bisa dipakai, tapi hilang saat halaman ditutup. Gagal pada satu operasi TIDAK
// memindahkan semua penyimpanan ke memori: errornya diteruskan supaya kelihatan.
const mem = { users: new Map<string, User>(), trips: new Map<string, unknown>(), photos: new Map<string, PhotoRecord>() }
let memOnly = false
export const isMemoryOnly = () => memOnly

async function available() {
  if (memOnly) return false
  try {
    if (typeof indexedDB === 'undefined') throw new Error('no idb')
    await open()
    return true
  } catch {
    memOnly = true
    return false
  }
}

async function idb<T>(fn: () => Promise<T>, fallback: () => T): Promise<T> {
  return (await available()) ? fn() : fallback()
}

// Safari/iOS kadang gagal menyimpan Blob di IndexedDB, jadi foto disimpan sebagai ArrayBuffer.
type StoredPhoto = Omit<PhotoRecord, 'blob'> & { blob?: Blob; bytes?: ArrayBuffer; type?: string }

async function toStored({ blob, ...rest }: PhotoRecord): Promise<StoredPhoto> {
  return { ...rest, bytes: await blob.arrayBuffer(), type: blob.type || 'image/jpeg' }
}

function fromStored({ bytes, type, blob, ...rest }: StoredPhoto): PhotoRecord {
  return { ...rest, blob: blob ?? new Blob([bytes ?? new ArrayBuffer(0)], { type: type || 'image/jpeg' }) }
}

const idbOnly = {
  getUser: async (username: string) => req<User | undefined>((await os('users')).get(username)),
  putUser: async (u: User) => req((await os('users', 'readwrite')).put(u)),
  getTrip: async (username: string) => req<TripData | undefined>((await os('trips')).get(username)),
  getMeta: async <T>(key: string) => req<T | undefined>((await os('trips')).get(key)),
  putMeta: async (key: string, v: unknown) => req((await os('trips', 'readwrite')).put(v, key)),
  putTrip: async (username: string, d: TripData) => req((await os('trips', 'readwrite')).put(d, username)),
  userPhotos: async (username: string) =>
    (await req<StoredPhoto[]>((await os('photos')).index('byUser').getAll(username))).map(fromStored),
  putPhoto: async (p: PhotoRecord) => {
    const rec = await toStored(p) // baca bytes dulu, transaksi IndexedDB tidak boleh menunggu
    return req((await os('photos', 'readwrite')).put(rec))
  },
  deletePhoto: async (id: string) => req((await os('photos', 'readwrite')).delete(id)),
}

export const db = {
  getUser: (u: string) => idb(() => idbOnly.getUser(u), () => mem.users.get(u)),
  putUser: (u: User) => idb(() => idbOnly.putUser(u), () => void mem.users.set(u.username, u)),
  getTrip: (u: string) => idb(() => idbOnly.getTrip(u), () => mem.trips.get(u) as TripData | undefined),
  /** Data tambahan (mis. status sinkron) di store yang sama, dengan kunci sendiri. */
  getMeta: <T>(key: string) => idb(() => idbOnly.getMeta<T>(key), () => mem.trips.get(key) as T | undefined),
  putMeta: (key: string, v: unknown) => idb(() => idbOnly.putMeta(key, v), () => void mem.trips.set(key, v)),
  putTrip: (u: string, d: TripData) => idb(() => idbOnly.putTrip(u, d), () => void mem.trips.set(u, d)),
  userPhotos: (u: string) => idb(() => idbOnly.userPhotos(u), () => [...mem.photos.values()].filter((p) => p.userId === u)),
  putPhoto: (p: PhotoRecord) => idb(() => idbOnly.putPhoto(p), () => void mem.photos.set(p.id, p)),
  deletePhoto: (id: string) => idb(() => idbOnly.deletePhoto(id), () => void mem.photos.delete(id)),
  async deleteUserPhotos(username: string, placeId?: string) {
    for (const p of await db.userPhotos(username)) if (!placeId || p.placeId === placeId) await db.deletePhoto(p.id)
  },
}
