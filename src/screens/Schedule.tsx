import { useMemo, useState } from 'react'
import { Sheet } from '../components/Sheet'
import { placeQuery, routeUrl } from '../lib/gmaps'
import { nowIso, todayIso, uid } from '../lib/id'
import { norm } from '../lib/match'
import { byTime, conflicts, fmtDate, fmtDuration, fromMin, swapStops, toMin, validateStop } from '../lib/time'
import { go } from '../router'
import { useStore } from '../storeContext'
import type { DayInfo, Place, Stop } from '../types'

export function Schedule() {
  const { data, update } = useStore()
  const dates = useMemo(
    () => [...new Set([...data.stops.map((s) => s.date), ...Object.keys(data.days)])].sort(),
    [data.stops, data.days],
  )
  const [picked, setPicked] = useState<string>()
  const today = todayIso()
  const date = picked && dates.includes(picked) ? picked : (dates.find((d) => d >= today) ?? dates.at(-1) ?? today)
  const stops = data.stops.filter((s) => s.date === date).sort(byTime)
  const info = data.days[date] ?? {}
  const [editing, setEditing] = useState<Stop | 'new' | null>(null)
  const [dayForm, setDayForm] = useState(false)
  const [newDay, setNewDay] = useState(false)

  const placeOf = (s: Stop) => data.places.find((p) => p.id === s.placeId)
  const route = routeUrl(stops.filter((s) => s.inRoute).map((s) => placeQuery(data, placeOf(s) ?? { name: s.title })))

  function swap(i: number, j: number) {
    const [a, b] = i < j ? [stops[i], stops[j]] : [stops[j], stops[i]]
    const [nb, na] = swapStops(a, b)
    update((d) => ({ ...d, stops: d.stops.map((s) => (s.id === a.id ? na : s.id === b.id ? nb : s)) }))
  }

  return (
    <section>
      <div className="chips">
        {dates.map((d) => (
          <button key={d} className={`chip ${d === date ? 'on' : ''}`} onClick={() => setPicked(d)}>
            {fmtDate(d)}
          </button>
        ))}
        <button className="chip add" onClick={() => setNewDay(true)}>+ Hari</button>
      </div>

      <div className="card day">
        <div className="day-top">
          <h2>{fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h2>
          <button className="ghost small" onClick={() => setDayForm(true)}>✎ Tema</button>
        </div>
        {info.theme && <p><b>Tema:</b> {info.theme}</p>}
        {info.dresscode && <p><b>Dresscode:</b> {info.dresscode}</p>}
        {info.note && <p className="muted pre">{info.note}</p>}
        {stops.length > 0 && (
          <p className="muted small">
            {stops.length} kegiatan · {stops[0].start}–{stops.at(-1)!.end}
          </p>
        )}
      </div>

      {stops.length === 0 && <p className="empty">Belum ada kegiatan di hari ini. Tambahkan kegiatan, atau impor Excel dari menu Akun.</p>}

      <ol className="timeline">
        {stops.map((s, i) => {
          const p = placeOf(s)
          const gap = i > 0 ? toMin(s.start) - toMin(stops[i - 1].end) : 0
          return (
            <li key={s.id}>
              {gap > 0 && <div className="gap">jeda {fmtDuration(gap)}</div>}
              <div className={`stop ${s.inRoute ? '' : 'off-route'}`}>
                <div className="stop-time">
                  <b>{s.start}</b>
                  <span>{s.end}</span>
                </div>
                <div className="stop-body" onClick={() => (p ? go(`tempat/${p.id}`) : setEditing(s))}>
                  <strong>{s.title}</strong>
                  {s.activity && <span>{s.activity}</span>}
                  {s.note && <span className="muted small">{s.note}</span>}
                  <span className="tags">
                    {p?.visited && <em className="tag ok">✓ dikunjungi</em>}
                    {!s.inRoute && <em className="tag">di luar rute</em>}
                    {p && <em className="tag">📍 lihat tempat</em>}
                  </span>
                </div>
                <div className="stop-actions">
                  <button className="ghost" aria-label="Naikkan" disabled={i === 0} onClick={() => swap(i, i - 1)}>▲</button>
                  <button className="ghost" aria-label="Ubah" onClick={() => setEditing(s)}>✎</button>
                  <button className="ghost" aria-label="Turunkan" disabled={i === stops.length - 1} onClick={() => swap(i, i + 1)}>▼</button>
                </div>
              </div>
            </li>
          )
        })}
      </ol>

      <div className="bottom-actions">
        {route && <a className="btn secondary" href={route} target="_blank" rel="noreferrer">🧭 Rute di Google Maps</a>}
        <button onClick={() => setEditing('new')}>+ Kegiatan</button>
      </div>

      {editing && <StopForm stop={editing === 'new' ? undefined : editing} date={date} onClose={() => setEditing(null)} />}
      {dayForm && <DayForm date={date} info={info} onClose={() => setDayForm(false)} />}
      {newDay && (
        <Sheet title="Tambah hari" onClose={() => setNewDay(false)}>
          <form className="form" onSubmit={(e) => {
            e.preventDefault()
            const d = String(new FormData(e.currentTarget).get('date'))
            if (!d) return
            update((t) => ({ ...t, days: { ...t.days, [d]: t.days[d] ?? {} } }))
            setPicked(d)
            setNewDay(false)
          }}>
            <input name="date" type="date" required defaultValue={today} />
            <button>Tambah</button>
          </form>
        </Sheet>
      )}
    </section>
  )
}

function DayForm({ date, info, onClose }: { date: string; info: DayInfo; onClose(): void }) {
  const { update } = useStore()
  return (
    <Sheet title="Tema hari ini" onClose={onClose}>
      <form className="form" onSubmit={(e) => {
        e.preventDefault()
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
        update((d) => ({ ...d, days: { ...d.days, [date]: { theme: f.theme || undefined, dresscode: f.dresscode || undefined, note: f.note || undefined } } }))
        onClose()
      }}>
        <label>Tema<input name="theme" defaultValue={info.theme} /></label>
        <label>Dresscode<input name="dresscode" defaultValue={info.dresscode} /></label>
        <label>Catatan<textarea name="note" rows={3} defaultValue={info.note} /></label>
        <button>Simpan</button>
      </form>
    </Sheet>
  )
}

function StopForm({ stop, date, onClose }: { stop?: Stop; date: string; onClose(): void }) {
  const { data, update } = useStore()
  const dayStops = data.stops.filter((s) => s.date === date).sort(byTime)
  const defStart = dayStops.at(-1)?.end ?? '09:00'
  const [f, setF] = useState<Stop>(
    stop ?? { id: uid(), date, start: defStart, end: fromMin(toMin(defStart) + 60), title: '', inRoute: true },
  )
  const linked = data.places.find((p) => p.id === f.placeId)
  const match = data.places.find((p) => norm(p.name) === norm(f.title))
  const [savePlace, setSavePlace] = useState(true)
  const err = validateStop(f, data.stops)
  const clash = f.start && f.end && f.date ? conflicts(f, data.stops) : []
  const set = (k: keyof Stop, v: string | boolean) => setF((o) => ({ ...o, [k]: v }))

  function save() {
    if (err) return
    let placeId = linked && norm(linked.name) === norm(f.title) ? linked.id : match?.id
    let newPlace: Place | undefined
    if (!placeId && savePlace && f.title.trim()) {
      newPlace = { id: uid(), name: f.title.trim(), links: [], visited: false, createdAt: nowIso() }
      placeId = newPlace.id
    }
    const s: Stop = { ...f, title: f.title.trim(), placeId }
    update((d) => ({
      ...d,
      places: newPlace ? [...d.places, newPlace] : d.places,
      stops: stop ? d.stops.map((x) => (x.id === s.id ? s : x)) : [...d.stops, s],
    }))
    onClose()
  }

  return (
    <Sheet title={stop ? 'Ubah kegiatan' : 'Tambah kegiatan'} onClose={onClose}>
      <div className="form">
        <label>Tempat / kegiatan
          <input list="place-names" value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="mis. Toko kopi maru" />
        </label>
        <datalist id="place-names">{data.places.map((p) => <option key={p.id} value={p.name} />)}</datalist>
        {f.title.trim() && !match && (!linked || norm(linked.name) !== norm(f.title)) && (
          <label className="check-line">
            <input type="checkbox" checked={savePlace} onChange={(e) => setSavePlace(e.target.checked)} />
            Simpan sebagai tempat baru (bisa diberi foto & kesan)
          </label>
        )}
        <label>Tanggal<input type="date" value={f.date} onChange={(e) => set('date', e.target.value)} /></label>
        <div className="row">
          <label>Mulai<input type="time" value={f.start} onChange={(e) => set('start', e.target.value)} /></label>
          <label>Selesai<input type="time" value={f.end} onChange={(e) => set('end', e.target.value)} /></label>
        </div>
        <label>Kegiatan<input value={f.activity ?? ''} onChange={(e) => set('activity', e.target.value)} placeholder="mis. makan siang" /></label>
        <label>Catatan<textarea rows={2} value={f.note ?? ''} onChange={(e) => set('note', e.target.value)} /></label>
        <label className="check-line">
          <input type="checkbox" checked={f.inRoute} onChange={(e) => set('inRoute', e.target.checked)} />
          Masukkan ke rute Google Maps
        </label>
        {err && <p className="error">⚠️ {err}</p>}
        {clash.length > 1 && <p className="error small">Juga bentrok: {clash.slice(1).map((c) => `${c.title} (${c.start}–${c.end})`).join(', ')}</p>}
        <button disabled={!!err} onClick={save}>Simpan</button>
        {stop && (
          <button className="danger" onClick={() => {
            if (!confirm(`Hapus "${stop.title}" dari jadwal?`)) return
            update((d) => ({ ...d, stops: d.stops.filter((x) => x.id !== stop.id) }))
            onClose()
          }}>Hapus dari jadwal</button>
        )}
      </div>
    </Sheet>
  )
}
