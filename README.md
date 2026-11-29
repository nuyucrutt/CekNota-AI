# CekNota AI — Audit & Validasi Kas Kecil UMKM

**CekNota AI** adalah aplikasi web pemeriksa kewajaran bukti transaksi dan pengelolaan kas kecil (*petty cash*) untuk UMKM di Indonesia. Aplikasi ini menganalisis struk kasir resmi, nota kontan tulis tangan, maupun foto barang warung/lapangan tanpa nota menggunakan kecerdasan buatan (Google Gemini API), lengkap dengan alur persetujuan berjenjang antara **Admin** dan **Atasan**.

---

## Fitur Utama

### 1. Audit Bukti Transaksi Berbasis AI
- **Dukungan Multi-Format**: Mendukung unggahan gambar (`JPEG/JPG`, `PNG`, `WebP`, `HEIC/HEIF`) serta dokumen `PDF` (maksimal 7,5 MB) dengan validasi *magic bytes* di sisi server.
- **Klasifikasi Otomatis Dokumen**:
  - `STRUK_RESMI`: Struk kasir mesin POS/thermal atau invoice tercetak komputer — memeriksa ketepatan aritmetika, identitas toko, tanggal transaksi, serta deteksi item tidak wajar/terlarang.
  - `NOTA_MANUAL`: Nota tulis tangan / kuitansi UMKM — memeriksa tanggal, kesesuaian nominal angka & hitungan, paraf/stempel, kejelasan tujuan pembayaran, serta kewajaran harga pasar lokal tanpa penalti akibat ketiadaan NPWP/barcode.
  - `TANPA_NOTA_WARUNG`: Foto fisik barang warung/parkir/ongkos lapangan tanpa struk tertulis — memvalidasi kesesuaian visual barang terhadap nominal klaim.
- **Mode BPKK Digital (Bukti Pengeluaran Kas Kecil)**: Pengajuan khusus untuk pengeluaran informal di warung/lapangan tanpa nota, otomatis menghasilkan nomor voucher BPKK dan masuk antrean persetujuan Atasan (`PENDING_APPROVAL`).

### 2. Kontrol Kebijakan & Plafon Petty Cash
- **Plafon Maksimal Umum**: Batas nominal transaksi kas kecil standar.
- **Batas Maksimal Tanpa Nota/Warung**: Plafon khusus untuk transaksi tanpa bukti nota eksternal.
- **Batas Akumulasi Bulanan**: Persentase maksimal akumulasi transaksi tanpa nota terhadap total anggaran kas kecil bulanan.

### 3. Pemisahan Peran (Admin vs Atasan)
- **Dasbor Admin**:
  - Mengunggah bukti transaksi atau membuat draft BPKK Digital.
  - Melihat ringkasan KPI pengajuan, hasil audit, serta menambahkan klarifikasi atau koreksi nominal jika diperlukan.
- **Dasbor Atasan**:
  - Meninjau antrean persetujuan (*Pending Approval*, *Perlu Klarifikasi*, *Tidak Wajar*).
  - Memberikan persetujuan resmi (**Disetujui Atasan**) dengan catatan otorisasi.
  - Mengelola akun anggota tim (`/api/users`) dan menghapus riwayat audit.
  - Mengubah kebijakan plafon kas kecil (`/api/settings`).
- **Mode Demo Sandbox**: Tersedia akses sekali klik untuk mencoba peran **Demo Admin** maupun **Demo Atasan** menggunakan data simulasi yang terisolasi dari data operasional.

### 4. Riwayat, Pencarian, & Ekspor Laporan
- Filter riwayat berdasarkan status (`Wajar`, `Perlu Klarifikasi`, `Tidak Wajar`, `Pending Approval`, `Wajar dengan Catatan`, `Disetujui Atasan`) dan pencarian cepat.
- **Ekspor PDF** (`jspdf` & `jspdf-autotable`) untuk laporan audit satuan, voucher BPKK Digital, maupun rekap riwayat audit.
- **Ekspor CSV** untuk keperluan pembukuan dan pelaporan lanjutan.

---

## Teknologi yang Digunakan

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React
- **Backend**: Express.js, TypeScript (`tsx` untuk development)
- **AI Engine**: `@google/genai` (server-side only di `server/apiApp.ts`)
- **Ekspor Dokumen**: `jspdf`, `jspdf-autotable`
- **Deployment Serverless**: `serverless-http`, Netlify Functions (`netlify/functions/api.ts`), dan `netlify.toml`

---

## Struktur Proyek

