# Teman Jalan — aplikasi traveling untuk HP (PWA)

Aplikasi web yang bisa di-*install* di HP (Android & iPhone) dan tetap jalan **tanpa internet**.

**Stack:** React 19 + TypeScript + Vite + `vite-plugin-pwa` (service worker + manifest).
Data disimpan di perangkat (localStorage), tanpa server.

## Fitur awal
- 🗓️ **Jadwal**: itinerary per tanggal, lokasi langsung terbuka di Google Maps
- 🎒 **Barang**: checklist barang bawaan
- 💰 **Biaya**: catat pengeluaran multi-mata uang, total otomatis dalam Rupiah (kurs bisa diubah)
- Indikator **Offline**, mode gelap otomatis, layout aman untuk notch HP

## Perintah
| Perintah | Fungsi |
|---|---|
| `npm install` | Pasang dependensi |
| `npm run dev` | Server pengembangan (buka alamat "Network" dari HP di Wi-Fi yang sama) |
| `npm run build` | Build produksi ke `dist/` (termasuk service worker) |
| `npm run preview` | Jalankan hasil build untuk dicoba |
| `npm run lint` | Cek kode |

## Memasang di HP
1. Deploy folder `dist/` ke hosting HTTPS gratis (Netlify, Vercel, Cloudflare Pages, GitHub Pages).
2. Buka URL-nya di HP:
   - **Android (Chrome):** menu ⋮ → *Install app / Tambahkan ke Layar utama*
   - **iPhone (Safari):** tombol Bagikan → *Add to Home Screen*
3. Setelah dibuka sekali, aplikasi bisa dipakai offline.

> Service worker hanya aktif di HTTPS atau `localhost`, jadi uji offline pakai hasil deploy.

## Struktur
```
src/App.tsx      # tiga layar: Jadwal, Barang, Biaya
src/useLocal.ts  # hook state yang otomatis tersimpan di perangkat
src/index.css    # gaya mobile-first
vite.config.ts   # konfigurasi PWA (nama, ikon, warna, cache offline)
public/          # ikon aplikasi
```

## Ide pengembangan berikutnya
- Bungkus jadi aplikasi native (APK / App Store) dengan **Capacitor**
- Kurs otomatis dari API, foto tiket/dokumen, sinkronisasi antar perangkat, berbagi itinerary
