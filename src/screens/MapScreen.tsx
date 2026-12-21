import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Sheet } from '../components/Sheet'
import { allAreas, areaStatus } from '../lib/areas'
import { searchUrl } from '../lib/gmaps'
import { todayIso } from '../lib/id'
import { fmtDate } from '../lib/time'
import { go } from '../router'
import { useStore } from '../storeContext'

const GREEN = '#16a34a'
const GREY = '#94a3b8'

export default function MapScreen() {
  const { data, update } = useStore()
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const status = useMemo(() => areaStatus(data), [data])
  const areas = allAreas(data).filter((a) => a.lat != null)
  const visitedCount = areas.filter((a) => status.get(a.id)?.visited).length
  const pinned = data.places.filter((p) => p.lat != null)

  useEffect(() => {
    if (!el.current) return
    const m = L.map(el.current, { zoomControl: false, attributionControl: true }).setView([-6.22, 106.83], 11)
    L.control.zoom({ position: 'bottomright' }).addTo(m)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(m)
    layer.current = L.layerGroup().addTo(m)
    map.current = m
    return () => {
      m.remove()
      map.current = null
    }
  }, [])

  useEffect(() => {
    const g = layer.current
    if (!g) return
    g.clearLayers()
    for (const a of areas) {
      const v = status.get(a.id)?.visited
      L.circle([a.lat!, a.lng!], {
        radius: a.radius ?? 1300,
        color: v ? GREEN : GREY,
        weight: v ? 2 : 1,
        dashArray: v ? undefined : '4 4',
        fillColor: v ? GREEN : GREY,
        fillOpacity: v ? 0.38 : 0.06,
      })
        .bindTooltip(a.name, { direction: 'center', className: v ? 'area-label on' : 'area-label' })
        .on('click', () => setSelected(a.id))
        .addTo(g)
    }
    for (const p of pinned) {
      L.circleMarker([p.lat!, p.lng!], { radius: 7, color: '#fff', weight: 2, fillColor: p.visited ? '#0f766e' : '#f59e0b', fillOpacity: 1 })
        .bindTooltip(p.name)
        .on('click', () => go(`tempat/${p.id}`))
        .addTo(g)
    }
  }, [areas, pinned, status])

  const a = selected ? allAreas(data).find((x) => x.id === selected) : undefined
  const st = a && status.get(a.id)

  return (
    <section className="map-wrap">
      <div className="map-stats card">
        <div><b>{visitedCount}</b>/{areas.length} daerah dikunjungi</div>
        <div className="progress"><i style={{ width: `${(visitedCount / Math.max(areas.length, 1)) * 100}%` }} /></div>
        <div className="legend small">
          <span><i className="dot" style={{ background: GREEN }} /> sudah</span>
          <span><i className="dot ring" /> belum</span>
          <span><i className="dot" style={{ background: '#0f766e' }} /> titik check-in</span>
        </div>
      </div>
      <div ref={el} className="map" />
      <button className="locate" aria-label="Lokasi saya" onClick={() => map.current?.locate({ setView: true, maxZoom: 15 })}>◎</button>

      {a && st && (
        <Sheet title={a.name} onClose={() => setSelected(null)}>
          <p className="muted">{a.city}</p>
          <p>{st.visited ? <b className="ok-text">✓ Sudah dikunjungi{st.date ? ` · ${fmtDate(st.date, { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}</b> : 'Belum dikunjungi'}</p>
          {data.areas[a.id]?.note && <p className="muted pre">{data.areas[a.id]!.note}</p>}
          {st.places.length > 0 && (
            <ul className="mini-list">
              {st.places.map((p) => (
                <li key={p.id}><button className="link" onClick={() => go(`tempat/${p.id}`)}>{p.visited ? '✓' : '○'} {p.name}</button></li>
              ))}
            </ul>
          )}
          {st.visitedPlaces.length > 0 && !st.manual ? (
            <p className="muted small">Ditandai otomatis karena ada tempat yang sudah dikunjungi di sini.</p>
          ) : (
            <button onClick={() => update((d) => ({ ...d, areas: { ...d.areas, [a.id]: { ...d.areas[a.id], visited: !st.manual, visitedAt: !st.manual ? todayIso() : undefined } } }))}>
              {st.manual ? 'Batalkan tanda dikunjungi' : 'Tandai sudah dikunjungi'}
            </button>
          )}
          <a className="btn secondary" href={searchUrl(`${a.name}, ${a.city}`)} target="_blank" rel="noreferrer">Buka di Google Maps ↗</a>
        </Sheet>
      )}
    </section>
  )
}