```text
├── netlify/
│   └── functions/
│       └── api.ts              # Handler Netlify Functions untuk Express API
├── public/
│   └── assets/                 # Aset logo & gambar statis
├── server/
│   └── apiApp.ts               # Aplikasi Express (auth, audit AI, policy, users)
├── src/
│   ├── components/
│   │   ├── AuditHistorySection.tsx
│   │   ├── AuditInputPanel.tsx
│   │   ├── AuditResultPanel.tsx
│   │   ├── ErrorBoundary.tsx
│   │   ├── LoginScreen.tsx
│   │   ├── RupiahInput.tsx
│   │   └── TeamManagementModal.tsx
│   ├── types/
│   │   └── audit.ts            # Definisi tipe TypeScript audit & user
│   ├── utils/
│   │   ├── api.ts              # Helper parsing JSON yang aman untuk API fetch
│   │   ├── formatters.ts       # Formatter Rupiah, tanggal, terbilang, & ekspor CSV
│   │   ├── pdfExport.ts        # Generator laporan PDF & voucher BPKK
│   │   └── sampleReceipts.ts   # Generator contoh struk/nota untuk uji coba
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── .env.example
├── index.html
├── netlify.toml                # Konfigurasi build, functions, dan redirect Netlify
├── package.json
├── server.ts                   # Entrypoint server Node.js (dev & production)
└── vite.config.ts
```

---

## Konfigurasi Environment Variables

Salin `.env.example` menjadi `.env` untuk dijalankan secara lokal, lalu isi variabel berikut:

```env
ADMIN_PASSCODE=
ATASAN_PASSCODE=
GEMINI_API_KEY=
SESSION_SECRET=
```

| Variabel | Keterangan |
| --- | --- |
| `GEMINI_API_KEY` | **Wajib** agar fitur analisis bukti transaksi AI berjalan. |
| `ADMIN_PASSCODE` | Passcode login akun utama `admin` (opsional jika menggunakan aktivasi akun pertama kali). |
| `ATASAN_PASSCODE` | Passcode login akun utama `atasan` (opsional jika menggunakan aktivasi akun pertama kali). |
| `SESSION_SECRET` | Secret key untuk penandatanganan token sesi HMAC-SHA256 (sangat disarankan diisi di production/Netlify). |

---

## Menjalankan Secara Lokal

1. **Instal dependensi**:
   ```bash
   npm install
   ```

2. **Jalankan mode development** (Express API + Vite middleware pada port `3000`):
   ```bash
   npm run dev
   ```
   Akses aplikasi di `http://localhost:3000`.

3. **Build & jalankan mode production**:
   ```bash
   npm run build
   npm start
   ```

4. **Pemeriksaan TypeScript**:
   ```bash
   npm run lint
   ```

---

## Deploy ke Netlify

Aplikasi ini sudah dilengkapi `netlify.toml` dan `netlify/functions/api.ts` sehingga frontend statis (`dist/`) dan endpoint backend (`/api/*`) berjalan terpadu di Netlify.

1. Hubungkan repositori ke Netlify (build command `npm run build` dan publish directory `dist` otomatis terbaca dari `netlify.toml`).
2. Tambahkan Environment Variables di **Site configuration → Environment variables**:
   - `GEMINI_API_KEY`
   - `ADMIN_PASSCODE`
   - `ATASAN_PASSCODE`
   - `SESSION_SECRET`
3. Deploy situs. Seluruh permintaan ke `/api/*` otomatis diteruskan ke `/.netlify/functions/api/:splat`.

> **Catatan Penyimpanan Serverless**: Pada environment serverless seperti Netlify Functions, penyimpanan lokal menggunakan direktori sementara (`/tmp`). Untuk penggunaan operasional jangka panjang tanpa reset data antar *cold start*, disarankan menggunakan akun `ADMIN_PASSCODE` / `ATASAN_PASSCODE` atau menghubungkan penyimpanan persisten eksternal.

---

## Catatan Keamanan

- **API Key Server-Side**: `GEMINI_API_KEY` hanya diakses di sisi server (`server/apiApp.ts`) dan tidak pernah terekspos ke bundle frontend.
- **Autentikasi & Sesi**: Token sesi ditandatangani dengan HMAC-SHA256 dan disimpan hanya di memori React (bukan `localStorage`/`sessionStorage`). Password tim di-hash menggunakan `crypto.scryptSync`.
- **Validasi Upload**: Ukuran file dibatasi maksimal 7,5 MB dan diverifikasi menggunakan *magic bytes* sebelum diproses.
- **Rate Limiting**: Endpoint login, demo, dan audit AI dilindungi *rate limiter* di sisi server.
