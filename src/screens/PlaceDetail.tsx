import { useRef, useState } from 'react'
import { AreaSelect } from '../components/AreaSelect'
import { Sheet, Stars } from '../components/Sheet'
import { areaById, nearestArea } from '../lib/areas'
import { embedUrl, placeQuery, searchUrl } from '../lib/gmaps'
import { todayIso } from '../lib/id'
import { byTime, fmtDate } from '../lib/time'
import { back } from '../router'
import { useStore } from '../storeContext'
import type { Impression, Place, PhotoView } from '../types'

export function PlaceDetail({ id }: { id: string }) {
  const { data, photos, update, addPhotos, removePhoto, deletePlace, user, sync } = useStore()
  const p = data.places.find((x) => x.id === id)
  const fileRef = useRef<HTMLInputElement>(null)
  const [viewing, setViewing] = useState<PhotoView | null>(null)
  const [busy, setBusy] = useState('')
  const [showMap, setShowMap] = useState(navigator.onLine)
  if (!p) return <p className="empty">Tempat tidak ditemukan. <button className="ghost" onClick={() => back('tempat')}>Kembali</button></p>

  const set = (patch: Partial<Place>) => update((d) => ({ ...d, places: d.places.map((x) => (x.id === id ? { ...x, ...patch } : x)) }))
  const list = photos[id] ?? []
  const stops = data.stops.filter((s) => s.placeId === id).sort(byTime)
  const area = areaById(data, p.areaId)
  const q = placeQuery(data, p)
  const myId = `${id}:${user!.username}`
  const mine = data.impressions.find((i) => i.id === myId)
  const others = data.impressions.filter((i) => i.placeId === id && i.id !== myId && (i.kesan || i.pesan || i.rating))
  const nameOf = (u?: string) => (u === user!.username ? 'kamu' : (sync.partners.find((m) => m.username === u)?.name ?? data.impressions.find((i) => i.user === u)?.name ?? u))
  const setMine = (patch: Partial<Impression>) =>
    update((d) => {
      const cur = d.impressions.find((i) => i.id === myId) ?? { id: myId, placeId: id, user: user!.username, name: user!.name, updatedAt: '' }
      const next = { ...cur, ...patch, name: user!.name, updatedAt: new Date().toISOString() }
      return { ...d, impressions: [...d.impressions.filter((i) => i.id !== myId), next] }
    })

  function checkIn() {
    if (!navigator.geolocation) return alert('HP ini tidak mendukung lokasi')
    setBusy('Mencari lokasi…')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const lat = +coords.latitude.toFixed(6)
        const lng = +coords.longitude.toFixed(6)
        set({ lat, lng, areaId: p!.areaId ?? nearestArea(lat, lng)?.id, visited: true, visitedAt: p!.visitedAt ?? todayIso() })
        setBusy('')
      },
      (e) => { setBusy(''); alert(`Lokasi tidak bisa diambil: ${e.message}`) },
      { enableHighAccuracy: true, timeout: 15000 },
    )
  }

  return (
    <section className="detail">
      <div className="detail-head">
        <button className="ghost" onClick={() => back('tempat')}>← Kembali</button>
      </div>
      <input className="title-input" value={p.name} onChange={(e) => set({ name: e.target.value })} aria-label="Nama tempat" />

      <div className="card form">
        <label>Daerah<AreaSelect value={p.areaId} onChange={(v) => set({ areaId: v })} /></label>
        <label className="check-line big">
          <input type="checkbox" checked={p.visited} onChange={(e) => set({ visited: e.target.checked, visitedAt: e.target.checked ? (p.visitedAt ?? todayIso()) : undefined })} />
          Sudah dikunjungi
        </label>
        {p.visited && <label>Tanggal kunjungan<input type="date" value={p.visitedAt ?? ''} onChange={(e) => set({ visitedAt: e.target.value || undefined })} /></label>}
        <button className="secondary" onClick={checkIn} disabled={!!busy}>{busy || '📍 Check-in di lokasi saya sekarang'}</button>
        {p.lat != null && (
          <p className="muted small">Titik tersimpan: {p.lat}, {p.lng}{area ? ` · ${area.name}` : ''}{' '}
            <button className="link" onClick={() => set({ lat: undefined, lng: undefined })}>hapus titik</button>
          </p>
        )}
      </div>

      <div className="card">
        <div className="section-head">
          <h3>Peta</h3>
          <a href={searchUrl(q)} target="_blank" rel="noreferrer">Buka di Google Maps ↗</a>
        </div>
        {showMap ? (
          <iframe className="gmap" title={`Peta ${p.name}`} src={embedUrl(q)} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
        ) : (
          <button className="secondary" onClick={() => setShowMap(true)}>Tampilkan peta</button>
        )}
        <p className="muted small">Lokasi dicari dari {p.lat != null ? 'titik check-in' : `nama "${q}"`}. Kalau kurang tepat, check-in di lokasi atau perjelas namanya.</p>
      </div>

      <div className="card">
        <div className="section-head">
          <h3>Foto ({list.length})</h3>
          <button className="small" onClick={() => fileRef.current?.click()} disabled={busy === 'foto'}>{busy === 'foto' ? 'Menyimpan…' : '+ Foto'}</button>
        </div>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={async (e) => {
          if (!e.target.files?.length) return
          setBusy('foto')
          await addPhotos(id, e.target.files)
          e.target.value = ''
          setBusy('')
        }} />
        {list.length === 0 ? <p className="muted small">Belum ada foto. Ambil dari kamera atau galeri.</p> : (
          <div className="photo-grid">
            {list.map((ph) => <button key={ph.id} className="photo" onClick={() => setViewing(ph)}><img src={ph.url} alt="" loading="lazy" /></button>)}
          </div>
        )}
      </div>

      <div className="card form">
        <div className="section-head"><h3>Kesan & pesan {user!.name}</h3><Stars value={mine?.rating} onChange={(v) => setMine({ rating: v })} /></div>
        <label>Kesan<textarea rows={3} value={mine?.kesan ?? ''} onChange={(e) => setMine({ kesan: e.target.value })} placeholder="Gimana rasanya di sini?" /></label>
        <label>Pesan<textarea rows={3} value={mine?.pesan ?? ''} onChange={(e) => setMine({ pesan: e.target.value })} placeholder="Pesan untuk teman jalan, atau untuk yang mau ke sini" /></label>
      </div>

      {others.map((o) => (
        <div className="card impression" key={o.id}>
          <div className="section-head"><h3>Kesan & pesan {o.name}</h3>{o.rating ? <Stars value={o.rating} /> : null}</div>
          {o.kesan && <p className="pre"><b>Kesan:</b> {o.kesan}</p>}
          {o.pesan && <p className="pre"><b>Pesan:</b> {o.pesan}</p>}
        </div>
      ))}
      {others.length === 0 && sync.partners.length > 0 && (
        <p className="muted small center">{sync.partners.map((m) => m.name).join(' & ')} belum menulis kesan di sini.</p>
      )}

      <div className="card form">
        <h3>Catatan & referensi</h3>
        <textarea rows={2} value={p.note ?? ''} onChange={(e) => set({ note: e.target.value })} placeholder="Catatan" />
        {p.links.map((l) => (
          <div className="row link-row" key={l}>
            <a href={l} target="_blank" rel="noreferrer">{l.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40)}</a>
            <button className="ghost" aria-label="Hapus link" onClick={() => set({ links: p.links.filter((x) => x !== l) })}>✕</button>
          </div>
        ))}
        <form className="row" onSubmit={(e) => {
          e.preventDefault()
          const v = String(new FormData(e.currentTarget).get('link')).trim()
          if (v && !p.links.includes(v)) set({ links: [...p.links, /^https?:\/\//.test(v) ? v : `https://${v}`] })
          e.currentTarget.reset()
        }}>
          <input name="link" type="url" inputMode="url" placeholder="Tambah link (TikTok, IG, …)" />
          <button>+</button>
        </form>
      </div>

      {stops.length > 0 && (
        <div className="card">
          <h3>Di jadwal</h3>
          {stops.map((s) => <p key={s.id}>{fmtDate(s.date)} · {s.start}–{s.end}{s.activity ? ` · ${s.activity}` : ''}</p>)}
        </div>
      )}

      <button className="danger" onClick={async () => {
        if (!confirm(`Hapus "${p.name}" beserta ${list.length} fotonya? Jadwal yang memakainya tetap ada.`)) return
        await deletePlace(id)
        back('tempat')
      }}>Hapus tempat</button>

      {viewing && (
        <Sheet title={p.name} onClose={() => setViewing(null)}>
          <img className="photo-full" src={viewing.url} alt="" />
          <p className="muted small">Dari {nameOf(viewing.by)} · {new Date(viewing.createdAt).toLocaleString('id-ID')}</p>
          <div className="row">
            <a className="btn secondary" href={viewing.url} download={`${p.name}.jpg`}>Simpan</a>
            <button className="danger" onClick={async () => {
              if (!confirm('Hapus foto ini?')) return
              await removePhoto(id, viewing.id)
              setViewing(null)
            }}>Hapus foto</button>
          </div>
        </Sheet>
      )}
    </section>
  )
}
