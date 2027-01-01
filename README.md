# fuzzy-gs

[![README-ja](https://img.shields.io/badge/日本語-blue?logo=ReadMe)](./README.ja.md)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![GitHub issues](https://img.shields.io/github/issues/luthpg/fuzzy-gs.svg)](https://github.com/luthpg/fuzzy-gs/issues)

A fast Japanese text normalization, deduplication, and fuzzy search library for **Google Apps Script (V8)** and **Node.js / browsers**, powered by an inline **Rust WebAssembly** core.

## Features

- **Inline Rust Wasm, zero runtime dependencies**: Compiles a ~33 KB Rust `wasm32-unknown-unknown` binary and embeds it as Base64. Instantiates synchronously on GAS V8 (`Utilities.base64Decode`, ~8 ms cold start), Node.js, and browsers. Operates directly on UTF-16 code units, so `TextEncoder` is not required.
- **Japanese text normalization (`normalizeText`)**: Handles NFKC width/half-width kana normalization, lowercasing, space and punctuation removal, Japanese corporate entity stripping (`株式会社`, `(株)`, `合同会社`, etc.), Katakana-to-Hiragana unification (`unifyKana`), Kanji variant unification (`unifyVariants`: `髙/高`, `﨑/崎`, `齋/斉`, `渡邊/渡辺`, `𠮷/吉`, etc.), and custom replacement maps (`customMap`).
- **Three similarity algorithms**:
  - `levenshtein`: Edit distance with early exit in Wasm (good for typos and fixed-format names)
  - `jaro-winkler`: Prefix-weighted similarity (good for company and person names)
  - `bigram`: 2-gram Sørensen-Dice similarity (good for addresses and product names with word-order differences)
- **Spreadsheet-ready workflows**: Includes pairwise deduplication (`findDuplicates`), Union-Find clustering (`groupDuplicates`), column group-ID annotation (`annotateDuplicateGroups`), pre-normalized reusable searchers (`createFuzzySearcher`), batch 2D-array fuzzy VLOOKUP (`fuzzyLookup`), and direct `SpreadsheetApp.Range` helpers (`annotateRangeDuplicates`, `fuzzyLookupRange`).
- **Clean GAS Library surface**: Exposes only the 13 public API functions as top-level GAS functions with GAS-compatible JSDoc (`Object`-rounded types + consumer `@type` examples), ready for TypeScript type generation with [`@ciderjs/dgs`](https://github.com/ciderjs/dgs).

## Usage

### Google Apps Script Library (`Fuzzy`)

Add this library to your Apps Script project (**Libraries `+`** in the Apps Script editor) with the following Script ID and identifier:

- **Script ID**: `1_Sn7RelG8H0wqPSGy1YASLKQgfndfawxs4G1wsY1Thil0j_uaE00MlZ0`
- **Identifier**: `Fuzzy`

#### 1. Annotate duplicate groups directly on a sheet

```js
function markDuplicateCustomers() {
  const sheet = SpreadsheetApp.getActiveSheet();
  const sourceRange = sheet.getRange("A2:A1001");
  const outputRange = sheet.getRange("B2:B1001");

  const summary = Fuzzy.annotateRangeDuplicates(sourceRange, outputRange, {
    algorithm: "levenshtein",
    maxDistance: 1,
    prefix: "G",
    padLength: 3,
    normalize: {
      stripCorporateType: true,
      unifyKana: true,
      unifyVariants: true,
    },
  });

  Logger.log(summary); // { totalRows: 1000, groupCount: ..., duplicateRows: ... }
}
```

#### 2. Batch fuzzy VLOOKUP between sheets

```js
function lookupCustomerIds() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const querySheet = ss.getSheetByName("Orders");
  const masterSheet = ss.getSheetByName("Customers");

  const summary = Fuzzy.fuzzyLookupRange(
    querySheet.getRange("A2:A501"),   // Query column
    masterSheet.getRange("A2:C2001"), // Master table
    querySheet.getRange("B2:D501"),   // Output: [value, matchedKey, score]
    {
      keyColumn: 0,
      valueColumn: 1,
      algorithm: "jaro-winkler",
      minScore: 0.85,
      normalize: {
        stripCorporateType: true,
        unifyKana: true,
        unifyVariants: true,
      },
    },
  );

  Logger.log(summary); // { totalQueries: 500, matchedCount: ..., unmatchedCount: ... }
}
```

#### 3. Reuse a pre-normalized searcher for large masters

```js
function matchManyQueries() {
  const masterNames = ["株式会社 サイダー・ラボ", "髙橋 齋藤 事務所", "合同会社サンライズ"];
  const searcher = Fuzzy.createFuzzySearcher(masterNames, {
    algorithm: "jaro-winkler",
    minScore: 0.8,
    normalize: {
      stripCorporateType: true,
      unifyKana: true,
      unifyVariants: true,
    },
  });

  const hits = searcher.matchMany(["(株)さいだーらぼ", "高橋斉藤事務所"]);
  Logger.log(hits);
}
```

> **TypeScript (`clasp`) users**: You can generate global `Fuzzy` namespace `.d.ts` definitions directly from the deployed GAS library using [`@ciderjs/dgs`](https://github.com/ciderjs/dgs).

### Node.js / Bundled TypeScript (ESM)

```ts
import { createFuzzySearcher, fuzzyLookup, groupDuplicates } from "@ciderjs/fuzzy-gs";

const groups = groupDuplicates(
  ["株式会社 サイダー・ラボ", "(株)さいだーらぼ", "髙橋 齋藤", "高橋 斉藤"],
  {
    algorithm: "levenshtein",
    maxDistance: 1,
    normalize: {
      stripCorporateType: true,
      unifyKana: true,
      unifyVariants: true,
    },
  },
);

const searcher = createFuzzySearcher(["株式会社サイダーラボ", "合同会社サンライズ"], {
  algorithm: "jaro-winkler",
  minScore: 0.8,
  normalize: { stripCorporateType: true, unifyKana: true },
});

const best = searcher.match("さいだーらぼ");
```

## Public API (13 Functions)

| Function | Summary |
| :--- | :--- |
| `normalizeText(input, options?)` | Normalize Japanese text (NFKC, case, spaces, punctuation, corporate type, kana, kanji variants, `customMap`) |
| `levenshtein(a, b)` | UTF-16 Levenshtein edit distance via Rust Wasm |
| `jaroWinkler(a, b)` | UTF-16 Jaro-Winkler similarity (`0.0` – `1.0`) via Rust Wasm |
| `bigramDice(a, b)` | UTF-16 2-gram Sørensen-Dice similarity (`0.0` – `1.0`) via Rust Wasm |
| `similarity(a, b, algorithm?)` | Normalized similarity (`0.0` – `1.0`) using `"levenshtein"`, `"jaro-winkler"`, or `"bigram"` |
| `findDuplicates(items, options?)` | Extract all similar pairs in descending score order via batch Wasm execution |
| `groupDuplicates(items, options?)` | Cluster similar pairs into deduplication groups via Union-Find |
| `annotateDuplicateGroups(items, options?)` | Return a same-length group ID array (e.g. `["G001", "G001", "", "G002", "G002"]`) |
| `fuzzySearch(query, candidates, options?)` | Search top-K matches for a single query |
| `createFuzzySearcher(candidates, options?)` | Pre-normalize candidates once and return a reusable searcher (`size`, `search`, `match`, `matchMany`) |
| `fuzzyLookup(queries, masterRows, options?)` | Batch fuzzy VLOOKUP against a 2D array (`getValues()` format) |
| `annotateRangeDuplicates(sourceRange, outputRange, options?)` | Read a 1-column `SpreadsheetApp.Range`, group duplicates, and write group IDs to `outputRange` |
| `fuzzyLookupRange(queryRange, masterRange, outputRange, options?)` | Batch fuzzy VLOOKUP between `SpreadsheetApp.Range`s and write `[value, matchedKey, score]` |

## GAS V8 Measured Performance

Measured on live Google Apps Script (V8 runtime) with the 33.11 KB inline Rust Wasm build:

| Benchmark | Result |
| :--- | :--- |
| Cold start (Base64 decode + `WebAssembly.Module` + `Instance`) | **8 ms** |
| Levenshtein all-pairs (`n = 500` / 124,750 pairs) | **42 ms** (3.00x vs pure JS) |
| Levenshtein all-pairs (`n = 1,000` / 499,500 pairs) | **169 ms** (2.34x vs pure JS) |
| Levenshtein all-pairs (`n = 2,000` / 1,999,000 pairs) | **1,037 ms** (1.72x vs pure JS) |
| `groupDuplicates` (`n = 1,000`) | **41 ms** |
| `fuzzySearch` against 10,000 candidates (pre-normalized / with normalize) | **2–8 ms** / **29–38 ms** |

## Development

Docker is used to compile the Rust Wasm binary (`rust:1-slim`, `wasm32-unknown-unknown`), so no local Rust toolchain is required.

```bash
pnpm install
pnpm build:wasm   # Compile Rust -> .wasm in Docker and generate src/wasm-binary.ts
pnpm build:lib    # Build ESM library + .d.mts into dist/lib/
pnpm build:gas    # Bundle GAS library into dist/gas/app.js + dist/gas/appsscript.json
pnpm build        # Run build:wasm, build:lib, and build:gas
pnpm test         # Run Vitest unit tests
pnpm check        # Run Biome lint & format
pnpm run env      # Configure .clasp-prod.json / .env.prod / GitHub Secrets via @ciderjs/gasbombe
pnpm run push     # Push dist/gas/ to GAS via clasp (.clasp-prod.json)
pnpm run deploy   # Create initial GAS deployment and save GAS_DEPLOYMENT_ID to .env.prod
pnpm run update   # Update existing GAS deployment (creates a new library version)
```

### GAS Library CD (GitHub Actions)

`.github/workflows/deploy.yml` builds and publishes the GAS library on `v*` tag pushes (push + version update) or manual `workflow_dispatch` (`push-only` / `release-version`).

Required GitHub Repository Secrets (matching `@ciderjs/gasbombe` `prod` convention):

- `CLASPRC_JSON`: Base64-encoded contents of `~/.clasprc.json`
- `CLASP_JSON_PROD`: Base64-encoded contents of `.clasp-prod.json` (`rootDir: "dist/gas"`)
- `GAS_DEPLOYMENT_ID_PROD`: Plain-text GAS Deployment ID recorded in `.env.prod` (not Base64-encoded; see `.env.prod.example`)

## License

[MIT](LICENSE)
