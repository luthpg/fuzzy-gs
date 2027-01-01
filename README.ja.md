# fuzzy-gs

[![README-en](https://img.shields.io/badge/English-blue?logo=ReadMe)](./README.md)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![GitHub issues](https://img.shields.io/github/issues/luthpg/fuzzy-gs.svg)](https://github.com/luthpg/fuzzy-gs/issues)

Google Apps Script（V8）と Node.js・ブラウザの双方で動作する、Rust 製 WebAssembly（Wasm）同梱の日本語テキスト正規化・名寄せ・ファジー検索ライブラリです。

## 特徴

- ゼロ依存の Wasm インライン同梱: Docker 上でコンパイルした約 33 KB の Rust Wasm バイナリを Base64 形式で埋め込んでいます。GAS V8（`Utilities.base64Decode`、コールドスタート約 8 ms）でも Node.js・ブラウザでも同期ロードできます。UTF-16 コード単位で直接比較するため `TextEncoder` は不要です。
- 日本語向けテキスト正規化（`normalizeText`）: 全角・半角の NFKC 統一、英字小文字化、空白・記号除去に加え、法人格除去（`株式会社`、`(株)`、`合同会社` 等）、カタカナのひらがな統一（`unifyKana`）、異体字統一（`unifyVariants`: `髙/高`、`﨑/崎`、`齋/斉`、`渡邊/渡辺`、`𠮷/吉` 等）、独自置換マップ（`customMap`）に対応します。
- 用途別に選べる 3 種類の類似度アルゴリズム:
  - `levenshtein`: 早期打ち切り対応の編集距離（タイプミスや定型文字列の比較向け）
  - `jaro-winkler`: 前方一致を重視する類似度（社名・人名の名寄せ向け）
  - `bigram`: 2-gram Sørensen-Dice 類似度（住所・商品名など語順ゆれや部分一致が多い比較向け）
- スプレッドシート実務向けのヘルパー群: 全ペア重複抽出（`findDuplicates`）、Union-Find による名寄せクラスタリング（`groupDuplicates`）、行ごとのグループ ID 配列生成（`annotateDuplicateGroups`）、事前正規化を使い回すサーチャー（`createFuzzySearcher`）、2 次元配列マスタの一括ファジー VLOOKUP（`fuzzyLookup`）、`SpreadsheetApp.Range` を直接扱うヘルパー（`annotateRangeDuplicates`、`fuzzyLookupRange`）を備えています。
- GAS ライブラリ向けの公開面と JSDoc: トップレベルに公開される関数を 13 個に絞り、GAS ライブラリの制約に合わせて型を `Object` に丸めた JSDoc と利用側の `@type` 補完例を記載しています。TypeScript（`clasp`）プロジェクトでは [`@ciderjs/dgs`](https://github.com/ciderjs/dgs) でグローバル型定義を生成できます。

## 使い方

### Google Apps Script ライブラリとして使う（識別子: `Fuzzy`）

Apps Script エディタの「ライブラリ `+`」から以下のスクリプト ID を入力し、識別子を `Fuzzy` として追加してください。

- **スクリプト ID**: `1_Sn7RelG8H0wqPSGy1YASLKQgfndfawxs4G1wsY1Thil0j_uaE00MlZ0`
- **識別子**: `Fuzzy`

#### 1. シートの顧客名列から重複グループ ID を隣列へ書き戻す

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

#### 2. 別シートのマスタ表に対して一括ファジー VLOOKUP を行う

```js
function lookupCustomerIds() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const querySheet = ss.getSheetByName("注文一覧");
  const masterSheet = ss.getSheetByName("顧客マスタ");

  const summary = Fuzzy.fuzzyLookupRange(
    querySheet.getRange("A2:A501"),   // 照合したいクエリ列
    masterSheet.getRange("A2:C2001"), // 照合先マスタ表
    querySheet.getRange("B2:D501"),   // 書き戻し先: [取得値, 一致キー, スコア]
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

#### 3. 1 万件クラスのマスタを事前正規化して複数クエリで使い回す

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

`clasp` + TypeScript 環境で型補完を使いたい場合は、[`@ciderjs/dgs`](https://github.com/ciderjs/dgs) を使って GAS ライブラリから `Fuzzy` 用の `.d.ts` を生成できます。

### Node.js / バンドル環境（ESM）で使う

```ts
import { createFuzzySearcher, groupDuplicates } from "@ciderjs/fuzzy-gs";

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

## 公開 API 一覧（13 関数）

| 関数名 | 概要 |
| :--- | :--- |
| `normalizeText(input, options?)` | 日本語テキストの正規化（NFKC、小文字化、空白・記号除去、法人格除去、カナ統一、異体字統一、`customMap`） |
| `levenshtein(a, b)` | Rust Wasm 版のレーベンシュタイン編集距離（UTF-16 文字単位） |
| `jaroWinkler(a, b)` | Rust Wasm 版の Jaro-Winkler 類似度（0.0〜1.0） |
| `bigramDice(a, b)` | Rust Wasm 版の 2-gram Sørensen-Dice 類似度（0.0〜1.0） |
| `similarity(a, b, algorithm?)` | `"levenshtein"` / `"jaro-winkler"` / `"bigram"` で 0.0〜1.0 の類似度を計算 |
| `findDuplicates(items, options?)` | 配列内の重複・類似候補ペアを Wasm で一括抽出（スコア降順） |
| `groupDuplicates(items, options?)` | 類似ペアを Union-Find で名寄せグループ配列へクラスタリング |
| `annotateDuplicateGroups(items, options?)` | 元の配列と同じ長さのグループ ID 配列（例: `["G001", "G001", "", "G002", "G002"]`）を返却 |
| `fuzzySearch(query, candidates, options?)` | 1 クエリに対する候補配列のファジー検索（上位 `topK` 件） |
| `createFuzzySearcher(candidates, options?)` | 候補配列の正規化を 1 回だけ計算し、`size` / `search` / `match` / `matchMany` を持つサーチャーを生成 |
| `fuzzyLookup(queries, masterRows, options?)` | 2 次元配列マスタ（`getValues()` 形式）に対する一括ファジー VLOOKUP |
| `annotateRangeDuplicates(sourceRange, outputRange, options?)` | 1 列の `SpreadsheetApp.Range` から重複を検出し、`outputRange` へグループ ID を一括書き戻し |
| `fuzzyLookupRange(queryRange, masterRange, outputRange, options?)` | クエリ列 Range とマスタ Range をファジー突合し、`outputRange` へ `[取得値, 一致キー, スコア]` を一括書き戻し |

## GAS V8 実機での計測結果

33.11 KB のインライン Rust Wasm ビルドを GAS V8 実機で計測した値です。

| 計測項目 | 結果 |
| :--- | :--- |
| コールドスタート（Base64 デコード + `WebAssembly.Module` + `Instance`） | **8 ms** |
| Levenshtein 全ペア比較（500 件 / 124,750 ペア） | **42 ms**（pure JS 比 3.00 倍） |
| Levenshtein 全ペア比較（1,000 件 / 499,500 ペア） | **169 ms**（pure JS 比 2.34 倍） |
| Levenshtein 全ペア比較（2,000 件 / 1,999,000 ペア） | **1,037 ms**（pure JS 比 1.72 倍） |
| `groupDuplicates`（1,000 件） | **41 ms** |
| `fuzzySearch`（10,000 件マスタ、正規化なし / 正規化あり） | **2〜8 ms** / **29〜38 ms** |

## 開発・ビルドコマンド

Rust Wasm のビルドは Docker（`rust:1-slim`、`wasm32-unknown-unknown`）上で行うため、ローカルへの Rust インストールは不要です。

```bash
pnpm install
pnpm build:wasm   # Docker で Rust -> .wasm をビルドし src/wasm-binary.ts を生成
pnpm build:lib    # npm ライブラリ用 dist/lib/index.mjs + .d.mts をビルド
pnpm build:gas    # GAS ライブラリ用 dist/gas/app.js + dist/gas/appsscript.json をビルド
pnpm build        # build:wasm / build:lib / build:gas を一括実行
pnpm test         # Vitest ユニットテストを実行
pnpm check        # Biome によるリント・フォーマットを実行
pnpm run env      # @ciderjs/gasbombe で .clasp-prod.json / .env.prod / GitHub Secrets を設定
pnpm run push     # clasp で dist/gas/ を GAS へ反映（.clasp-prod.json）
pnpm run deploy   # 初回デプロイメントを発行し .env.prod へ GAS_DEPLOYMENT_ID を保存
pnpm run update   # 既存デプロイメントを更新して新しいライブラリ版を発行
```

### GAS ライブラリ向け CD（GitHub Actions）

`.github/workflows/deploy.yml` は `v*` タグのプッシュ時（`clasp push` + 版更新）または手動の `workflow_dispatch`（`push-only` / `release-version`）でビルドから GAS への反映までを自動実行します。

必要な GitHub Repository Secrets（`@ciderjs/gasbombe` の `prod` 規約に準拠）:

- `CLASPRC_JSON`: `~/.clasprc.json` の内容を Base64 エンコードした文字列
- `CLASP_JSON_PROD`: `.clasp-prod.json`（`rootDir: "dist/gas"`）の内容を Base64 エンコードした文字列
- `GAS_DEPLOYMENT_ID_PROD`: `.env.prod` に記録されたデプロイメント ID（平文・Base64 エンコード不要。雛形は `.env.prod.example` を参照）

## ライセンス

[MIT](LICENSE)
