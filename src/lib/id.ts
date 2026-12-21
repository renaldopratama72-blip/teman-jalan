/** ID acak — memakai getRandomValues supaya tetap jalan di http (mis. tes lewat Wi-Fi). */
export function uid(len = 12) {
  const b = crypto.getRandomValues(new Uint8Array(len))
  return Array.from(b, (x) => (x % 36).toString(36)).join('')
}
export const nowIso = () => new Date().toISOString()
export const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
