import { useEffect, useState, type FormEvent } from 'react'
import { uid, useLocal } from './useLocal'

type Tab = 'itinerary' | 'packing' | 'expenses'
type Plan = { id: string; date: string; time: string; title: string; place: string }
type Item = { id: string; name: string; done: boolean }
type Expense = { id: string; note: string; amount: number; currency: string }

const DEFAULT_PACKING = ['Paspor / KTP', 'Tiket & bukti booking', 'Charger & power bank', 'Obat pribadi', 'Adaptor colokan']
  .map((name) => ({ id: uid(), name, done: false }))

export default function App() {
  const [tab, setTab] = useState<Tab>('itinerary')
  const online = useOnline()
  return (
    <div className="app">
      <header>
        <h1>Teman Jalan</h1>
        {!online && <span className="badge">Offline</span>}
      </header>
      <main>
        {tab === 'itinerary' && <Itinerary />}
        {tab === 'packing' && <Packing />}
        {tab === 'expenses' && <Expenses />}
      </main>
      <nav>
        <button className={tab === 'itinerary' ? 'active' : ''} onClick={() => setTab('itinerary')}>🗓️<span>Jadwal</span></button>
        <button className={tab === 'packing' ? 'active' : ''} onClick={() => setTab('packing')}>🎒<span>Barang</span></button>
        <button className={tab === 'expenses' ? 'active' : ''} onClick={() => setTab('expenses')}>💰<span>Biaya</span></button>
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
    return () => { removeEventListener('online', on); removeEventListener('offline', off) }
  }, [])
  return online
}

function Itinerary() {
  const [plans, setPlans] = useLocal<Plan[]>('plans', [])
  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const p = Object.fromEntries(f) as Omit<Plan, 'id'>
    if (!p.title) return
    setPlans([...plans, { ...p, id: uid() }].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)))
    e.currentTarget.reset()
  }
  const byDate = plans.reduce<Record<string, Plan[]>>((acc, p) => {
    const k = p.date || 'Tanpa tanggal'
    ;(acc[k] ??= []).push(p)
    return acc
  }, {})
  return (
    <section>
      <form onSubmit={add} className="card form">
        <input name="title" placeholder="Kegiatan (mis. Check-in hotel)" required />
        <input name="place" placeholder="Lokasi" />
        <div className="row">
          <input name="date" type="date" />
          <input name="time" type="time" />
        </div>
        <button>Tambah jadwal</button>
      </form>
      {plans.length === 0 && <p className="empty">Belum ada jadwal.</p>}
      {Object.entries(byDate).map(([date, list]) => (
        <div key={date}>
          <h2>{date}</h2>
          {list.map((p) => (
            <div key={p.id} className="card plan">
              <div>
                <strong>{p.time && `${p.time} · `}{p.title}</strong>
                {p.place && (
                  <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.place)}`} target="_blank" rel="noreferrer">📍 {p.place}</a>
                )}
              </div>
              <button className="ghost" aria-label="Hapus" onClick={() => setPlans(plans.filter((x) => x.id !== p.id))}>✕</button>
            </div>
          ))}
        </div>
      ))}
    </section>
  )
}

function Packing() {
  const [items, setItems] = useLocal<Item[]>('packing', DEFAULT_PACKING)
  const [name, setName] = useState('')
  const done = items.filter((i) => i.done).length
  return (
    <section>
      <form className="card form row" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { setItems([...items, { id: uid(), name: name.trim(), done: false }]); setName('') } }}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Tambah barang" />
        <button>+</button>
      </form>
      <p className="muted">{done}/{items.length} sudah masuk tas</p>
      {items.map((i) => (
        <label key={i.id} className={`card check ${i.done ? 'done' : ''}`}>
          <input type="checkbox" checked={i.done} onChange={() => setItems(items.map((x) => (x.id === i.id ? { ...x, done: !x.done } : x)))} />
          <span>{i.name}</span>
          <button className="ghost" aria-label="Hapus" onClick={(e) => { e.preventDefault(); setItems(items.filter((x) => x.id !== i.id)) }}>✕</button>
        </label>
      ))}
    </section>
  )
}

function Expenses() {
  const [list, setList] = useLocal<Expense[]>('expenses', [])
  const [rates, setRates] = useLocal<Record<string, number>>('rates', { IDR: 1, USD: 16000, JPY: 105, SGD: 12000 })
  const fmt = (n: number) => n.toLocaleString('id-ID', { maximumFractionDigits: 0 })
  const total = list.reduce((s, e) => s + e.amount * (rates[e.currency] ?? 1), 0)
  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const amount = Number(f.get('amount'))
    if (!amount) return
    setList([{ id: uid(), note: String(f.get('note') || 'Pengeluaran'), amount, currency: String(f.get('currency')) }, ...list])
    e.currentTarget.reset()
  }
  return (
    <section>
      <div className="card total">Total ≈ <strong>Rp {fmt(total)}</strong></div>
      <form onSubmit={add} className="card form">
        <input name="note" placeholder="Untuk apa? (mis. Makan siang)" />
        <div className="row">
          <input name="amount" type="number" inputMode="decimal" step="any" placeholder="Jumlah" required />
          <select name="currency">{Object.keys(rates).map((c) => <option key={c}>{c}</option>)}</select>
        </div>
        <button>Catat</button>
      </form>
      {list.map((e) => (
        <div key={e.id} className="card plan">
          <div><strong>{e.note}</strong><span className="muted">{e.amount.toLocaleString('id-ID')} {e.currency}{e.currency !== 'IDR' && ` ≈ Rp ${fmt(e.amount * (rates[e.currency] ?? 1))}`}</span></div>
          <button className="ghost" aria-label="Hapus" onClick={() => setList(list.filter((x) => x.id !== e.id))}>✕</button>
        </div>
      ))}
      <details className="card">
        <summary>Kurs (1 unit = Rp …)</summary>
        {Object.entries(rates).filter(([c]) => c !== 'IDR').map(([c, r]) => (
          <div className="row" key={c}>
            <span className="cur">{c}</span>
            <input type="number" value={r} onChange={(e) => setRates({ ...rates, [c]: Number(e.target.value) })} />
          </div>
        ))}
      </details>
    </section>
  )
}
