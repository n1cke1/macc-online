# TRUST — what anchors the curve

The public curve is reproducible from this repository alone. This file lists every data file
under `data/kz/`, what it is, what writes it and which test pins it.

## One model version

The curve has one version string, `modelVersion`, for example `kz-aae613dc7e8f`. It appears in
`model.data.json`, `measures.bundle.json`, `measures.preview.json` and `fingerprint.json`, and in no
other file. The bake computes it in `scripts/model-version.ts`:

```
modelVersion = kz-<first 12 hex of sha256(inputsSha256 + curveSha256)>
inputsSha256 = sha256(key-sorted JSON of { library, published measure documents sorted by id })
curveSha256  = sha256(key-sorted JSON of the baked bars, model.data.json `projects`)
```

A change to any published measure, any library value or the calc result changes the version. The
Excel workbook has its own id, `excelVersion` (`xlsx-…`). It identifies the workbook and is not a
model version.

Every bar is abatement in **2035** against the **2022** inventory of Kazakhstan's first Biennial
Transparency Report (UNFCCC BTR1).

## How to verify

```bash
npm run bake -- --offline   # rebake from the committed bundles; with no changes the files are byte-identical
npm test                    # golden, measure-golden, ingest-test, r8-test, i18n-check, readout-test, curve-invariants, discuss-test
MACC_DATA_DIR=../koregen-macc npm run bake   # rebake from the measure tree in git; same files when the tree matches
```

The measures and the library live in the public repo
[`n1cke1/koregen-macc`](https://github.com/n1cke1/koregen-macc) (`measures/kz/*.yaml`, `library/`),
which is the source of truth since W3b. `npm run bake` reads that tree from `--data-dir`,
`MACC_DATA_DIR` or `../koregen-macc`; without a checkout it keeps the committed snapshot, which is
what the Cloudflare Pages build uses. The baked files record the tree they came from:
`meta.sourceFile` = `git:koregen-macc@<sha>`, and a `_provenance` block with the producer script, the
macc-online commit and the koregen-macc commit. Neither is part of the `modelVersion` hash.

## Files in `data/kz/`

| File | What it is | Written by | Pinned by |
|---|---|---|---|
| `model.data.json` | The public curve: published bars in merit order, totals, slider assumptions, sector palette, `meta` with the 2035 horizon and the BTR1 baseline. The page imports it. | `scripts/bake.ts` | `golden` (recompute from the bundle at baseline levers reproduces every bar and total); `curve-invariants` (published only, horizon, no CAPEX = 0, `modelVersion`); `readout-test`; `i18n-check` |
| `measures.bundle.json` | The bake inputs: library + the published measure documents. The slider recompute in the browser runs from it. | bake | `curve-invariants` (published only, every measure model-eligible, `modelVersion` recomputes); `golden`; `i18n-check` |
| `measures.preview.json` | Draft measures and any published measure held back by the bake guard (CAPEX = 0, not model-eligible, does not compute), with their computed bars. No page imports it, and it is not part of the published version. | bake | `curve-invariants` (no `app/` or `src/` import, no draft bar on the curve) |
| `fingerprint.json` | The identity card of the curve: `modelVersion`, input and curve hashes, published and preview ids, horizon, baseline, Excel provenance. | bake | `curve-invariants` |
| `model.excel.json` | The Excel-cached dataset of the original 26 measures, with `excelVersion` and `excelFingerprint`. It is the parity oracle, not the live curve. | `scripts/etl.py` | `measure-golden` (kz-20 and kz-2 reproduce the Excel MAC and abatement) |
| `workbook.engine.json` | Formula and literal grid of the workbook for HyperFormula. Only the legacy `src/lib/calc/engine.ts` reads it; the page and the tests do not. | `scripts/etl.py` | none (candidate for removal) |
| `citations.en.json` | English overlay for the Russian provenance citations. | by hand | `i18n-check` |
| `library/graph.seed.json`, `library/measures.seed.json` | The measure-notation seed: library graph and the 26 seeded measure documents (the origin of the koregen-macc tree; tests still read it). | by hand / `scripts/seed-library.ts` | `measure-golden`, `ingest-test`, `r8-test` |
| `library/bridges.json`, `checks.json`, `globals.json`, `formula-templates.json`, `measure-ui-help.json` | Library vocabulary: unit bridges, validation checks, global constants, formula templates, editor help. | by hand | `measure-golden` (bridges, dimensions), `ingest-test`, `r8-test` |

## Provenance

The first 26 measures were derived from the workbook
`docs/research/macc-kz-2026-05/MACC_KZ_29052026_rev.xlsx` (see `MANIFEST.md` there). Parity with
the workbook proves that the notation reproduces the spreadsheet. It does not prove that the
spreadsheet is right: each input number carries its own source in the measure's `sources`.
