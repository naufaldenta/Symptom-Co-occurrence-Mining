# MedBasket: Symptom Co-occurrence Mining

MedBasket adalah aplikasi web untuk menambang pola ko-okurensi gejala dari data pasien menggunakan algoritma Apriori. Dalam analogi market basket, satu pasien diperlakukan sebagai satu keranjang dan satu gejala sebagai satu item. Hasil mining ditampilkan sebagai tabel aturan, network graph, dan symptom checker berbasis aturan.

## Rujukan Akademik

Rujukan utama proyek ini adalah Dehghani dan Yazdanparast (2023), yang menerapkan Apriori association rule mining untuk menemukan pola gejala pada pasien COVID-19. MedBasket mengadaptasi pendekatan tersebut ke dataset gejala-penyakit multi-kelas, lalu menambahkan eksplorasi interaktif melalui tabel, network graph, slider ambang, dan symptom checker.

Rujukan inti:

- Dehghani, M. & Yazdanparast, Z. (2023). "Discovering the symptom patterns of COVID-19 from recovered and deceased patients using Apriori association rule mining." *Informatics in Medicine Unlocked*, Vol. 42, Elsevier. [ScienceDirect](https://www.sciencedirect.com/science/article/pii/S2352914823001971), [arXiv PDF](https://arxiv.org/pdf/2308.06763), [arXiv](https://arxiv.org/abs/2308.06763). Paper ini menjadi pembanding metodologi karena sama-sama memakai Apriori untuk menemukan pola gejala dari data pasien.
- Ma, H. et al. (2022). "Connections between Various Disorders: Combination Pattern Mining Using Apriori Algorithm Based on Diagnosis Information from Electronic Medical Records." *Computational and Mathematical Methods in Medicine*. [PubMed Central](https://pmc.ncbi.nlm.nih.gov/articles/PMC9122731/), [PubMed](https://pubmed.ncbi.nlm.nih.gov/35601156/). Paper ini mendukung model transaksi `1 pasien = 1 transaksi` dan penggunaan threshold support, confidence, serta lift untuk menyaring aturan yang bermakna.
- de Oliveira, et al. (2024). "Using Association Rules to Obtain Sets of Prevalent Symptoms throughout the COVID-19 Pandemic..." [PubMed Central](https://pmc.ncbi.nlm.nih.gov/articles/PMC11430988/). Rujukan ini relevan untuk mode analisis pola gejala lintas penyakit dan ko-okurensi gejala.
- "Association Rule Mining for Healthcare Data Analysis" (2024). SpringerLink book chapter, DOI `10.1007/978-981-99-8853-2_8`. [Springer](https://link.springer.com/chapter/10.1007/978-981-99-8853-2_8). Rujukan metodologi untuk menjelaskan peran Apriori dan FP-Growth dalam analisis data kesehatan.
- "An Interactive Visualization Tool for Mining, Comparing Association Rules and Frequent Itemsets Across Multiple Datasets" (2026). *Machine Learning and Knowledge Extraction*, DOI `10.3390/make8070172`. [DOI](https://doi.org/10.3390/make8070172). Rujukan ini mendukung keputusan desain MedBasket sebagai dashboard eksplorasi interaktif, bukan sekadar output aturan statis.

Rujukan tambahan:

- Wang, Y. & Wang, F. (2017). "Association Rule Learning and Frequent Sequence Mining of Cancer Diagnoses in New York State." Springer LNCS, DOI `10.1007/978-3-319-67186-4_10`. [Springer](https://link.springer.com/chapter/10.1007/978-3-319-67186-4_10).
- Liu, Y. et al. (2022). "A Data Mining Algorithm for Association Rules with Chronic Disease Constraints." *Computational Intelligence and Neuroscience*. [PubMed Central](https://pmc.ncbi.nlm.nih.gov/articles/PMC9427230/).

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
