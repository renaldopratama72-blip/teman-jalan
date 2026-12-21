import { lazy, Suspense, useEffect, useState } from 'react'
import { useRoute } from './router'
import { Account } from './screens/Account'
import { Auth } from './screens/Auth'
import { PlaceDetail } from './screens/PlaceDetail'
import { Places } from './screens/Places'
import { Schedule } from './screens/Schedule'
import { StoreProvider } from './store'
import { useStore } from './storeContext'

const MapScreen = lazy(() => import('./screens/MapScreen'))

const TABS = [
  ['jadwal', '🗓️', 'Jadwal'],
  ['tempat', '📍', 'Tempat'],
  ['peta', '🗺️', 'Peta'],
  ['akun', '👤', 'Akun'],
] as const

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  )
}

function Shell() {
  const { ready, user, sync, saveError, memoryOnly } = useStore()
  const [tab, id] = useRoute()
  const online = useOnline()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [tab, id])
  if (!ready) return <div className="splash">Teman Jalan</div>
  if (!user) return <Auth />
  const current = TABS.find((t) => t[0] === tab) ?? TABS[0]

  return (
    <div className={`app ${current[0] === 'peta' ? 'full' : ''}`}>
      <header>
        <h1>{current[2]}</h1>
        {!online ? <span className="badge">Offline</span>
          : sync.status === 'syncing' ? <span className="badge">⟳ Sinkron…</span>
          : sync.status === 'error' ? <span className="badge">⚠️ Belum tersinkron</span>
          : sync.status === 'synced' && sync.partners.length ? <span className="badge">🤝 {sync.partners.map((m) => m.name).join(', ')}</span>
          : null}
      </header>
      {memoryOnly && (
        <p className="save-warn">⚠️ Browser ini tidak mengizinkan penyimpanan, jadi data hilang saat aplikasi ditutup. Buka lewat Safari/Chrome biasa (bukan mode privat), di renaldopratama72-blip.github.io/teman-jalan.</p>
      )}
      {saveError && <p className="save-warn">⚠️ {saveError}</p>}
      <main>
        {current[0] === 'jadwal' && <Schedule />}
        {current[0] === 'tempat' && (id ? <PlaceDetail id={id} key={id} /> : <Places />)}
        {current[0] === 'peta' && <Suspense fallback={<p className="empty">Memuat peta…</p>}><MapScreen /></Suspense>}
        {current[0] === 'akun' && <Account />}
      </main>
      <nav>
        {TABS.map(([key, icon, label]) => (
          <a key={key} href={`#/${key}`} className={current[0] === key ? 'active' : ''}>
            <span aria-hidden>{icon}</span>
            {label}
          </a>
        ))}
      </nav>
    </div>
  )
}

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    addEventListener('online', on)
    addEventListener('offline', off)
    return () => {
      removeEventListener('online', on)
      removeEventListener('offline', off)
    }
  }, [])
  return online
}
