const STOPWORDS = new Set(['di', 'ke', 'dan', 'sama', 'yang', 'the', 'of', 'dong', 'apaya', 'ktnya', 'sekitar', 'ada', 'sini', 'aja'])

export const norm = (s: string) =>
  s.toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim()

const tokens = (s: string) => norm(s).split(' ').filter((t) => t.length >= 3 && !STOPWORDS.has(t))

/** Apakah dua nama kemungkinan tempat yang sama? ("Lintas Bookstore" ≈ "Lintas bookstore MKG") */
export function sameName(a: string, b: string) {
  const x = norm(a)
  const y = norm(b)
  if (!x || !y) return false
  if (x === y || x.startsWith(y + ' ') || y.startsWith(x + ' ')) return true
  const tb = new Set(tokens(b))
  return tokens(a).filter((t) => tb.has(t)).length >= 2
}

export function lev(a: string, b: string) {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]
    dp[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j]
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return dp[b.length]
}

/** Cocokkan nama daerah, toleran salah ketik ringan ("Bekasea" → Bekasi). */
export function matchName<T extends { name: string }>(name: string, list: T[]): T | undefined {
  const n = norm(name)
  return list.find((a) => norm(a.name) === n) ?? list.find((a) => n.length >= 5 && lev(norm(a.name), n) <= 2)
}
