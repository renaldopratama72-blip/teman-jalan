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
  kesan?: string
  pesan?: string
  rating?: number
  createdAt: string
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
}

export type PhotoRecord = { id: string; userId: string; placeId: string; blob: Blob; createdAt: string }
export type PhotoView = { id: string; url: string; createdAt: string }

export const emptyTrip = (): TripData => ({ places: [], stops: [], days: {}, areas: {}, customAreas: [] })
