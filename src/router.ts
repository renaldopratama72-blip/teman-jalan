import { useEffect, useState } from 'react'

const read = () => (location.hash.replace(/^#\/?/, '') || 'jadwal').split('/')

export function useRoute() {
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const on = () => setRoute(read())
    addEventListener('hashchange', on)
    addEventListener('popstate', on)
    return () => {
      removeEventListener('hashchange', on)
      removeEventListener('popstate', on)
    }
  }, [])
  return route
}

/** Pindah layar; tombol kembali di HP tetap berfungsi. */
export function go(path: string) {
  history.pushState({ inApp: true }, '', `#/${path}`)
  dispatchEvent(new PopStateEvent('popstate'))
}

export function back(fallback: string) {
  const here = location.hash
  if (history.state?.inApp) {
    history.back()
    // Iframe (mis. peta Google) bisa ikut menambah riwayat; kalau layar tidak berubah, pindah langsung.
    setTimeout(() => location.hash === here && location.replace(`#/${fallback}`), 350)
  } else location.replace(`#/${fallback}`)
}
