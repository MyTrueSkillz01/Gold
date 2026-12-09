# Personal Gold Tracker & AI Market Analyzer

Dashboard web pribadi yang ringan, cepat, dan responsif untuk memantau harga emas global (`GC=F`), kurs `USD/IDR` (`IDR=X`), estimasi harga emas dalam IDR/gram, berita ekonomi terkait, serta analisis sentimen dan prospek jangka pendek menggunakan Google Gemini API.

## Fitur Utama

- **Metrik Harga Real-Time / Cached:** Harga emas global (`USD / troy oz`), perubahan harian, kurs `USD/IDR`, posisi harga terhadap Moving Average 7 hari (`MA7`), dan estimasi harga spot global dalam `IDR / gram` dengan rumus `(GC=F / 31.1035) * USD/IDR`.
- **Grafik Interaktif 30 Hari + MA7:** Visualisasi pergerakan harga 30 hari perdagangan terakhir beserta garis `MA7` menggunakan `recharts` dengan toggle `USD / oz` dan `IDR / gram`.
- **Analisis Pasar AI (Structured JSON):** Ringkasan kondisi pasar, sentimen (`Bullish` / `Bearish` / `Netral`), tingkat keyakinan, pemicu utama, dan prospek jangka pendek (1–7 hari) dalam Bahasa Indonesia.
- **Berita Ekonomi Terbaru:** Mengambil 8–10 artikel terkait emas terbaru dari Google News RSS, bersih dari tag HTML dan terurut dari yang paling baru.
- **Caching & Resilience:** In-memory cache server-side selama 30 menit untuk menghemat kuota API, opsi bypass melalui tombol **Refresh Data** (`?force=true`), serta fallback cache lama bila sumber eksternal mengalami gangguan.
- **Dark Mode:** Mengikuti preferensi sistem dan dapat diubah manual melalui tombol tema.

## Tech Stack

- **Framework:** Next.js 16 (App Router, TypeScript)
- **Styling & Ikon:** Tailwind CSS v4, `lucide-react`
- **Charting:** `recharts`
- **Data Fetching:** `yahoo-finance2`, `rss-parser`
- **AI Engine:** `@google/genai` (default: `gemini-3.5-flash-lite`, dapat di-override via `GEMINI_MODEL`)

## Endpoint API

- `GET /api/market` (`?force=true` untuk bypass cache)
- `GET /api/news` (`?force=true` untuk bypass cache)
- `GET /api/analyze` (`?force=true` untuk bypass cache)

## Setup Lokal

1. Install dependensi:

   ```bash
   npm install
   ```

2. Salin `.env.local.example` menjadi `.env.local` dan isi `GEMINI_API_KEY`:

   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   ```

   > **Catatan Keamanan:** Jangan pernah menambahkan prefix `NEXT_PUBLIC_` pada `GEMINI_API_KEY`.

3. Jalankan server pengembangan:

   ```bash
   npm run dev
   ```

   Buka `http://localhost:3000` di browser.

## Deploy ke Vercel

1. Push repositori ini ke GitHub (`.env.local` sudah otomatis diabaikan oleh `.gitignore`).
2. Import proyek di [Vercel](https://vercel.com/new).
3. Tambahkan Environment Variable di pengaturan proyek Vercel:
   - `GEMINI_API_KEY` = API key Google AI Studio Anda
   - *(Opsional)* `GEMINI_MODEL` = `gemini-3.5-flash-lite`
4. Klik **Deploy**.
