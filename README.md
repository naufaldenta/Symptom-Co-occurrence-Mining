# MedBasket: Symptom Co-occurrence Mining

MedBasket adalah aplikasi web untuk menambang pola ko-okurensi gejala dari data pasien menggunakan algoritma Apriori. Dalam analogi market basket, satu pasien diperlakukan sebagai satu keranjang dan satu gejala sebagai satu item. Hasil mining ditampilkan sebagai tabel aturan, network graph, dan symptom checker berbasis aturan.

## Latar Belakang

Sebagian besar proyek data mining kesehatan mahasiswa berfokus pada klasifikasi dan skor akurasi. MedBasket mengambil pendekatan association rule mining agar output-nya lebih mudah diinterpretasi manusia:

- Pola yang dicari berupa gejala yang sering muncul bersama.
- Penyakit diperlakukan sebagai item khusus agar aturan seperti `{demam, nyeri sendi} -> Dengue` dapat dianalisis.
- Hasil aturan dipakai lagi untuk fitur interaktif, bukan hanya ditampilkan sebagai tabel statis.

## Algoritma Apriori

Apriori mencari frequent itemsets secara level-wise. Prinsip anti-monoton digunakan untuk pruning: jika sebuah itemset tidak frequent, semua superset-nya pasti tidak frequent.

Rumus utama:

- `support(X) = jumlah transaksi mengandung X / total transaksi`
- `confidence(X -> Y) = support(X union Y) / support(X)`
- `lift(X -> Y) = confidence(X -> Y) / support(Y)`

Contoh: jika 60 dari 100 pasien memiliki `demam + batuk`, dan 80 pasien memiliki `demam`, maka confidence `demam -> batuk` adalah `60/80 = 75%`. Jika support `batuk` adalah `50%`, maka lift-nya `0,75 / 0,50 = 1,5x`.

## Dataset

Dataset utama:

- Kaushil268, "Disease Prediction Using Machine Learning" di Kaggle.
- Mirror yang digunakan: `anujdutt9/Disease-Prediction-from-Symptoms`.
- File: `Training.csv` dan `Testing.csv`.
- Bentuk data: one-hot gejala, kolom target `prognosis`.

Dataset pelengkap:

- itachi9604, "Disease Symptom Description Dataset" di Kaggle.
- Mirror yang digunakan: `itachi9604/healthcare-chatbot/MasterData`.
- File: `symptom_Description.csv` dan `symptom_precaution.csv`.

Reproduksi preprocessing:

```bash
npm install
npm run prepare:data
```

Output preprocessing ada di `public/data/dataset.json`. Dataset hasil proses berisi 4.962 pasien, 131 gejala unik setelah deduplikasi nama kolom, dan 41 penyakit.

## Arsitektur

```mermaid
flowchart LR
  A["CSV mentah"] --> B["scripts/prepare-data.mjs"]
  B --> C["public/data/dataset.json"]
  C --> D["Next.js App Router"]
  D --> E["Web Worker Apriori"]
  E --> F["Tabel aturan"]
  E --> G["Network graph"]
  E --> H["Symptom checker"]
```

Komponen teknis:

- Next.js App Router + TypeScript.
- Tailwind CSS untuk tampilan.
- Papa Parse untuk parsing CSV.
- Apriori murni di `src/lib/apriori.ts`.
- Comlink + Web Worker di `src/workers/apriori.worker.ts`.
- TanStack Table untuk tabel aturan.
- react-force-graph-2d untuk graf.
- Vitest untuk unit test support, confidence, dan lift.

## Menjalankan Lokal

```bash
npm install
npm run prepare:data
npm run dev
```

Buka `http://localhost:3000`.

Perintah verifikasi:

```bash
npm run test
npm run lint
npm run build
```

## Deploy Vercel

Tidak ada environment variable khusus. Deploy bisa dilakukan dengan mengimpor repo ke Vercel, lalu memakai pengaturan default Next.js. Semua data dipakai dari `public/data/dataset.json`, sehingga aplikasi tidak membutuhkan backend.

## Keterbatasan dan Etika

- Aplikasi ini bukan alat diagnosis medis.
- Association rule mining menemukan asosiasi statistik, bukan hubungan sebab-akibat.
- Dataset bersifat publik, kecil, dan cenderung seimbang/sintetis, sehingga pola bisa terlihat terlalu rapi dibanding data klinis nyata.
- Bias dataset dapat memengaruhi pola yang muncul.
- Gunakan hasil hanya untuk eksplorasi akademik dan konsultasikan keputusan kesehatan kepada tenaga medis profesional.

## Ide Pengembangan

- Menambahkan FP-Growth sebagai pembanding performa.
- Menggunakan dataset pasien sintetis yang lebih realistis seperti Synthea.
- Menambahkan export hasil aturan ke CSV.
- Menambahkan metrik evaluasi tambahan seperti chi-square atau conviction threshold.
