import Papa from "papaparse";

export interface DatasetMeta {
  numPatients: number;
  numSymptoms: number;
  numDiseases: number;
  source: string;
  enrichmentSource?: string | null;
  generatedAt?: string;
}

export interface MedBasketDataset {
  meta: DatasetMeta;
  symptoms: string[];
  diseases: string[];
  transactions: string[][];
  labels: string[];
  descriptions: Record<string, string>;
  precautions: Record<string, string[]>;
}

export interface CountItem {
  name: string;
  count: number;
}

export interface DatasetSummary {
  topSymptoms: CountItem[];
  topDiseases: CountItem[];
}

const numberFormatter = new Intl.NumberFormat("id-ID");
const percentFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 1,
});
const metricFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 2,
});

export function formatNumber(value: number) {
  return numberFormatter.format(value);
}

export function formatPercent(value: number) {
  return `${percentFormatter.format(value * 100)}%`;
}

export function formatMetric(value: number) {
  if (!Number.isFinite(value)) {
    return "tak hingga";
  }
  return metricFormatter.format(value);
}

export function normalizeSymptom(value: string) {
  return value
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function titleCase(value: string) {
  return value
    .split(" ")
    .map((part) => (part ? `${part[0].toUpperCase()}${part.slice(1)}` : part))
    .join(" ");
}

export function itemLabel(item: string) {
  return item.startsWith("DISEASE::") ? item.slice("DISEASE::".length) : titleCase(item);
}

export function summarizeDataset(dataset: MedBasketDataset): DatasetSummary {
  const symptomCounts = new Map<string, number>();
  const diseaseCounts = new Map<string, number>();

  for (const transaction of dataset.transactions) {
    for (const symptom of transaction) {
      symptomCounts.set(symptom, (symptomCounts.get(symptom) ?? 0) + 1);
    }
  }

  for (const label of dataset.labels) {
    diseaseCounts.set(label, (diseaseCounts.get(label) ?? 0) + 1);
  }

  return {
    topSymptoms: topCounts(symptomCounts),
    topDiseases: topCounts(diseaseCounts),
  };
}

function topCounts(counts: Map<string, number>) {
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name))
    .slice(0, 5);
}

function parseRows(text: string) {
  const parsed = Papa.parse<string[]>(text, {
    header: false,
    skipEmptyLines: true,
  });

  if (parsed.errors.length > 0) {
    throw new Error(parsed.errors[0].message);
  }

  return parsed.data;
}

function uniqueSorted(values: string[]) {
  return [...new Set(values.filter(Boolean))].sort();
}

export function parseUploadedCsv(text: string): MedBasketDataset {
  const rows = parseRows(text);
  if (rows.length < 2) {
    throw new Error("CSV harus memiliki header dan minimal satu baris data.");
  }

  const headers = rows[0].map((header) => header.trim());
  const normalizedHeaders = headers.map((header) => normalizeSymptom(header));
  const prognosisIndex = normalizedHeaders.findIndex((header) =>
    ["prognosis", "diagnosis", "disease", "penyakit"].includes(header),
  );

  if (prognosisIndex >= 0) {
    return parseOneHotRows(headers, rows.slice(1), prognosisIndex);
  }

  const transactionIndex = normalizedHeaders.findIndex((header) =>
    ["transaction", "transaction id", "patient", "patient id", "id pasien", "pasien"].includes(header),
  );
  const itemIndex = normalizedHeaders.findIndex((header) =>
    ["item", "symptom", "gejala"].includes(header),
  );

  if (transactionIndex >= 0 && itemIndex >= 0) {
    const diseaseIndex = normalizedHeaders.findIndex((header) =>
      ["label", "disease", "penyakit", "diagnosis"].includes(header),
    );
    return parseListRows(rows.slice(1), transactionIndex, itemIndex, diseaseIndex);
  }

  throw new Error("Format CSV belum dikenali. Gunakan one-hot dengan kolom prognosis, atau kolom transaksi dan item/gejala.");
}

function parseOneHotRows(headers: string[], rows: string[][], prognosisIndex: number): MedBasketDataset {
  const symptomIndexes = headers
    .map((header, index) => ({ symptom: normalizeSymptom(header), index }))
    .filter(({ symptom, index }) => symptom && index !== prognosisIndex);
  const transactions: string[][] = [];
  const labels: string[] = [];

  for (const row of rows) {
    const label = row[prognosisIndex]?.trim() || "Tidak diketahui";
    const symptoms = new Set<string>();

    for (const { symptom, index } of symptomIndexes) {
      if (String(row[index] ?? "").trim() === "1") {
        symptoms.add(symptom);
      }
    }

    transactions.push([...symptoms].sort());
    labels.push(label);
  }

  return createDataset("CSV unggahan pengguna (format one-hot)", transactions, labels);
}

function parseListRows(rows: string[][], transactionIndex: number, itemIndex: number, diseaseIndex: number) {
  const grouped = new Map<string, { symptoms: Set<string>; label: string }>();

  for (const row of rows) {
    const id = row[transactionIndex]?.trim();
    const symptom = normalizeSymptom(row[itemIndex] ?? "");
    if (!id || !symptom) {
      continue;
    }

    const current = grouped.get(id) ?? {
      symptoms: new Set<string>(),
      label: "Tidak diketahui",
    };
    current.symptoms.add(symptom);

    if (diseaseIndex >= 0 && row[diseaseIndex]?.trim()) {
      current.label = row[diseaseIndex].trim();
    }

    grouped.set(id, current);
  }

  const transactions = [...grouped.values()].map((entry) => [...entry.symptoms].sort());
  const labels = [...grouped.values()].map((entry) => entry.label);
  return createDataset("CSV unggahan pengguna (format transaksi-item)", transactions, labels);
}

function createDataset(source: string, transactions: string[][], labels: string[]): MedBasketDataset {
  const symptoms = uniqueSorted(transactions.flat());
  const diseases = uniqueSorted(labels);

  return {
    meta: {
      numPatients: transactions.length,
      numSymptoms: symptoms.length,
      numDiseases: diseases.length,
      source,
    },
    symptoms,
    diseases,
    transactions,
    labels,
    descriptions: {},
    precautions: {},
  };
}
