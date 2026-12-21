import { useState } from 'react'
import { AreaSelect } from '../components/AreaSelect'
import { Sheet, Stars } from '../components/Sheet'
import { areaById } from '../lib/areas'
import { nowIso, uid } from '../lib/id'
import { norm } from '../lib/match'
import { fmtDate } from '../lib/time'
import { go } from '../router'
import { useStore } from '../storeContext'

type Filter = 'semua' | 'belum' | 'sudah'

export function Places() {
  const { data, photos, update } = useStore()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('semua')
  const [adding, setAdding] = useState(false)
  const count = { semua: data.places.length, sudah: data.places.filter((p) => p.visited).length, belum: 0 }
  count.belum = count.semua - count.sudah
  const list = data.places
    .filter((p) => (filter === 'semua' ? true : filter === 'sudah' ? p.visited : !p.visited))
    .filter((p) => !q || norm(`${p.name} ${areaById(data, p.areaId)?.name ?? ''}`).includes(norm(q)))
    .sort((a, b) => a.name.localeCompare(b.name, 'id'))

  return (
    <section>
      <input className="search" type="search" placeholder="Cari tempat atau daerah…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="chips">
        {(['semua', 'belum', 'sudah'] as const).map((f) => (
          <button key={f} className={`chip ${filter === f ? 'on' : ''}`} onClick={() => setFilter(f)}>
            {f === 'semua' ? 'Semua' : f === 'sudah' ? 'Sudah dikunjungi' : 'Belum'} · {count[f]}
          </button>
        ))}
      </div>
      {list.length === 0 && <p className="empty">{data.places.length ? 'Tidak ada yang cocok.' : 'Belum ada tempat. Tambahkan, atau impor dari Excel di menu Akun.'}</p>}
      <ul className="place-list">
        {list.map((p) => {
          const a = areaById(data, p.areaId)
          const thumb = photos[p.id]?.[0]
          const n = data.stops.filter((s) => s.placeId === p.id).length
          const rated = data.impressions.filter((i) => i.placeId === p.id && i.rating)
          const rating = rated.length ? Math.round(rated.reduce((a, i) => a + i.rating!, 0) / rated.length) : 0
          const notes = data.impressions.filter((i) => i.placeId === p.id && (i.kesan || i.pesan)).length
          return (
            <li key={p.id} className="card place-item" onClick={() => go(`tempat/${p.id}`)}>
              <div className="thumb">{thumb ? <img src={thumb.url} alt="" /> : <span>📍</span>}</div>
              <div className="place-main">
                <strong>{p.name}</strong>
                <span className="muted small">{a ? `${a.name} · ${a.city}` : 'Daerah belum diatur'}{n ? ` · ${n} jadwal` : ''}</span>
                <span className="tags">
                  {p.visited && <em className="tag ok">✓ {p.visitedAt ? fmtDate(p.visitedAt, { day: 'numeric', month: 'short', year: 'numeric' }) : 'dikunjungi'}</em>}
                  {(photos[p.id]?.length ?? 0) > 0 && <em className="tag">📷 {photos[p.id].length}</em>}
                  {notes > 0 && <em className="tag">💬 {notes}</em>}
                  {rating ? <Stars value={rating} /> : null}
                </span>
              </div>
            </li>
          )
        })}
      </ul>
      <div className="bottom-actions"><button onClick={() => setAdding(true)}>+ Tempat</button></div>
      {adding && (
        <Sheet title="Tempat baru" onClose={() => setAdding(false)}>
          <form className="form" onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            const id = uid()
            update((d) => ({ ...d, places: [...d.places, { id, name: String(f.get('name')).trim(), areaId: String(f.get('area')) || undefined, links: [], visited: false, createdAt: nowIso() }] }))
            setAdding(false)
            go(`tempat/${id}`)
          }}>
            <label>Nama tempat<input name="name" required /></label>
            <label>Daerah<AreaSelect name="area" /></label>
            <button>Simpan</button>
          </form>
        </Sheet>
      )}
    </section>
  )
}
