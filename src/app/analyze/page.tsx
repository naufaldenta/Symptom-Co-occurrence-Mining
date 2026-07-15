"use client";

import { wrap } from "comlink";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Check,
  CircleAlert,
  Filter,
  GitBranch,
  Loader2,
  Network,
  Play,
  Search,
  ShieldAlert,
  Stethoscope,
  Table2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { ComponentType, ReactNode } from "react";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import {
  apriori,
  displayItem,
  isDiseaseItem,
  withDiseaseItems,
  type AprioriParams,
  type AprioriResult,
  type AssociationRule,
} from "@/lib/apriori";
import {
  formatMetric,
  formatNumber,
  formatPercent,
  itemLabel,
  titleCase,
  type MedBasketDataset,
} from "@/lib/dataset";
import type { AprioriWorkerApi } from "@/workers/apriori.worker";
import type { ForceGraphProps, LinkObject, NodeObject } from "react-force-graph-2d";

const ForceGraph2D = dynamic(() => import("react-force-graph-2d"), { ssr: false }) as ComponentType<
  ForceGraphProps<GraphNode, GraphLink>
>;
const CUSTOM_DATASET_KEY = "medbasket:custom-dataset";
const CHECKER_ACK_KEY = "medbasket:checker-ack";

type Mode = "symptom" | "disease";
type Tab = "table" | "graph" | "checker";

interface MiningState {
  symptomResult: AprioriResult | null;
  diseaseResult: AprioriResult | null;
}

interface GraphNode {
  id: string;
  name: string;
  kind: "symptom" | "disease";
  val: number;
  color: string;
}

interface GraphLink {
  source: string;
  target: string;
  value: number;
  confidence: number;
  lift: number;
}

