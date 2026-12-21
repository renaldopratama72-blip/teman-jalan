import { useState, type FormEvent } from 'react'
import { isMemoryOnly } from '../lib/db'
import { useStore } from '../storeContext'

export function Auth() {
  const { login, register } = useStore()
  const [mode, setMode] = useState<'masuk' | 'daftar'>('masuk')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const u = String(f.get('username'))
    const p = String(f.get('password'))
    setBusy(true)
    setErr('')
    try {
      if (mode === 'masuk') await login(u, p)
      else {
        if (p !== f.get('password2')) throw new Error('Konfirmasi kata sandi tidak sama')
        await register(String(f.get('name')), u, p)
      }
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth">
      <div className="auth-brand">
        <img src={`${import.meta.env.BASE_URL}pwa-192.png`} alt="" width={72} height={72} />
        <h1>Teman Jalan</h1>
        <p>Atur jadwal jalan-jalan, kumpulkan foto, dan tandai daerah yang sudah kamu jelajahi.</p>
      </div>
      <div className="seg">
        <button className={mode === 'masuk' ? 'on' : ''} onClick={() => { setMode('masuk'); setErr('') }}>Masuk</button>
        <button className={mode === 'daftar' ? 'on' : ''} onClick={() => { setMode('daftar'); setErr('') }}>Daftar</button>
      </div>
      <form className="card form" onSubmit={submit} key={mode}>
        {mode === 'daftar' && <label>Nama<input name="name" autoComplete="name" required /></label>}
        <label>Username<input name="username" autoCapitalize="none" autoComplete="username" required /></label>
        <label>Kata sandi<input name="password" type="password" autoComplete={mode === 'masuk' ? 'current-password' : 'new-password'} required /></label>
        {mode === 'daftar' && <label>Ulangi kata sandi<input name="password2" type="password" autoComplete="new-password" required /></label>}
        {err && <p className="error">{err}</p>}
        <button disabled={busy}>{busy ? 'Sebentar…' : mode === 'masuk' ? 'Masuk' : 'Buat akun'}</button>
      </form>
      {isMemoryOnly() && <p className="error small center">Browser ini tidak mengizinkan penyimpanan, jadi data hanya bertahan sampai halaman ditutup.</p>}
      <p className="muted small center">Akun dan data tersimpan di HP ini. Beberapa orang bisa punya akun sendiri di HP yang sama.</p>
    </div>
  )
}
