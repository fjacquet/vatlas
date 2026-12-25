## Project

**vatlas**

vatlas is a 100 % client-side web app that turns one or more RVTools `.xlsx` exports into a navigable, visual atlas of a VMware estate — global dashboard, inventory tree views, allocation/DR analysis, OS End-of-Support forecasting, in-session trends across multiple snapshots — and exports the whole thing as a shareable HTML report and a PPTX deck. It is the broader sibling of vsizer: same architectural mold (drop file in browser → see numbers → export → leave), much larger feature surface.

**Core Value:** A user drops a RVTools workbook and walks away with a polished, shareable HTML report and PPTX deck describing their VMware estate — without uploading a single byte. **The report is the product.**

### Constraints

- **Tech stack:** React 19 · TypeScript (strict) · Vite 8 · Tailwind v4 · Zustand 5 · react-i18next · Zod · SheetJS (`xlsx@0.20.3` from official tarball, **not** the CVE-affected npm package) · pptxgenjs-plus 4 · Biome · Vitest + @testing-library/react · Apache ECharts via `echarts-for-react` (SVG renderer everywhere, tree-shaken). Match vsizer.
- **Engineering principles (binding):** **KISS**, **DRY**, **functional programming**. No premature abstractions, no class hierarchies for domain logic, no copy-paste between phases. Engines are pure functions; the Zustand store holds inputs only; `useEstateView` is the one place `useMemo` lives. If two phases would compute the same thing, the second imports from the first.
- **Privacy invariant:** no fetch ships workbook bytes; no telemetry of parsed contents; no `localStorage` of dataset rows. Refresh = data gone.
- **Deploy target:** GitHub Pages static site at `fjacquet.github.io/vatlas/` (same CI shape as vsizer: typecheck → lint → test → build → deploy).
- **Input format:** RVTools `.xlsx` only (no Live Optics, no `.zip` bundles in v1).
- **Charting:** Apache ECharts with `{ renderer: 'svg' }` mandated project-wide (locked in during research — SVG everywhere for crisp pictures and trivial HTML-report inlining). Canvas permitted only as a per-chart escape hatch for in-app >10k-point overviews that don't appear in the HTML report.

## What NOT to use

- **`npm install xlsx` from the registry** — frozen at 0.18.5 with CVE-2023-30533 / CVE-2024-22363. Keep the CDN tarball pin `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`; never `npm audit fix --force` (it rewrites that pin).
- **`import * as echarts from 'echarts'`** — use `echarts/core` + per-feature imports + `SVGRenderer` (bundle gate: echarts chunk ≤ 300 KB gz). No Canvas renderer for charts that reach the HTML report.
- **`localStorage`/`sessionStorage`/IndexedDB for parsed rows** — memory only (privacy invariant).
- **Zustand default export** (`import create`) — use `import { create } from 'zustand'`.
- **Zod v3 idioms** — v4 API only (`error` param, new `.default()` semantics).
- **`vite-plugin-singlefile` for the report** — the HTML report is a live-DOM/`renderToStaticMarkup` serialization inside the app.
- Live Optics parsing, `.zip` bundles: out of scope.

## Commands

```bash
npm run dev                       # Vite dev server → http://localhost:5173/vatlas/
npm run build                     # tsc -b && vite build (prebuild runs supply-chain gate)
npm run typecheck                 # tsc --noEmit (app + tsconfig.test.json)
npx @biomejs/biome check .        # Lint — use THIS, not `npm run lint` (see Gotchas)
npm run test:run                  # vitest run (CI mode)
npm run test:coverage             # coverage; engines/ gated ≥75%
npm run check:supply-chain        # fails on telemetry pkgs or xlsx pin drift
npm run check:bundle-size         # fails if echarts chunk > 300 KB gz
```

## Architecture (shipped P1–P7)

