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

export const db = {
  getUser: async (username: string) => req<User | undefined>((await os('users')).get(username)),
  putUser: async (u: User) => req((await os('users', 'readwrite')).put(u)),
  getTrip: async (username: string) => req<TripData | undefined>((await os('trips')).get(username)),
  putTrip: async (username: string, d: TripData) => req((await os('trips', 'readwrite')).put(d, username)),
  userPhotos: async (username: string) =>
    req<PhotoRecord[]>((await os('photos')).index('byUser').getAll(username)),
  putPhoto: async (p: PhotoRecord) => req((await os('photos', 'readwrite')).put(p)),
  deletePhoto: async (id: string) => req((await os('photos', 'readwrite')).delete(id)),
  async deleteUserPhotos(username: string, placeId?: string) {
    for (const p of await db.userPhotos(username)) if (!placeId || p.placeId === placeId) await db.deletePhoto(p.id)
  },
}
