import { createContext, useContext } from 'react'
import type { Member } from './lib/sync'
import type { PhotoRecord, PhotoView, TripData, User } from './types'

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'offline' | 'error' | 'relogin'
export type SyncState = { status: SyncStatus; message?: string; tripName?: string; partners: Member[]; lastSync?: string; pending: number }

export type Store = {
  ready: boolean
  user: User | null
  data: TripData
  photos: Record<string, PhotoView[]>
  sync: SyncState
  login(username: string, password: string): Promise<void>
  register(name: string, username: string, password: string): Promise<void>
  logout(): void
  update(fn: (d: TripData) => TripData): void
  syncNow(): void
  addPhotos(placeId: string, files: FileList | File[]): Promise<void>
  removePhoto(placeId: string, photoId: string): Promise<void>
  deletePlace(placeId: string): Promise<void>
  replaceAll(data: TripData, photos: Omit<PhotoRecord, 'userId'>[]): Promise<void>
}

export const Ctx = createContext<Store | null>(null)
export const useStore = () => useContext(Ctx)!
