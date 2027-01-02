# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.4.0] - 2027-01-02

### Fixed

- A host at 1 % CPU or memory was read as 100 %. Utilization columns are now always read as percentages.
- DR simulation: the load and VMs of failed hosts restart on the surviving hosts of the cluster before the
  verdict, instead of vanishing. A stretched cluster that lost a site uses its reservation once.
- Several exports of one vCenter no longer double hosts, datastores or disks: the newest export holding a
  cluster wins.
- With more than 4 files, the latest export of each cluster is never released from memory, so totals cover
  every loaded vCenter.
- VMs, hosts and datastores whose name only starts with "Total" or "Summary" are no longer dropped.
- The HTML report shows vCPU:pCPU with one decimal; exports use the on-screen right-sizing thresholds.

## [2.3.0] - 2027-01-02

### Changed

- Parser tests use made-up server names. The optional real-export smoke test now reads `tests/fixtures/realistic-estate.xlsx`.

## [2.2.0] - 2026-12-30

### Changed

- Dropped the `size-sensor` override: npm has unpublished the malicious versions (MAL-2026-4153).

## [2.1.8] - 2026-11-28

### Changed

- Lazy-load the nine non-dashboard views (code splitting).
- `lib` raised to ES2023; array copy-then-sort replaced by `toSorted()`.
- Minor/patch dependency refresh (lockfile), Biome 2.6.9. `echarts-for-react` held at 3.0.6: 3.1.0
  adds an `exports` map that breaks the `echarts-for-react/esm/core` import.
- Markdown excluded from Biome (2.6 now formats `.md`).

### Removed

- `.planning/` archive (unused; history kept in git).
- Derivable stack/alternatives/sources and duplicated RTK blocks from `CLAUDE.md` (54 KB → 8 KB).

### Accessibility

- `<html lang>` follows the active locale.
- `aria-sort` on sortable table headers.
- Honour `prefers-reduced-motion`.

## [2.1.6] - 2026-10-02

### Security

- Refreshed the lockfile for the `undici` advisory **GHSA-w293-vg96-wgc3** (lockfile-only, no
  range changes).
- Overrode `image-size` to `^2.0.4` (the unused `pptxgenjs` transitive dependency), patching the
  advisories behind **GHSA-5p2g-fcmc-qvqq** and **GHSA-w3rx-r6r6-pgpr**, and removed the two
  matching `osv-scanner.toml` waivers, which `osv-scanner` now reports as unused. The `xlsx`
  waivers are unchanged.

### Changed

- Added the missing MIT `LICENSE` file referenced by the README badge.

## [2.1.4] - 2026-09-13

### Security

- Bumped `vitest`/`@vitest/coverage-v8` to 4.1.11, resolving **GHSA-82fw-gwwq-j7x9** (a stale
  transitive `@vitest/mocker`).
- Raised the `fast-uri` override from 3.1.5 to 3.1.7, resolving **GHSA-5jgf-p345-68v8**,
  **GHSA-f65p-4m7j-42xc**, **GHSA-fph4-wmhf-6fwf**, **GHSA-jqff-g426-hqxp** (all HIGH). Both
  bumps stay within existing major/minor ranges; `osv-scanner` reports no issues beyond the
  already-waived `image-size`/`xlsx` findings in `osv-scanner.toml`.
- Renewed the `xlsx` osv-scanner waivers for another 90 days (new expiry 2026-11-13). SheetJS's
  CDN still ships 0.20.3, already past both advisories' fix ranges — the findings remain an OSV
  structured-range artifact of xlsx being CDN-only, so there is nothing to bump to.

### Changed

- Bumped Biome to 2.5.8 and migrated `biome.json` off the deprecated `rules.recommended` field
  to the `preset` key it is replaced by (required before the next Biome major drops
  `recommended` outright). Biome 2.5 also started linting standalone `.svg` files; build-copied
  static assets under `public/` are now excluded via `files.includes` rather than silenced.
- Bumped the transitive `browserslist` dependency (4.28.2 -> 4.28.9).
