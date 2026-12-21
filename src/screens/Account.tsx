import { useState } from 'react'
import { areaStatus } from '../lib/areas'
import { exportBackup, readBackup } from '../lib/backup'
import type { ImportReport } from '../lib/importSheets'
import type { SyncState } from '../storeContext'
import { useStore } from '../storeContext'

export function Account() {
  const { user, data, photos, update, logout, replaceAll, sync, syncNow, flush } = useStore()
  const [year, setYear] = useState(() => new Date().getFullYear())
  const [busy, setBusy] = useState('')
  const [report, setReport] = useState<ImportReport | null>(null)
  const [err, setErr] = useState('')
  const visitedAreas = [...areaStatus(data).values()].filter((s) => s.visited).length
  const photoCount = Object.values(photos).reduce((n, l) => n + l.length, 0)

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label)
    setErr('')
    try { await fn() } catch (e) { setErr((e as Error).message) } finally { setBusy('') }
  }

  return (
    <section>
      <div className="card profile">
        <div className="avatar">{user!.name.slice(0, 1).toUpperCase()}</div>
        <div>
          <strong>{user!.name}</strong>
          <span className="muted">@{user!.username}</span>
        </div>
      </div>
      <TravelBuddy sync={sync} syncNow={syncNow} logout={logout} />

      <div className="stats">
        <div className="card"><b>{data.places.filter((p) => p.visited).length}</b><span>tempat dikunjungi</span></div>
        <div className="card"><b>{visitedAreas}</b><span>daerah</span></div>
        <div className="card"><b>{photoCount}</b><span>foto</span></div>
      </div>

      <div className="card form">
        <h3>Impor dari Excel</h3>
        <p className="muted small">
          Sheet daftar daerah (Kota | Kecamatan | Destinasi | Tanggal | Checkbox) dan sheet itinerary
          (Tanggal | Tema | Dresscode | Jam | Destinasi | Kegiatan | note) dikenali otomatis. Data digabung, tidak ada yang dobel,
          dan jadwal yang jamnya bentrok dilewati.
        </p>
        <label>Tahun untuk tanggal tanpa tahun (mis. "24 Dec")
          <input type="number" value={year} onChange={(e) => setYear(+e.target.value)} />
        </label>
        <label className="btn">
          {busy === 'impor' ? 'Mengimpor…' : 'Pilih file .xlsx'}
          <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) run('impor', async () => {
              const { importXlsx } = await import('../lib/importXlsx')
              const res = await importXlsx(file, data, year)
              update(() => res.data)
              await flush()
              setReport(res.report)
            })
          }} />
        </label>
        {report && (
          <div className="report">
            <b>Impor selesai ✓</b>
            <span>{report.places} tempat baru · {report.stops} jadwal baru · {report.links} link</span>
            {report.skipped.length > 0 && (
              <details><summary>{report.skipped.length} jadwal dilewati</summary>{report.skipped.map((s) => <p key={s} className="small">{s}</p>)}</details>
            )}
          </div>
        )}
      </div>

      <div className="card form">
        <h3>Cadangan data</h3>
        <p className="muted small">Data dan foto hanya ada di HP ini. Simpan cadangan sesekali, apalagi sebelum ganti HP atau hapus data browser.</p>
        <button className="secondary" disabled={!!busy} onClick={() => run('ekspor', () => exportBackup(user!.username, data))}>
          {busy === 'ekspor' ? 'Menyiapkan…' : '⬇️ Unduh cadangan (.json)'}
        </button>
        <label className="btn secondary">
          {busy === 'pulih' ? 'Memulihkan…' : '⬆️ Pulihkan dari cadangan'}
          <input type="file" accept=".json,application/json" hidden onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file && confirm('Data akun ini akan diganti isi cadangan. Lanjut?'))
              run('pulih', async () => {
                const b = await readBackup(file)
                await replaceAll(b.data, b.photos)
              })
          }} />
        </label>
      </div>

      {err && <p className="error">{err}</p>}
      <button className="danger" onClick={logout}>Keluar</button>
    </section>
  )
}

const STATUS: Record<SyncState['status'], string> = {
  synced: '✓ Tersinkron',
  syncing: '⟳ Menyinkronkan…',
  offline: '📴 Offline — perubahan dikirim saat ada sinyal',
  error: '⚠️ Sinkron gagal, dicoba lagi otomatis',
  relogin: '🔑 Keluar lalu masuk lagi untuk menyambung ke teman jalan',
  local: 'Hanya di HP ini',
}

function TravelBuddy({ sync, syncNow, logout }: { sync: SyncState; syncNow(): void; logout(): Promise<void> }) {
  if (sync.status === 'local' && !sync.partners.length)
    return (
      <div className="card buddy">
        <h3>Teman jalan</h3>
        <p className="muted small">{sync.message ?? 'Akun ini belum tersambung ke perjalanan bersama, jadi datanya hanya ada di HP ini.'}</p>
      </div>
    )
  return (
    <div className="card buddy">
      <div className="section-head">
        <h3>🤝 Teman jalan</h3>
        {sync.status === 'relogin' ? <button className="small" onClick={logout}>Masuk lagi</button> : <button className="small secondary" onClick={syncNow} disabled={sync.status === 'syncing'}>Sinkronkan</button>}
      </div>
      <div className="buddy-people">
        {sync.partners.map((m) => (
          <div key={m.id} className="buddy-person"><span className="avatar sm">{m.name.slice(0, 1).toUpperCase()}</span><b>{m.name}</b><span className="muted small">@{m.username}</span></div>
        ))}
      </div>
      {sync.tripName && <p className="small">Perjalanan: <b>{sync.tripName}</b></p>}
      <p className={`small sync-${sync.status}`}>
        {STATUS[sync.status]}
        {sync.status === 'synced' && sync.lastSync ? ` · ${new Date(sync.lastSync).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}` : ''}
        {sync.pending > 0 && sync.status !== 'synced' ? ` · ${sync.pending} perubahan menunggu` : ''}
      </p>
      <p className="muted small">Jadwal, tempat, daerah, foto, serta kesan & pesan kalian berdua tersimpan bersama.</p>
    </div>
  )
}
