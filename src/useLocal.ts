import { useEffect, useState } from 'react'

/** State yang otomatis tersimpan di localStorage — data tetap ada saat offline / aplikasi ditutup. */
export function useLocal<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw ? (JSON.parse(raw) as T) : initial
    } catch {
      return initial
    }
  })
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(value))
  }, [key, value])
  return [value, setValue] as const
}

export const uid = () => Math.random().toString(36).slice(2, 10)
