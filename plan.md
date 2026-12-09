# Project Plan: Personal Gold Tracker & AI Market Analyzer

## 1. Ringkasan Proyek
Web dashboard pribadi yang ringan, cepat, dan responsif (desktop & mobile) untuk memantau harga emas terbaru, berita ekonomi terkait, serta analisis sentimen dan tren jangka pendek menggunakan Google Gemini API. Diakses secara manual melalui browser.

## 2. Tech Stack & Arsitektur
- **Framework:** Next.js (App Router, TypeScript)
- **Styling & UI:** Tailwind CSS, `lucide-react` (ikon)
- **Charting:** `recharts` (grafik harga 30 hari + garis Moving Average)
- **Data Fetching (Server-side):**
  - `yahoo-finance2` (Ticker `GC=F` untuk emas global XAU/USD dan `IDR=X` untuk kurs USD/IDR)
  - `rss-parser` (RSS Feed berita emas/ekonomi terbaru)
- **AI Engine:** `@google/genai` (Model: `gemini-2.5-flash` untuk respons cepat & hemat kuota Free Tier)
- **Deployment:** Vercel

## 3. Aturan Teknis & Keamanan (Wajib Dipatuhi)
1. **Keamanan API Key:** `GEMINI_API_KEY` hanya boleh disimpan di `.env.local` dan diakses dari Server-side (`app/api/...`). Dilarang keras menggunakan prefix `NEXT_PUBLIC_`.
2. **Caching:** Terapkan caching server-side (misal: `revalidate = 1800` / 30 menit atau in-memory cache sederhana) agar tidak boros kuota API saat halaman di-refresh, kecuali jika pengguna menekan tombol "Refresh Data" secara eksplisit (`?force=true`).
3. **Konversi Harga:** Harga emas per gram dalam IDR dihitung dengan rumus: `(Harga GC=F / 31.1035) * Kurs IDR=X`. Berikan catatan kecil di UI bahwa ini adalah *estimasi harga spot global dalam IDR*.
4. **Error Handling:** Jika salah satu sumber (misal RSS atau Yahoo Finance) gagal dimuat, aplikasi tidak boleh crash—tampilkan pesan error yang rapi dan data fallback jika ada.

---

## 4. Backlog & Tahapan Eksekusi

| ID | Task / Deliverable | Prioritas | Dependensi | Kriteria Selesai (DoD) |
| :--- | :--- | :--- | :--- | :--- |
| **T-01** | **Setup Proyek & Dependencies:** Inisialisasi Next.js (App Router, TS, Tailwind), install `yahoo-finance2`, `rss-parser`, `recharts`, `lucide-react`, `@google/genai`. Buat `.env.local.example` dan pastikan `.env.local` ada di `.gitignore`. | Must | - | `npm run dev` berjalan di `localhost:3000` tanpa error. |
| **T-02** | **API Route `/api/market`:** Fetch harga terkini & historis 30 hari terakhir untuk `GC=F` dan `IDR=X`. Hitung estimasi harga IDR/gram, persentase perubahan harian, dan Moving Average 7 hari (MA7). | Must | T-01 | Mengembalikan JSON valid berisi `currentPriceUSD`, `usdToIdr`, `estimatedIdrPerGram`, `dailyChangePercent`, dan array `history` (30 hari + nilai MA7). |
| **T-03** | **API Route `/api/news`:** Ambil 8–10 berita terbaru (24–48 jam terakhir) dari Google News RSS Feed (query: `harga emas OR gold price`). Bersihkan tag HTML dan urutkan dari yang terbaru. | Must | T-01 | Mengembalikan JSON array berisi `title`, `source`, `pubDate`, `link`, dan `snippet`. |
| **T-04** | **API Route `/api/analyze`:** Kirim ringkasan data `/api/market` dan daftar judul berita `/api/news` ke Gemini API (`gemini-2.5-flash`) menggunakan Structured Output (JSON). | Must | T-02, T-03 | Mengembalikan JSON valid sesuai skema di Bagian 5 dalam bahasa Indonesia. |
| **T-05** | **UI Dashboard Responsif:** Bangun halaman utama (`app/page.tsx`) dengan desain modern & bersih (mendukung dark mode). Sertakan: Header + tombol "Refresh Data", 3 Kartu Metrik Utama, Grafik 30 Hari + MA7, Panel Analisis AI, dan Daftar Berita. | Must | T-04 | Tampilan rapi di desktop & mobile, memiliki *loading skeleton* saat fetching, dan tidak ada error di console browser. |
| **T-06** | **Testing & Persiapan Deploy:** Verifikasi `npm run build` berjalan sukses tanpa error TypeScript/ESLint, dan pastikan semua *edge case* (API error/kosong) tertangani. | Must | T-05 | `npm run build` sukses 100% dan siap di-push ke GitHub untuk deploy Vercel. |

---

## 5. Spesifikasi Output AI (Untuk Task T-04)
Gunakan **System Instruction** berikut saat memanggil Gemini API dan paksa respons dalam format JSON:

- **Peran:** Analis pasar komoditas emas yang objektif, ringkas, dan berbasis data.
- **Aturan:** Jangan pernah memberikan jaminan harga pasti. Fokus pada sentimen pasar, pemicu utama, dan skenario tren jangka pendek (1–7 hari). Gunakan Bahasa Indonesia yang jelas.
- **Skema JSON yang Diharapkan:**
```json
{
  "sentiment": "Bullish | Bearish | Netral",
  "confidence": "Tinggi | Sedang | Rendah",
  "summary": "Ringkasan kondisi pasar emas hari ini dalam 2-3 kalimat.",
  "key_drivers": [
    "Faktor pemicu utama 1",
    "Faktor pemicu utama 2",
    "Faktor pemicu utama 3"
  ],
  "short_term_outlook": "Analisis arah tren jangka pendek (1-7 hari) berdasarkan pergerakan harga vs MA7 dan berita terbaru.",
  "disclaimer": "Analisis ini dihasilkan oleh AI sebagai alat bantu riset, bukan saran finansial."
}