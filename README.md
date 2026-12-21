# Teman Jalan — aplikasi jalan-jalan untuk HP (PWA)

Aplikasi web yang bisa di-*install* di HP (Android & iPhone) dan tetap jalan **tanpa internet**.

**Stack:** React 19 + TypeScript + Vite + `vite-plugin-pwa`, peta Leaflet + OpenStreetMap, tautan & rute Google Maps.
Semua data (akun, jadwal, foto) disimpan di perangkat (IndexedDB), tanpa server.

## Fitur
- 👤 **Akun**: daftar/masuk dengan username & kata sandi (di-hash). Beberapa orang bisa punya akun sendiri di satu HP; datanya terpisah.
- 🗓️ **Jadwal**: kegiatan per tanggal dengan jam mulai–selesai yang bisa diatur.
  - **Jam tidak boleh bersamaan**: kegiatan yang bertumpuk ditolak (yang bersambung, mis. 10:00–11:00 lalu 11:00–12:00, boleh).
  - **Atur rute**: tombol ▲▼ menukar urutan dua kegiatan (rentang waktu total tetap), centang "masuk rute", lalu **Rute di Google Maps** membuka rute hari itu.
  - Tema, dresscode, dan catatan per hari.
- 📍 **Tempat**: tiap tempat punya **foto** (kamera/galeri, otomatis dikompres), **kesan**, **pesan**, rating ⭐, catatan, link referensi, peta Google Maps, dan **check-in GPS** (titik + kecamatan terisi otomatis).
- 🗺️ **Peta**: 44 kecamatan Jakarta + Tangerang, Depok, Bogor, Bekasi; daerah yang sudah dikunjungi diberi warna hijau beserta jumlahnya. Ketuk daerah untuk melihat tempatnya atau menandai manual.
- 📥 **Impor Excel** (menu Akun): sheet daftar daerah (Kota | Kecamatan | Destinasi | Tanggal | Checkbox) dan sheet itinerary (Tanggal | Tema | Dresscode | Jam | Destinasi | Kegiatan | note + tabel referensi link). Impor ulang tidak membuat data dobel; jadwal yang bentrok dilewati dan dilaporkan.
- 💾 **Cadangan**: unduh/pulihkan semua data + foto sebagai file `.json`.

> File Excel diproses langsung di HP — isinya tidak pernah diunggah ke mana pun.

## Perintah
| Perintah | Fungsi |
|---|---|
| `npm install` | Pasang dependensi |
| `npm run dev` | Server pengembangan (buka alamat "Network" dari HP di Wi-Fi yang sama) |
| `npm run build` | Build produksi ke `dist/` (termasuk service worker) |
| `npm run preview` | Jalankan hasil build untuk dicoba |
| `npm run lint` | Cek kode |

## Deploy otomatis (GitHub Pages)
Setiap push ke `main` menjalankan `.github/workflows/deploy.yml`: lint, build, lalu terbit di
**https://renaldopratama72-blip.github.io/teman-jalan/**

Sekali saja: buka **Settings → Pages**, pada *Build and deployment → Source* pilih **GitHub Actions**.
Status deploy bisa dilihat di tab **Actions**.

> Build untuk Pages memakai `BASE_PATH=/teman-jalan/`. Kalau nama repo diganti, workflow menyesuaikan otomatis.

## Memasang di HP
1. Buka alamat GitHub Pages di atas (atau hosting HTTPS lain berisi folder `dist/`).
2. Pasang ke layar utama:
   - **Android (Chrome):** menu ⋮ → *Install app / Tambahkan ke Layar utama*
   - **iPhone (Safari):** tombol Bagikan → *Add to Home Screen*
3. Setelah dibuka sekali, aplikasi bisa dipakai offline.

> Service worker hanya aktif di HTTPS atau `localhost`, jadi uji offline pakai hasil deploy.

## Struktur
```
src/App.tsx              # kerangka & navigasi tab
src/store.tsx            # state, akun aktif, simpan ke IndexedDB
src/screens/             # Jadwal, Tempat, Detail tempat, Peta, Akun, Masuk
src/lib/time.ts          # aturan jam bentrok & tukar urutan
src/lib/importSheets.ts  # pembaca format Excel
src/lib/areas.ts         # daftar kecamatan + status dikunjungi
src/lib/gmaps.ts         # tautan, embed, dan rute Google Maps
src/index.css            # gaya mobile-first
vite.config.ts   # konfigurasi PWA (nama, ikon, warna, cache offline)
public/          # ikon aplikasi
```

## Batasan & ide berikutnya
- Akun bersifat lokal per HP; untuk login yang sama di beberapa HP dan berbagi jadwal/kesan dengan teman perlu backend (mis. Supabase/Firebase).
- Titik kecamatan adalah perkiraan pusat wilayah, bukan batas resmi.
- Bisa dibungkus jadi aplikasi native (APK / App Store) dengan **Capacitor**.
