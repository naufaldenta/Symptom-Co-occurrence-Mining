# Decisions

## 2026-07-14

- Project scaffolded with `create-next-app@latest` after checking the official Next.js installation and CLI documentation. The created app uses Next.js 16.2.10, React 19.2.4, TypeScript, ESLint, Tailwind CSS, App Router, `src/`, npm, and the `@/*` import alias.
- Node.js v24.14.1 and npm 11.12.1 are available locally. Next.js documentation requires Node.js 20.9 or newer, so the environment satisfies the requirement.
- Additional packages were checked through official/package metadata before installation:
  - `papaparse` 5.5.4 for CSV parsing.
  - `comlink` 4.4.2 for Web Worker RPC.
  - `@tanstack/react-table` 8.21.3 for interactive rules tables.
  - `react-force-graph-2d` 1.29.1 for the 2D network graph.
  - `lucide-react` 1.24.0 for UI icons.
  - `vitest` 4.1.10 for deterministic unit tests.
- Apriori will run client-side in a Web Worker. The app should remain deployable to Vercel without a backend service.
- Main dataset downloaded from the `anujdutt9/Disease-Prediction-from-Symptoms` GitHub mirror because it exposes raw `training_data.csv` and `test_data.csv` without Kaggle authentication. Verification: `Training.csv` has 4,921 lines including header, starts with symptom columns such as `itching,skin_rash,...`, and includes `prognosis`.
- Supplementary description and precaution CSV files downloaded from `itachi9604/healthcare-chatbot/MasterData` because `itachi9604/Disease-Symptom-dataset` currently contains only README/LICENSE through the GitHub contents API.
- `scripts/prepare-data.mjs` parses CSV rows without trusting generated headers so the duplicate `fluid_overload` column and trailing comma in the source header do not corrupt the canonical data. The processed dataset has 4,962 patients after combining Training and Testing, 131 unique normalized symptoms after duplicate-column merging, and 41 diseases.
- The UI keeps all user-facing text in Bahasa Indonesia and includes a persistent medical disclaimer on result/checker surfaces plus a one-time confirmation modal for the symptom checker.
- Mining computes symptom-to-symptom and symptom-to-disease results in the browser through a Comlink Web Worker. A synchronous fallback exists only for environments where module workers fail to initialize.
- `npm run lint` currently passes with a non-blocking TanStack Table warning from React Compiler compatibility. TanStack Table is intentionally used because the project requires sorting, filtering, and pagination.