export default function AnalyzePage() {
  const [dataset, setDataset] = useState<MedBasketDataset | null>(() => {
    if (typeof window === "undefined") {
      return null;
    }

    const customDataset = localStorage.getItem(CUSTOM_DATASET_KEY);
    return customDataset ? (JSON.parse(customDataset) as MedBasketDataset) : null;
  });
  const [mode, setMode] = useState<Mode>("disease");
  const [tab, setTab] = useState<Tab>("table");
  const [minSupport, setMinSupport] = useState(0.02);
  const [minConfidence, setMinConfidence] = useState(0.6);
  const [maxLen, setMaxLen] = useState(3);
  const [minGraphLift, setMinGraphLift] = useState(1.1);
  const [mining, setMining] = useState<MiningState>({ symptomResult: null, diseaseResult: null });
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (dataset) {
      return;
    }

    fetch("/data/dataset.json")
      .then((response) => response.json())
      .then((data: MedBasketDataset) => setDataset(data))
      .catch(() => setError("Dataset belum bisa dimuat. Kembali ke beranda atau jalankan ulang pipeline data."));
  }, [dataset]);

  const activeResult = mode === "disease" ? mining.diseaseResult : mining.symptomResult;
  const visibleRules = useMemo(
    () => {
      const activeRules = activeResult?.rules ?? [];
      return mode === "disease"
        ? activeRules.filter(
            (rule) =>
              rule.consequent.length === 1 &&
              isDiseaseItem(rule.consequent[0]) &&
              rule.antecedent.every((item) => !isDiseaseItem(item)),
          )
        : activeRules;
    },
    [activeResult, mode],
  );

  async function runMining() {
    if (!dataset) {
      return;
    }

    setIsRunning(true);
    setError("");
    const params: AprioriParams = { minSupport, minConfidence, maxLen };

    try {
      const worker = new Worker(new URL("../../workers/apriori.worker.ts", import.meta.url), { type: "module" });
      const api = wrap<AprioriWorkerApi>(worker);
      const symptomResult = await api.run(dataset.transactions, params);
      const diseaseResultRaw = await api.run(withDiseaseItems(dataset.transactions, dataset.labels), params);
      worker.terminate();

      const diseaseResult: AprioriResult = {
        ...diseaseResultRaw,
        rules: diseaseResultRaw.rules.filter(
          (rule) =>
            rule.consequent.length === 1 &&
            isDiseaseItem(rule.consequent[0]) &&
            rule.antecedent.every((item) => !isDiseaseItem(item)),
        ),
      };

      setMining({ symptomResult, diseaseResult });
    } catch {
      const fallbackSymptom = apriori(dataset.transactions, params);
      const fallbackDiseaseRaw = apriori(withDiseaseItems(dataset.transactions, dataset.labels), params);
      setMining({
        symptomResult: fallbackSymptom,
        diseaseResult: {
          ...fallbackDiseaseRaw,
          rules: fallbackDiseaseRaw.rules.filter(
            (rule) =>
              rule.consequent.length === 1 &&
              isDiseaseItem(rule.consequent[0]) &&
              rule.antecedent.every((item) => !isDiseaseItem(item)),
          ),
        },
      });
      setError("Worker tidak tersedia, jadi mining dijalankan sebagai fallback di thread utama.");
    } finally {
      setIsRunning(false);
    }
  }

  if (!dataset) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f6f8f7] px-5 text-slate-950">
        <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-5 py-4 shadow-sm">
          <Loader2 className="animate-spin text-emerald-700" size={20} />
          <span className="text-sm font-medium">Memuat dataset...</span>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f6f8f7] text-slate-950">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-5 md:px-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <Link className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-slate-950" href="/">
                <ArrowLeft size={16} />
                Beranda
              </Link>
              <h1 className="flex items-center gap-3 text-3xl font-semibold">
                <Activity className="text-emerald-700" size={28} />
                Analisis MedBasket
              </h1>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <Metric label="Pasien" value={dataset.meta.numPatients} />
              <Metric label="Gejala" value={dataset.meta.numSymptoms} />
              <Metric label="Penyakit" value={dataset.meta.numDiseases} />
            </div>
          </div>
          <MedicalDisclaimer compact />
        </div>
      </header>

      <section className="mx-auto grid max-w-7xl gap-6 px-5 py-6 md:grid-cols-[320px_1fr] md:px-8">
        <aside className="space-y-5">
          <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold">Konfigurasi Mining</h2>
            <div className="mt-5 space-y-5">
              <RangeControl
                help="Support tinggi menghasilkan aturan lebih sedikit; support rendah bisa membuat aturan membeludak."
                label="Minimum Support"
                max={0.5}
                min={0.01}
                onChange={setMinSupport}
                step={0.005}
                value={minSupport}
                valueLabel={formatPercent(minSupport)}
              />
              <RangeControl
                help="Confidence mengukur seberapa sering konsekuen muncul saat anteseden muncul."
                label="Minimum Confidence"
                max={1}
                min={0.1}
                onChange={setMinConfidence}
                step={0.05}
                value={minConfidence}
                valueLabel={formatPercent(minConfidence)}
              />
              <RangeControl
                help="Itemset lebih panjang menangkap pola lebih kaya, tetapi komputasinya lebih berat."
                label="Max Panjang Itemset"
                max={4}
                min={2}
                onChange={(value) => setMaxLen(Math.round(value))}
                step={1}
                value={maxLen}
                valueLabel={`${maxLen}`}
              />
            </div>

            <div className="mt-6 grid grid-cols-2 rounded-md border border-slate-200 bg-slate-50 p-1">
              <ModeButton active={mode === "symptom"} icon={<GitBranch size={16} />} label="Gejala" onClick={() => setMode("symptom")} />
              <ModeButton active={mode === "disease"} icon={<Stethoscope size={16} />} label="Penyakit" onClick={() => setMode("disease")} />
            </div>

            <button
              className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-emerald-700 px-4 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-400"
              disabled={isRunning}
              onClick={() => void runMining()}
              type="button"
            >
              {isRunning ? <Loader2 className="animate-spin" size={18} /> : <Play size={18} />}
              Jalankan Mining
            </button>

            {error ? (
              <div className="mt-4 flex gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                <CircleAlert className="mt-0.5 shrink-0" size={16} />
                {error}
              </div>
            ) : null}
          </div>

          <StatsPanel result={activeResult} ruleCount={visibleRules.length} />
        </aside>

        <section className="min-w-0">
          <div className="mb-4 flex flex-wrap gap-2">
            <TabButton active={tab === "table"} icon={<Table2 size={16} />} label="Tabel Aturan" onClick={() => setTab("table")} />
            <TabButton active={tab === "graph"} icon={<Network size={16} />} label="Network Graph" onClick={() => setTab("graph")} />
            <TabButton active={tab === "checker"} icon={<Stethoscope size={16} />} label="Symptom Checker" onClick={() => setTab("checker")} />
          </div>

          {tab === "table" ? <RulesTable rules={visibleRules} /> : null}
          {tab === "graph" ? (
            <GraphPanel minLift={minGraphLift} onMinLiftChange={setMinGraphLift} rules={visibleRules} />
          ) : null}
          {tab === "checker" ? (
            <SymptomChecker dataset={dataset} diseaseRules={mining.diseaseResult?.rules ?? []} symptomRules={mining.symptomResult?.rules ?? []} />
          ) : null}
        </section>
      </section>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-2">
      <div className="text-lg font-semibold">{formatNumber(value)}</div>
      <div className="text-xs font-medium text-slate-500">{label}</div>
    </div>
  );
}