- `src/engines/**` — pure functions only (no React/DOM/Zustand/Zod; Zod lives only at the parser boundary). Vitest-gated ≥75%.
- `src/store/datasetStore.ts` — Zustand, **inputs only** (`Map<id,Snapshot>` immutable). No cached aggregates (deliberate vsizer deviation).
- `src/hooks/useEstateView.ts` — the **single** `useMemo` in non-test `src/`; the only bridge store→UI/exports. Components consume this hook, never engines.
- Parser runs in a Web Worker; `xlsx` import is confined to `parser.worker.ts`.
- `src/components/Chart.tsx` — the only ECharts import site; single `option` prop; SVG renderer mandated.
- **Right-sizing + Monster VMs** (branch `feat/vm-rightsizing-stress`, post-v2.0, via the superpowers spec/plan flow — see `docs/superpowers/`): RVTools `vMemory`+`vCPU` parsed into a parallel `VmUsageRow[]` on `Snapshot` (config stays on `VInfoRow`; `null`=not-derivable, never 0). Pure `engines/aggregation/sizing.ts` (oversized/undersized/stressed — CPU/mem utilization vs allocation, **max across loaded snapshots, powered-on only**) + `monsterVm.ts` (largest by configured vCPU/vRAM) → `EstateView.sizing` / `.monsters`. In-memory `sizingThresholds` / `monsterThresholds` store slices, threaded through the single `useEstateView` memo. `components/rightsizing/RightSizingView` + `components/monstervm/MonsterVmView` (nav ids `rightsizing`/`monstervm`); native PPTX `slides/rightSizingSlide` (KPI+bar, emits when `sizing.hasUsageData`) + `slides/monsterSlide` (KPI+native table, emits when `monsters.count>0`). The HTML report deliberately **excludes** both (web + PPTX only). CPU-util denominator = `vcpu × host per-core MHz` (approximation). RVTools is point-in-time; "max" = max across the snapshots in scope.

## Conventions

- Commit prefix `<type>(NN-NN): …` (phase-plan id), e.g. `feat(03-02): …`.
- Branded units (`MiB`/`GiB`/`MHz`/`GHz`/…) — never a raw `* 1.048576` (RVTools "MB" is MiB; ADR-0010).
- Toggles/tabs reuse the `ThemeToggle` `<fieldset role="group">` + `aria-pressed` idiom — don't reinvent.
- i18n keys land in ALL FOUR locales (`en`/`fr`/`de`/`it`); the `src/i18n/keyParity.test.ts` gate enforces identical key paths (namespaces auto-derived from `locales/en/`). No pre-formatted numbers in strings; no editorial verbs ("recommend/should/poor/good"). DE/IT technical terminology is pending native review (tracked in the de-it-i18n spec risk).
- No `localStorage` of dataset rows — only `vatlas-theme` + `vatlas-lang` keys are allowed.

## Gotchas

- **`npm run lint` is intercepted by RTK** and prints a bogus `ESLint output (JSON parse failed)` — the linter is Biome. Run `npx @biomejs/biome check .` directly.
- **Privacy guard throws, it does not silently block.** Any non-same-origin `fetch`/`XHR`/`WS`/`sendBeacon` throws synchronously (intentional — silent block is undetectable). Adding any network call breaks the app by design.
- **Reusing `components/inventory/DataTable.tsx`:** it resolves visible column headers via `useTranslation('inventory')` → `t('col.<id>')` — the `headerFor` prop is **CSV-only**. A new column `id` needs an `inventory:col.<id>` key in `i18n/locales/{en,fr}/inventory.json` or the header renders the raw key. The virtualized `<tbody>` rows are `flex w-full` + per-cell `flex-1`; the `<thead>` must use the **same** flex layout (not default table-cell sizing) or header/body columns desync (latent bug fixed in P7 — affected all consumers).
- **`rtk tsc` only typechecks the app project** (`tsconfig.app`). Test-file type errors — e.g. a `Snapshot`/`EstateView` literal missing a newly-required field — surface ONLY under the full `npm run typecheck` (app + `tsconfig.test.json`). After adding a required field to a shared type, run `npm run typecheck`, not just `rtk tsc`.
- **`vsanRelink.realfile.test.ts` can time out (5 s) under `--coverage`** when the real workbook is present (instrumentation slows the 3-vCenter parse) — not a regression. Use `npm run test:coverage -- --testTimeout=60000` for a clean coverage gate.
- **`grep -c "<token>" == 0` plan gates (and the security hook) match doc-comments too.** A comment documenting a token's _deliberate absence_ (e.g. naming `new Date(` or the React raw-HTML prop to say "never used") fails the gate / blocks the write. Phrase absence comments without the literal token.
