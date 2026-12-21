import type { PhotoRecord, TripData } from '../types'
import { db } from './db'
import { todayIso } from './id'

const toDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(r.result as string)
    r.onerror = () => rej(r.error)
    r.readAsDataURL(b)
  })

export async function exportBackup(username: string, data: TripData) {
  const photos = await Promise.all(
    (await db.userPhotos(username)).map(async (p) => ({ id: p.id, placeId: p.placeId, createdAt: p.createdAt, by: p.by, dataUrl: await toDataUrl(p.blob) })),
  )
  const blob = new Blob([JSON.stringify({ app: 'teman-jalan', version: 1, exportedAt: new Date().toISOString(), data, photos })], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `teman-jalan-${username}-${todayIso()}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}

export async function readBackup(file: File): Promise<{ data: TripData; photos: Omit<PhotoRecord, 'userId'>[] }> {
  const json = JSON.parse(await file.text())
  if (json?.app !== 'teman-jalan' || !json.data?.places) throw new Error('Ini bukan file cadangan Teman Jalan')
  const photos = await Promise.all(
    (json.photos ?? []).map(async (p: { id: string; placeId: string; createdAt: string; dataUrl: string; by?: string }) => ({
      id: p.id, placeId: p.placeId, createdAt: p.createdAt, by: p.by, blob: await (await fetch(p.dataUrl)).blob(),
    })),
  )
  return { data: { customAreas: [], areas: {}, days: {}, impressions: [], ...json.data }, photos }
}