function MedicalDisclaimer({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`flex gap-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-950 ${compact ? "p-3" : "p-4"}`}>
      <ShieldAlert className="mt-0.5 shrink-0" size={18} />
      <p className="text-sm leading-6">
        Alat ini menampilkan pola statistik dari data, BUKAN diagnosis medis. Jangan gunakan untuk keputusan kesehatan. Konsultasikan dengan tenaga medis profesional. Asosiasi bukan kausalitas.
      </p>
    </div>
  );
}

function RangeControl({
  help,
  label,
  max,
  min,
  onChange,
  step,
  value,
  valueLabel,
}: {
  help: string;
  label: string;
  max: number;
  min: number;
  onChange: (value: number) => void;
  step: number;
  value: number;
  valueLabel: string;
}) {
  return (
    <label className="block">
      <span className="mb-2 flex items-center justify-between gap-3 text-sm font-semibold">
        {label}
        <span className="rounded-sm bg-slate-100 px-2 py-1 text-xs text-slate-700">{valueLabel}</span>
      </span>
      <input
        className="w-full accent-emerald-700"
        max={max}
        min={min}
        onChange={(event) => onChange(Number(event.target.value))}
        step={step}
        type="range"
        value={value}
      />
      <span className="mt-1 block text-xs leading-5 text-slate-500">{help}</span>
    </label>
  );
}

function ModeButton({ active, icon, label, onClick }: { active: boolean; icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      className={`inline-flex h-9 items-center justify-center gap-2 rounded-sm text-sm font-semibold transition ${
        active ? "bg-white text-emerald-800 shadow-sm" : "text-slate-600 hover:text-slate-950"
      }`}
      onClick={onClick}
      type="button"
    >
      {icon}
      {label}
    </button>
  );
}

function TabButton({ active, icon, label, onClick }: { active: boolean; icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      className={`inline-flex h-10 items-center gap-2 rounded-md border px-4 text-sm font-semibold transition ${
        active
          ? "border-emerald-700 bg-emerald-700 text-white"
          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:text-slate-950"
      }`}
      onClick={onClick}
      type="button"
    >
      {icon}
      {label}
    </button>
  );
}

function StatsPanel({ result, ruleCount }: { result: AprioriResult | null; ruleCount: number }) {
  if (!result) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-5 text-sm text-slate-600 shadow-sm">
        Jalankan mining untuk melihat statistik proses dan aturan yang ditemukan.
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold">Statistik</h2>
      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <Stat label="Transaksi" value={formatNumber(result.stats.numTransactions)} />
        <Stat label="Item" value={formatNumber(result.stats.numItems)} />
        <Stat label="Itemset" value={formatNumber(result.frequentItemsets.length)} />
        <Stat label="Aturan" value={formatNumber(ruleCount)} />
        <Stat label="Pass" value={formatNumber(result.stats.passes)} />
        <Stat label="Waktu" value={`${formatMetric(result.stats.msElapsed)} ms`} />
      </dl>
      {result.stats.warnings?.map((warning) => (
        <p className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950" key={warning}>
          {warning}
        </p>
      ))}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-slate-50 p-3">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-1 font-semibold text-slate-950">{value}</dd>
    </div>
  );
}

