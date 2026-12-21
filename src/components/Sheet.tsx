import { useEffect, type ReactNode } from 'react'

export function Sheet({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', k)
    document.body.style.overflow = 'hidden'
    return () => {
      removeEventListener('keydown', k)
      document.body.style.overflow = ''
    }
  }, [onClose])
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h3>{title}</h3>
          <button className="ghost" aria-label="Tutup" onClick={onClose}>✕</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Stars({ value, onChange }: { value?: number; onChange?(v: number | undefined): void }) {
  return (
    <span className="stars" aria-label={`Rating ${value ?? 0} dari 5`}>
      {[1, 2, 3, 4, 5].map((n) =>
        onChange ? (
          <button key={n} type="button" className={n <= (value ?? 0) ? 'on' : ''} aria-label={`${n} bintang`} onClick={() => onChange(value === n ? undefined : n)}>★</button>
        ) : (
          <i key={n} className={n <= (value ?? 0) ? 'on' : ''}>★</i>
        ),
      )}
    </span>
  )
}
