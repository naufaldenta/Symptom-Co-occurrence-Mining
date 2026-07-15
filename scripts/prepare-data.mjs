import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import Papa from "papaparse";

const rootDir = process.cwd();
const rawDir = path.join(rootDir, "data", "raw");
const publicDataDir = path.join(rootDir, "public", "data");

function normalizeItem(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeDisease(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function parseCsvRows(text) {
  const parsed = Papa.parse(text, {
    header: false,
    skipEmptyLines: true,
  });

  if (parsed.errors.length > 0) {
    const first = parsed.errors[0];
    throw new Error(`CSV parse error at row ${first.row}: ${first.message}`);
  }

  return parsed.data;
}

async function readCsvRows(fileName, optional = false) {
  const filePath = path.join(rawDir, fileName);
  try {
    return parseCsvRows(await readFile(filePath, "utf8"));
  } catch (error) {
    if (optional && error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

function rowsToTransactions(rows, sourceName) {
  if (!rows || rows.length < 2) {
    throw new Error(`${sourceName} must contain a header and at least one data row.`);
  }

  const headers = rows[0].map((header) => String(header ?? "").trim());
  const prognosisIndex = headers.findIndex((header) => header.toLowerCase() === "prognosis");

  if (prognosisIndex === -1) {
    throw new Error(`${sourceName} is missing the prognosis column.`);
  }

  const symptomIndexes = headers
    .map((header, index) => ({ header, index }))
    .filter(({ header, index }) => header && index !== prognosisIndex)
    .map(({ header, index }) => ({ symptom: normalizeItem(header), index }))
    .filter(({ symptom }) => symptom.length > 0);

  const transactions = [];
  const labels = [];

  for (const row of rows.slice(1)) {
    const disease = normalizeDisease(row[prognosisIndex]);
    if (!disease) {
      continue;
    }

    const symptoms = new Set();
    for (const { symptom, index } of symptomIndexes) {
      if (String(row[index] ?? "").trim() === "1") {
        symptoms.add(symptom);
      }
    }

    transactions.push([...symptoms].sort());
    labels.push(disease);
  }

  return { transactions, labels, symptoms: symptomIndexes.map(({ symptom }) => symptom) };
}

async function readDescriptions() {
  const rows = await readCsvRows("symptom_Description.csv", true);
  if (!rows) {
    return {};
  }

  return Object.fromEntries(
    rows
      .map((row) => [normalizeDisease(row[0]), String(row[1] ?? "").trim()])
      .filter(([disease, description]) => disease && description),
  );
}

async function readPrecautions() {
  const rows = await readCsvRows("symptom_precaution.csv", true);
  if (!rows) {
    return {};
  }

  return Object.fromEntries(
    rows
      .map((row) => [
        normalizeDisease(row[0]),
        row
          .slice(1)
          .map((value) => String(value ?? "").trim())
          .filter(Boolean),
      ])
      .filter(([disease, precautions]) => disease && precautions.length > 0),
  );
}

function mergeDatasets(datasets) {
  const transactions = [];
  const labels = [];
  const symptoms = new Set();

  for (const dataset of datasets) {
    transactions.push(...dataset.transactions);
    labels.push(...dataset.labels);
    for (const symptom of dataset.symptoms) {
      symptoms.add(symptom);
    }
  }

  return {
    transactions,
    labels,
    symptoms: [...symptoms].sort(),
    diseases: [...new Set(labels)].sort(),
  };
}

async function main() {
  await mkdir(publicDataDir, { recursive: true });

  const training = rowsToTransactions(await readCsvRows("Training.csv"), "Training.csv");
  const testingRows = await readCsvRows("Testing.csv", true);
  const datasets = [training];

  if (testingRows) {
    datasets.push(rowsToTransactions(testingRows, "Testing.csv"));
  }

  const merged = mergeDatasets(datasets);
  const descriptions = await readDescriptions();
  const precautions = await readPrecautions();

  const dataset = {
    meta: {
      numPatients: merged.transactions.length,
      numSymptoms: merged.symptoms.length,
      numDiseases: merged.diseases.length,
      source: "Kaushil268 Disease Prediction (Kaggle), mirrored from anujdutt9/Disease-Prediction-from-Symptoms",
      enrichmentSource: Object.keys(descriptions).length > 0 || Object.keys(precautions).length > 0
        ? "itachi9604 Disease Symptom Description Dataset, mirrored from itachi9604/healthcare-chatbot"
        : null,
      generatedAt: new Date().toISOString(),
    },
    symptoms: merged.symptoms,
    diseases: merged.diseases,
    transactions: merged.transactions,
    labels: merged.labels,
    descriptions,
    precautions,
  };

  await writeFile(
    path.join(publicDataDir, "dataset.json"),
    `${JSON.stringify(dataset, null, 2)}\n`,
    "utf8",
  );

  const sampleLines = (await readFile(path.join(rawDir, "Training.csv"), "utf8"))
    .split(/\r?\n/)
    .slice(0, 16)
    .join("\n");
  await writeFile(path.join(publicDataDir, "sample-upload.csv"), `${sampleLines}\n`, "utf8");

  console.log(
    JSON.stringify(
      {
        patients: dataset.meta.numPatients,
        symptoms: dataset.meta.numSymptoms,
        diseases: dataset.meta.numDiseases,
        descriptions: Object.keys(descriptions).length,
        precautions: Object.keys(precautions).length,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