function RulesTable({ rules }: { rules: AssociationRule[] }) {
  const [sorting, setSorting] = useState<SortingState>([{ id: "lift", desc: true }]);
  const [globalFilter, setGlobalFilter] = useState("");
  const [selectedRule, setSelectedRule] = useState<AssociationRule | null>(null);
  const columns = useMemo<ColumnDef<AssociationRule>[]>(
    () => [
      {
        accessorFn: (rule) => rule.antecedent.map(itemLabel).join(", "),
        id: "antecedent",
        header: "Jika (X)",
      },
      {
        accessorFn: (rule) => rule.consequent.map(itemLabel).join(", "),
        id: "consequent",
        header: "Maka (Y)",
      },
      {
        accessorKey: "support",
        cell: ({ getValue }) => formatPercent(getValue<number>()),
        header: "Support",
      },
      {
        accessorKey: "confidence",
        cell: ({ getValue }) => formatPercent(getValue<number>()),
        header: "Confidence",
      },
      {
        accessorKey: "lift",
        cell: ({ getValue }) => <LiftBadge value={getValue<number>()} />,
        header: "Lift",
      },
      {
        accessorKey: "leverage",
        cell: ({ getValue }) => formatMetric(getValue<number>() ?? 0),
        header: "Leverage",
      },
      {
        accessorKey: "conviction",
        cell: ({ getValue }) => formatMetric(getValue<number>() ?? 0),
        header: "Conviction",
      },
    ],
    [],
  );
  const table = useReactTable({
    columns,
    data: rules,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    globalFilterFn: "includesString",
    onGlobalFilterChange: setGlobalFilter,
    onSortingChange: setSorting,
    state: { globalFilter, sorting },
  });

  return (
    <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-200 p-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-lg font-semibold">Tabel Aturan</h2>
          <p className="mt-1 text-sm text-slate-500">{formatNumber(rules.length)} aturan memenuhi ambang saat ini.</p>
        </div>
        <label className="relative block md:w-80">
          <Search className="pointer-events-none absolute left-3 top-2.5 text-slate-400" size={17} />
          <input
            className="h-10 w-full rounded-md border border-slate-200 bg-white pl-10 pr-3 text-sm outline-none focus:border-emerald-600"
            onChange={(event) => setGlobalFilter(event.target.value)}
            placeholder="Cari gejala atau penyakit"
            value={globalFilter}
          />
        </label>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] border-collapse text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-normal text-slate-500">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <th className="border-b border-slate-200 px-4 py-3" key={header.id}>
                    <button
                      className="inline-flex items-center gap-2 font-semibold"
                      onClick={header.column.getToggleSortingHandler()}
                      type="button"
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      <Filter size={13} />
                    </button>
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr
                className="cursor-pointer border-b border-slate-100 hover:bg-emerald-50"
                key={row.id}
                onClick={() => setSelectedRule(row.original)}
              >
                {row.getVisibleCells().map((cell) => (
                  <td className="px-4 py-3 align-top" key={cell.id}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
        <div className="text-sm text-slate-500">
          Halaman {table.getState().pagination.pageIndex + 1} dari {Math.max(table.getPageCount(), 1)}
        </div>
        <div className="flex gap-2">
          <button className="rounded-md border border-slate-200 px-3 py-2 text-sm font-semibold disabled:opacity-50" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()} type="button">
            Sebelumnya
          </button>
          <button className="rounded-md border border-slate-200 px-3 py-2 text-sm font-semibold disabled:opacity-50" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()} type="button">
            Berikutnya
          </button>
        </div>
      </div>

      {selectedRule ? <RuleDetail onClose={() => setSelectedRule(null)} rule={selectedRule} /> : null}
    </div>
  );
}

function LiftBadge({ value }: { value: number }) {
  const tone = value >= 2 ? "bg-emerald-100 text-emerald-800" : value >= 1 ? "bg-cyan-100 text-cyan-800" : "bg-slate-100 text-slate-700";
  return <span className={`inline-flex rounded-sm px-2 py-1 text-xs font-semibold ${tone}`}>{formatMetric(value)}x</span>;
}

function RuleDetail({ onClose, rule }: { onClose: () => void; rule: AssociationRule }) {
  return (
    <div className="border-t border-slate-200 bg-slate-50 p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold">Interpretasi Aturan</h3>
          <p className="mt-2 text-sm leading-6 text-slate-700">
            Jika pasien memiliki {rule.antecedent.map(itemLabel).join(", ")}, maka pola data menunjukkan asosiasi dengan {rule.consequent.map(itemLabel).join(", ")}. Dari semua pasien dengan X, {formatPercent(rule.confidence)} juga menunjukkan Y. Asosiasi ini {formatMetric(rule.lift)}x lebih kuat dibanding kebetulan independen.
          </p>
          <p className="mt-2 text-sm font-medium text-amber-800">Asosiasi bukan kausalitas dan bukan diagnosis medis.</p>
        </div>
        <button className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-semibold" onClick={onClose} type="button">
          Tutup
        </button>
      </div>
    </div>
  );
}

