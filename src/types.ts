export type User = { username: string; name: string; salt: string; hash: string; createdAt: string }

export type Area = { id: string; name: string; city: string; lat?: number; lng?: number; radius?: number }

export type Place = {
  id: string
  name: string
  areaId?: string
  lat?: number
  lng?: number
  note?: string
  links: string[]
  visited: boolean
  visitedAt?: string
  /** Lama: sekarang kesan/pesan/rating disimpan per orang di `impressions`. */
  kesan?: string
  pesan?: string
  rating?: number
  createdAt: string
}

/** Kesan & pesan satu orang untuk satu tempat. id = `${placeId}:${user}` */
export type Impression = {
  id: string
  placeId: string
  user: string
  name: string
  kesan?: string
  pesan?: string
  rating?: number
  updatedAt: string
}

/** Satu kegiatan di jadwal. Jam "HH:MM"; dalam satu tanggal tidak boleh bertumpuk. */
export type Stop = {
  id: string
  date: string
  start: string
  end: string
  title: string
  activity?: string
  note?: string
  placeId?: string
  inRoute: boolean
}

export type DayInfo = { theme?: string; dresscode?: string; note?: string }
export type AreaMark = { visited?: boolean; visitedAt?: string; note?: string }

export type TripData = {
  places: Place[]
  stops: Stop[]
  days: Record<string, DayInfo>
  areas: Record<string, AreaMark>
  customAreas: Area[]
  impressions: Impression[]
}

export type PhotoRecord = { id: string; userId: string; placeId: string; blob: Blob; createdAt: string; by?: string }
export type PhotoView = { id: string; url: string; createdAt: string; by?: string }

export const emptyTrip = (): TripData => ({ places: [], stops: [], days: {}, areas: {}, customAreas: [], impressions: [] })

/** Lengkapi data lama: pindahkan kesan/pesan/rating dari tempat ke kesan milik `user`. */
export function normalizeTrip(raw: Partial<TripData> | undefined, user: { username: string; name: string }): TripData {
  const d: TripData = { ...emptyTrip(), ...raw, impressions: [...(raw?.impressions ?? [])] }
  d.places = d.places.map((p) => {
    if (p.kesan == null && p.pesan == null && p.rating == null) return p
    const { kesan, pesan, rating, ...rest } = p
    const id = `${p.id}:${user.username}`
    if (!d.impressions.some((i) => i.id === id) && (kesan || pesan || rating))
      d.impressions.push({ id, placeId: p.id, user: user.username, name: user.name, kesan, pesan, rating, updatedAt: new Date().toISOString() })
    return rest
  })
  return d
}
