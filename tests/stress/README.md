# Folio local stress tests

From the repository root on Linux with Node 24, npm, Python 3 and procps, run

```sh
npm ci
npm test
npm run sync
python3 tests/stress/packaging.py
npm ci --prefix tests/stress --ignore-scripts
node tests/stress/run.cjs
```

This suite runs separately from the native build workflow. It uses synthetic files, fresh Chromium contexts and the local generated www directory. It records and blocks requests outside the local origin. Run on a test machine with several GiB of RAM. To override the bundled Chromium executable set CHROMIUM to a local binary. FOLIO_WWW may point to a different synchronized checkout.

Each run writes JSON Lines logs to a new ignored run directory. The checker expects 91 assertions and returns nonzero for failures, missing checks, browser crashes, unexpected requests or uncaught errors. An empty JPEG in the recovery test deliberately causes a handled console warning. The English OCR fixture has a known numeric mismatch on Chromium 141. The direct OCR test and a PDF text extraction test deliberately remain strict to flag that issue.

- bulk covers PDF import, export, storage, merging, splitting and compression.
- quality covers photos, OCR, redaction, document formats and replacement logic.
- screens checks horizontal overflow at six viewport sizes and runs axe on five screens at 390 px.
- use and recovery cover editing, persistence, repeated exports, simulated camera permissions and failure recovery.
- privacy and regression check index deletion, concurrent saves and the OCR warning.
- bridge verifies binary chunks and a simulated interrupted write with a mock filesystem.

Elapsed time is in milliseconds. Browser start, peak, end and idleMiB are summed process-tree RSS in MiB, sampled around each check and roughly every 350 ms. Shared memory may be counted multiple times and brief peaks missed. The 2,400 MiB and 125-second guards are test safeguards. Verify camera hardware, OS sharing, memory pressure and background behavior independently on phones.