function GraphPanel({ minLift, onMinLiftChange, rules }: { minLift: number; onMinLiftChange: (value: number) => void; rules: AssociationRule[] }) {
  const graphData = useMemo(() => buildGraph(rules, minLift), [rules, minLift]);

  return (
    <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-4 border-b border-slate-200 p-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-lg font-semibold">Network Graph</h2>
          <p className="mt-1 text-sm text-slate-500">Node adalah gejala/penyakit, edge adalah aturan dengan lift sesuai ambang.</p>
        </div>
        <RangeControl
          help="Naikkan ambang untuk menyaring edge lemah."
          label="Ambang Lift"
          max={4}
          min={0.5}
          onChange={onMinLiftChange}
          step={0.1}
          value={minLift}
          valueLabel={`${formatMetric(minLift)}x`}
        />
      </div>
      <div className="h-[560px] w-full overflow-hidden">
        <ForceGraph2D
          graphData={graphData}
          height={560}
          linkColor={() => "rgba(15, 118, 110, 0.35)"}
          linkDirectionalParticles={1}
          linkDirectionalParticleWidth={(link: LinkObject<GraphNode, GraphLink>) => Math.min(4, Math.max(1, (link.confidence ?? 0.5) * 3))}
          linkWidth={(link: LinkObject<GraphNode, GraphLink>) => Math.min(5, Math.max(1, link.lift ?? 1))}
          nodeColor={(node: NodeObject<GraphNode>) => node.color ?? "#059669"}
          nodeLabel={(node: NodeObject<GraphNode>) => node.name ?? ""}
          nodeRelSize={5}
        />
      </div>
      <div className="flex gap-4 border-t border-slate-200 p-4 text-sm text-slate-600">
        <span className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded-sm bg-emerald-600" /> Gejala</span>
        <span className="inline-flex items-center gap-2"><span className="h-3 w-3 rounded-sm bg-cyan-700" /> Penyakit</span>
      </div>
    </div>
  );
}

function buildGraph(rules: AssociationRule[], minLift: number) {
  const nodes = new Map<string, GraphNode>();
  const links: GraphLink[] = [];

  for (const rule of rules.filter((candidate) => candidate.lift >= minLift).slice(0, 120)) {
    const source = rule.antecedent.map(displayItem).join(" + ");
    const target = rule.consequent.map(displayItem).join(" + ");

    for (const item of [...rule.antecedent, ...rule.consequent]) {
      if (!nodes.has(item)) {
        const disease = isDiseaseItem(item);
        nodes.set(item, {
          id: item,
          name: itemLabel(item),
          kind: disease ? "disease" : "symptom",
          val: disease ? 6 : 4,
          color: disease ? "#0e7490" : "#059669",
        });
      }
    }

    links.push({
      source,
      target,
      value: rule.confidence,
      confidence: rule.confidence,
      lift: rule.lift,
    });

    if (!nodes.has(source)) {
      nodes.set(source, { id: source, name: source, kind: "symptom", val: 5, color: "#047857" });
    }
    if (!nodes.has(target)) {
      const disease = rule.consequent.some(isDiseaseItem);
      nodes.set(target, { id: target, name: target, kind: disease ? "disease" : "symptom", val: disease ? 7 : 5, color: disease ? "#0e7490" : "#059669" });
    }
  }

  return { nodes: [...nodes.values()], links };
}

