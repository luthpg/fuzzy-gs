# gas-wasm-lab

Google Apps Script (V8 ランタイム) 向け `gasbombe` (`server-ts`) ベースの、**Rust 製 WebAssembly (Wasm) インライン同梱・名寄せ／ファジー検索ライブラリ＆検証プロジェクト**です。

## 主な特徴

- **ゼロ依存・Wasm インライン同梱**: Docker 上でコンパイルした Rust Wasm（約 24 KB）を Base64 埋め込み。GAS (`Utilities.base64Decode`)・Node.js・ブラウザすべてで同期ロード可能（実機コールドスタート約 13 ms）。
- **スプレッドシート名寄せ・ファジー検索向け実用 API**:
  - `normalizeText(input, options)`: 全角/半角 NFKC・空白/記号除去・日本の法人格（`株式会社`, `(株)`, `合同会社` 等）の除去に対応
  - `levenshtein(a, b)` / `jaroWinkler(a, b)` / `similarity(a, b, algorithm)`: UTF-16 ベースで日本語文字を正確に比較（`TextEncoder` 不要）
  - `findDuplicates(items, options)`: 全ペア $O(N^2)$ の重複・類似候補を一括抽出（Wasm 側早期打ち切り対応）
  - `groupDuplicates(items, options)`: Union-Find で類似ペアを名寄せグループへクラスタリング
  - `fuzzySearch(query, candidates, options)`: 1 対多のファジー検索（上位 `topK` 件をスコア降順で返却）
- **最新ツールチェーン（`gasbombe/server-ts` latest ベース）**:
  - `rolldown` + `rolldown-plugin-remove-export@1` + `tsdown` + `typescript@7` + `vitest@5` + `@biomejs/biome@2.6` + `@google/clasp@3`

## コマンド

```bash
pnpm install
pnpm build:wasm   # Docker (rust:1-slim) で Rust -> .wasm -> src/wasm-binary.ts 生成
pnpm build:lib    # npm ライブラリ用 dist/lib/index.mjs + .d.mts ビルド
pnpm build:gas    # GAS 実機用 dist/app.js + dist/appsscript.json ビルド (rolldown)
pnpm build        # 上記すべてを一括ビルド
pnpm test         # Vitest ユニットテスト
pnpm check        # Biome リント・フォーマット
pnpm push         # clasp push (要 .clasp.json 設定)
```

## GAS 実機での利用例

```ts
// ライブラリ「Fuzzy」から関数を引用
const { findDuplicates, fuzzySearch, groupDuplicates } = Fuzzy;

function checkCustomerDuplicates() {
  const sheet = SpreadsheetApp.getActiveSheet();
  const names = sheet.getRange("A2:A1001").getValues().flat().map(String);

  // 1. 表記ゆれを吸収して重複グループを抽出
  const groups = groupDuplicates(names, {
    algorithm: "levenshtein",
    maxDistance: 2,
    normalize: { stripCorporateType: true },
  });

  // 2. マスタからファジー検索
  const hits = fuzzySearch("ｻｲﾀﾞｰﾗﾎﾞ", names, {
    algorithm: "jaro-winkler",
    minScore: 0.75,
    topK: 5,
    normalize: { stripCorporateType: true },
  });

  Logger.log({ groups, hits });
}
```
