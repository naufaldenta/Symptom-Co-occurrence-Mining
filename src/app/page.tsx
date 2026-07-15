"use client";

import { Activity, Database, FileUp, ShieldAlert } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  formatNumber,
  parseUploadedCsv,
  summarizeDataset,
  titleCase,
  type MedBasketDataset,
} from "@/lib/dataset";

const CUSTOM_DATASET_KEY = "medbasket:custom-dataset";

export default function Home() {
  const [dataset, setDataset] = useState<MedBasketDataset | null>(null);
  const [uploadError, setUploadError] = useState("");
  const summary = useMemo(() => (dataset ? summarizeDataset(dataset) : null), [dataset]);

  useEffect(() => {
    fetch("/data/dataset.json")
      .then((response) => response.json())
      .then((data: MedBasketDataset) => setDataset(data))
      .catch(() => setUploadError("Dataset contoh belum bisa dimuat. Jalankan npm run prepare:data lalu muat ulang halaman."));
  }, []);

  function useSampleDataset() {
    localStorage.removeItem(CUSTOM_DATASET_KEY);
    window.location.href = "/analyze";
  }

  async function handleUpload(file: File | undefined) {
    if (!file) {
      return;
    }

    setUploadError("");

    try {
      const text = await file.text();
      const parsed = parseUploadedCsv(text);
      localStorage.setItem(CUSTOM_DATASET_KEY, JSON.stringify(parsed));
      window.location.href = "/analyze";
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "CSV tidak bisa dibaca.");
    }
  }

  return (
    <main className="min-h-screen bg-[#f6f8f7] text-slate-950">
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-10 md:px-8">
          <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div className="max-w-3xl">
              <div className="mb-4 inline-flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">
                <Activity size={16} />
                MedBasket
              </div>
              <h1 className="text-4xl font-semibold tracking-normal text-slate-950 md:text-5xl">
                Symptom Co-occurrence Mining
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600">
                Aplikasi ini memperlakukan satu pasien sebagai satu keranjang dan satu gejala sebagai satu item. Apriori mencari pola gejala yang sering muncul bersama dan aturan gejala yang berasosiasi dengan penyakit.
              </p>
            </div>
            {dataset ? (
              <div className="grid min-w-72 grid-cols-3 gap-2 text-center">
                <Metric label="Pasien" value={dataset.meta.numPatients} />
                <Metric label="Gejala" value={dataset.meta.numSymptoms} />
                <Metric label="Penyakit" value={dataset.meta.numDiseases} />
              </div>
            ) : null}
          </div>

          <MedicalDisclaimer />
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-6 px-5 py-8 md:grid-cols-[1fr_1fr] md:px-8">
        <button
          className="group rounded-lg border border-emerald-200 bg-white p-6 text-left shadow-sm transition hover:border-emerald-400 hover:shadow-md"
          onClick={useSampleDataset}
          type="button"
        >
          <span className="mb-5 inline-flex h-11 w-11 items-center justify-center rounded-md bg-emerald-700 text-white">
            <Database size={22} />
          </span>
          <h2 className="text-2xl font-semibold">Pakai Dataset Contoh</h2>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            Gunakan dataset penyakit-gejala yang sudah diproses dari sumber publik untuk langsung menjalankan mining.
          </p>
          <span className="mt-6 inline-flex text-sm font-semibold text-emerald-700 group-hover:text-emerald-800">
            Mulai analisis
          </span>
        </button>

        <label className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm transition hover:border-cyan-400 hover:shadow-md">
          <span className="mb-5 inline-flex h-11 w-11 items-center justify-center rounded-md bg-cyan-700 text-white">
            <FileUp size={22} />
          </span>
          <h2 className="text-2xl font-semibold">Unggah CSV Sendiri</h2>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            Mendukung format one-hot dengan kolom prognosis, atau format daftar dengan kolom transaksi dan item/gejala.
          </p>
          <input
            accept=".csv,text/csv"
            className="mt-6 block w-full text-sm text-slate-700 file:mr-4 file:rounded-md file:border-0 file:bg-cyan-700 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-cyan-800"
            onChange={(event) => void handleUpload(event.target.files?.[0])}
            type="file"
          />
          {uploadError ? <p className="mt-3 text-sm font-medium text-red-700">{uploadError}</p> : null}
        </label>
      </section>

      {dataset && summary ? (
        <section className="mx-auto max-w-6xl px-5 pb-12 md:px-8">
          <div className="grid gap-6 md:grid-cols-2">
            <SummaryPanel title="Gejala Tersering" items={summary.topSymptoms} total={dataset.meta.numPatients} />
            <SummaryPanel title="Penyakit Tersering" items={summary.topDiseases} total={dataset.meta.numPatients} />
          </div>
          <p className="mt-5 text-sm text-slate-500">Sumber: {dataset.meta.source}</p>
        </section>
      ) : null}
    </main>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-3">
      <div className="text-xl font-semibold text-slate-950">{formatNumber(value)}</div>
      <div className="mt-1 text-xs font-medium text-slate-500">{label}</div>
    </div>
  );
}

function MedicalDisclaimer() {
  return (
    <div className="flex gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950">
      <ShieldAlert className="mt-0.5 shrink-0" size={20} />
      <p className="text-sm leading-6">
        Alat ini menampilkan pola statistik dari data, BUKAN diagnosis medis. Jangan gunakan untuk keputusan kesehatan. Konsultasikan dengan tenaga medis profesional.
      </p>
    </div>
  );
}

function SummaryPanel({ title, items, total }: { title: string; items: Array<{ name: string; count: number }>; total: number }) {
  const maxCount = Math.max(...items.map((item) => item.count), 1);

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="text-lg font-semibold text-slate-950">{title}</h3>
      <div className="mt-5 space-y-4">
        {items.map((item) => (
          <div key={item.name}>
            <div className="mb-1 flex items-center justify-between gap-4 text-sm">
              <span className="font-medium text-slate-800">{titleCase(item.name)}</span>
              <span className="text-slate-500">{formatNumber(item.count)}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-sm bg-slate-100">
              <div
                className="h-full rounded-sm bg-emerald-600"
                style={{ width: `${Math.max((item.count / maxCount) * 100, (item.count / total) * 100)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