function SymptomChecker({
  dataset,
  diseaseRules,
  symptomRules,
}: {
  dataset: MedBasketDataset;
  diseaseRules: AssociationRule[];
  symptomRules: AssociationRule[];
}) {
  const [acknowledged, setAcknowledged] = useState(() => {
    if (typeof window === "undefined") {
      return true;
    }

    return localStorage.getItem(CHECKER_ACK_KEY) === "yes";
  });
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const visibleSymptoms = dataset.symptoms
    .filter((symptom) => titleCase(symptom).toLowerCase().includes(query.toLowerCase()))
    .slice(0, 40);
  const selectedList = [...selected];
  const symptomSuggestions = rankSuggestions(symptomRules, selectedList, false);
  const diseaseSuggestions = rankSuggestions(diseaseRules, selectedList, true);

  function toggleSymptom(symptom: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(symptom)) {
        next.delete(symptom);
      } else {
        next.add(symptom);
      }
      return next;
    });
  }

  function acceptDisclaimer() {
    localStorage.setItem(CHECKER_ACK_KEY, "yes");
    setAcknowledged(true);
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 p-4">
        <h2 className="text-lg font-semibold">Symptom Checker Berbasis Aturan</h2>
        <p className="mt-1 text-sm text-slate-500">Pilih gejala untuk melihat gejala penyerta dan penyakit yang berasosiasi secara statistik.</p>
      </div>
      <div className="grid gap-6 p-4 lg:grid-cols-[360px_1fr]">
        <div>
          <MedicalDisclaimer />
          <label className="relative mt-4 block">
            <Search className="pointer-events-none absolute left-3 top-2.5 text-slate-400" size={17} />
            <input
              className="h-10 w-full rounded-md border border-slate-200 pl-10 pr-3 text-sm outline-none focus:border-emerald-600"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari gejala"
              value={query}
            />
          </label>
          <div className="mt-4 max-h-[460px] space-y-2 overflow-auto pr-2">
            {visibleSymptoms.map((symptom) => (
              <button
                className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-sm transition ${
                  selected.has(symptom) ? "border-emerald-600 bg-emerald-50 text-emerald-900" : "border-slate-200 hover:border-slate-300"
                }`}
                key={symptom}
                onClick={() => toggleSymptom(symptom)}
                type="button"
              >
                {titleCase(symptom)}
                {selected.has(symptom) ? <Check size={16} /> : null}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-6">
          <SuggestionPanel
            emptyText="Jalankan mining dan pilih gejala untuk melihat gejala lain yang sering menyertai."
            items={symptomSuggestions}
            title="Gejala yang Sering Menyertai"
          />
          <SuggestionPanel
            dataset={dataset}
            emptyText="Jalankan mining mode penyakit dan pilih gejala untuk melihat asosiasi penyakit."
            items={diseaseSuggestions}
            title="Penyakit yang Berasosiasi"
          />
        </div>
      </div>
      {!acknowledged ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-5">
          <div className="max-w-lg rounded-lg bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <ShieldAlert className="shrink-0 text-amber-700" size={24} />
              <div>
                <h3 className="text-lg font-semibold">Konfirmasi Etika Medis</h3>
                <p className="mt-2 text-sm leading-6 text-slate-700">
                  Fitur ini bukan alat diagnosis. Hasilnya hanya pola statistik dari dataset dan tidak boleh dipakai untuk keputusan kesehatan.
                </p>
              </div>
            </div>
            <button className="mt-5 inline-flex h-10 w-full items-center justify-center rounded-md bg-emerald-700 text-sm font-semibold text-white" onClick={acceptDisclaimer} type="button">
              Saya mengerti
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function rankSuggestions(rules: AssociationRule[], selected: string[], diseaseOnly: boolean) {
  if (selected.length === 0) {
    return [];
  }

  const selectedSet = new Set(selected);
  return rules
    .filter((rule) => rule.antecedent.some((item) => selectedSet.has(item)))
    .filter((rule) => (diseaseOnly ? rule.consequent.some(isDiseaseItem) : rule.consequent.every((item) => !isDiseaseItem(item) && !selectedSet.has(item))))
    .sort((left, right) => right.confidence - left.confidence || right.lift - left.lift)
    .slice(0, 8);
}

function SuggestionPanel({
  dataset,
  emptyText,
  items,
  title,
}: {
  dataset?: MedBasketDataset;
  emptyText: string;
  items: AssociationRule[];
  title: string;
}) {
  return (
    <div className="rounded-lg border border-slate-200 p-4">
      <h3 className="font-semibold">{title}</h3>
      {items.length === 0 ? <p className="mt-3 text-sm text-slate-500">{emptyText}</p> : null}
      <div className="mt-4 space-y-3">
        {items.map((rule) => {
          const label = rule.consequent.map(itemLabel).join(", ");
          const disease = rule.consequent.find(isDiseaseItem);
          const diseaseName = disease ? displayItem(disease) : "";
          return (
            <div className="rounded-md bg-slate-50 p-3" key={`${rule.antecedent.join("|")}=>${rule.consequent.join("|")}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-950">{label}</span>
                <span className="text-sm text-slate-500">
                  {formatPercent(rule.confidence)} · lift {formatMetric(rule.lift)}x
                </span>
              </div>
              {diseaseName && dataset?.descriptions[diseaseName] ? (
                <p className="mt-2 text-sm leading-6 text-slate-600">{dataset.descriptions[diseaseName]}</p>
              ) : null}
              {diseaseName && dataset?.precautions[diseaseName]?.length ? (
                <p className="mt-2 text-sm text-slate-600">Saran pencegahan data: {dataset.precautions[diseaseName].join(", ")}.</p>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
