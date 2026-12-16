# MACC KZ research workbook (2026-05) — manifest

| File | Date | SHA-256 | Excel version | Role |
|---|---|---|---|---|
| `MACC_KZ_29052026_rev.xlsx` | 2026-05-29 | `d509a0f8d32e4994b5013edbd6f0184644a5b55eddd2ea4090314a6c30c53baa` | `xlsx-106bb570869a` | Provenance of the first 26 measures. Not in the build path. |

The workbook is where the measure seed (`data/kz/library/measures.seed.json`) was derived from.
`scripts/etl.py` reads it (default `--source`) and writes `data/kz/model.excel.json` and
`data/kz/workbook.engine.json`. `npm run measure-golden` pins the seeded measures against the
cached Excel values in `model.excel.json`.

The Excel version `xlsx-…` identifies this file only. It is not the model version of the curve:
that is the `modelVersion` in `data/kz/fingerprint.json` (see `TRUST.md`).
