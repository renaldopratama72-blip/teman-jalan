// SHA-256 murni JS: hasil sama di https maupun http (crypto.subtle hanya ada di https).
const K: number[] = []
const H0: number[] = []
{
  let n = 2
  let found = 0
  const isPrime = (x: number) => {
    for (let f = 2; f * f <= x; f++) if (x % f === 0) return false
    return true
  }
  while (found < 64) {
    if (isPrime(n)) {
      if (found < 8) H0[found] = (Math.pow(n, 1 / 2) * 2 ** 32) | 0
      K[found] = (Math.pow(n, 1 / 3) * 2 ** 32) | 0
      found++
    }
    n++
  }
}
const ror = (x: number, n: number) => (x >>> n) | (x << (32 - n))

export function sha256hex(input: string): string {
  const bytes = new TextEncoder().encode(input)
  const l = bytes.length
  const total = ((l + 9 + 63) >> 6) << 6
  const buf = new Uint8Array(total)
  buf.set(bytes)
  buf[l] = 0x80
  const dv = new DataView(buf.buffer)
  dv.setUint32(total - 4, (l * 8) >>> 0)
  dv.setUint32(total - 8, Math.floor((l * 8) / 2 ** 32))
  const h = H0.slice()
  const w = new Int32Array(64)
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getInt32(off + i * 4)
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15]
      const b = w[i - 2]
      const s0 = ror(a, 7) ^ ror(a, 18) ^ (a >>> 3)
      const s1 = ror(b, 17) ^ ror(b, 19) ^ (b >>> 10)
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0
    }
    let [a, b, c, d, e, f, g, hh] = h
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (ror(e, 6) ^ ror(e, 11) ^ ror(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0
      const t2 = ((ror(a, 2) ^ ror(a, 13) ^ ror(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0
      hh = g; g = f; f = e; e = (d + t1) | 0
      d = c; c = b; b = a; a = (t1 + t2) | 0
    }
    const v = [a, b, c, d, e, f, g, hh]
    for (let i = 0; i < 8; i++) h[i] = (h[i] + v[i]) | 0
  }
  return h.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('')
}
