import {
  type AnnotateDuplicateGroupsOptions,
  annotateDuplicateGroups as coreAnnotateDuplicateGroups,
  bigramDice as coreBigramDice,
  createFuzzySearcher as coreCreateFuzzySearcher,
  findDuplicates as coreFindDuplicates,
  fuzzyLookup as coreFuzzyLookup,
  fuzzySearch as coreFuzzySearch,
  groupDuplicates as coreGroupDuplicates,
  jaroWinkler as coreJaroWinkler,
  levenshtein as coreLevenshtein,
  normalizeText as coreNormalizeText,
  similarity as coreSimilarity,
  type FindDuplicatesOptions,
  type FuzzyLookupOptions,
  type FuzzySearchOptions,
  type NormalizeOptions,
  type SimilarityAlgorithm,
} from "./index.ts";

// ============================================================================
// GAS ライブラリ公開 API（JSDoc の型は GAS ライブラリ制約に従い Object 等へ丸め済み）
// ============================================================================

/**
 * スプレッドシートの顧客名・社名・住所などの表記ゆれを吸収するテキスト正規化を行います。
 *
 * @param {string} input 正規化対象の文字列。
 * @param {Object} [options] NormalizeOptions オブジェクト（省略可）。
 *   プロパティ:
 *   - nfkc {boolean} Unicode NFKC 正規化（全角英数・半角カナ統一、既定: true）
 *   - lowercase {boolean} 英字を小文字に統一（既定: true）
 *   - removeSpaces {boolean} 半角・全角スペースを除去（既定: true）
 *   - removePunctuation {boolean} 中黒・ハイフン・括弧等を除去（既定: true）
 *   - stripCorporateType {boolean} 株式会社・(株)・合同会社等の法人格を除去（既定: false）
 *   - unifyKana {boolean} カタカナをひらがなへ統一（既定: false）
 *   - unifyVariants {boolean} 髙/高・﨑/崎・齋/斉・渡邊/渡辺などの異体字を統一（既定: false）
 *   - customMap {Object} 独自置換マップ（例: { "inc.": "" }）
 *   利用側での JSDoc 型補完例:
 *   `@type {{ nfkc?: boolean, lowercase?: boolean, removeSpaces?: boolean, removePunctuation?: boolean, stripCorporateType?: boolean, unifyKana?: boolean, unifyVariants?: boolean, customMap?: Record<string, string> }}`
 * @return {string} 正規化後の文字列。
 */
export function normalizeText(input: string, options?: object): string {
  return coreNormalizeText(input, options as NormalizeOptions | undefined);
}

/**
 * Rust Wasm 版のレーベンシュタイン編集距離（UTF-16 文字単位）を計算します。
 *
 * @param {string} a 比較元文字列。
 * @param {string} b 比較先文字列。
 * @return {number} 編集距離（0 以上の整数。完全一致は 0）。
 */
export function levenshtein(a: string, b: string): number {
  return coreLevenshtein(a, b);
}

/**
 * Rust Wasm 版の Jaro-Winkler 類似度を計算します。人名・社名など前方一致が強い比較に適しています。
 *
 * @param {string} a 比較元文字列。
 * @param {string} b 比較先文字列。
 * @return {number} 類似度スコア（0.0 〜 1.0。完全一致は 1.0）。
 */
export function jaroWinkler(a: string, b: string): number {
  return coreJaroWinkler(a, b);
}

/**
 * Rust Wasm 版の 2-gram (Bigram) Sørensen-Dice 類似度を計算します。住所や商品名など語順ゆれ・部分一致に強いです。
 *
 * @param {string} a 比較元文字列。
 * @param {string} b 比較先文字列。
 * @return {number} 類似度スコア（0.0 〜 1.0。完全一致は 1.0）。
 */
export function bigramDice(a: string, b: string): number {
  return coreBigramDice(a, b);
}

/**
 * 指定アルゴリズムで 2 文字列の正規化類似度（0.0 〜 1.0）を計算します。
 *
 * @param {string} a 比較元文字列。
 * @param {string} b 比較先文字列。
 * @param {string} [algorithm] "levenshtein" | "jaro-winkler" | "bigram"（既定: "jaro-winkler"）。
 * @return {number} 類似度スコア（0.0 〜 1.0）。
 */
export function similarity(a: string, b: string, algorithm?: string): number {
  return coreSimilarity(
    a,
    b,
    (algorithm as SimilarityAlgorithm | undefined) ?? "jaro-winkler",
  );
}

/**
 * 文字列配列から重複・類似候補ペアを Wasm で一括抽出します（スコア降順）。
 *
 * @param {string[]} items 比較対象の文字列配列。
 * @param {Object} [options] FindDuplicatesOptions オブジェクト（省略可）。
 *   プロパティ:
 *   - algorithm {string} "levenshtein" | "jaro-winkler" | "bigram"（既定: "levenshtein"）
 *   - maxDistance {number} levenshtein 時の許容編集距離上限（既定: 2）
 *   - minScore {number} jaro-winkler / bigram 時の最小スコア 0.0〜1.0（既定: 0.85）
 *   - limit {number} 最大返却ペア数（既定: 1000）
 *   - normalize {boolean|Object} true で既定正規化、false で無効、または NormalizeOptions オブジェクト（既定: false）
 *   利用側での引数 JSDoc 型補完例:
 *   `@type {{ algorithm?: "levenshtein" | "jaro-winkler" | "bigram", maxDistance?: number, minScore?: number, limit?: number, normalize?: boolean | { nfkc?: boolean, lowercase?: boolean, removeSpaces?: boolean, removePunctuation?: boolean, stripCorporateType?: boolean, unifyKana?: boolean, unifyVariants?: boolean, customMap?: Record<string, string> } }}`
 * @return {Object[]} DuplicatePair オブジェクトの配列。
 *   各要素のプロパティ: { indexA: number, indexB: number, valueA: string, valueB: string, score: number, distance: number | null }
 *   利用側での戻り値 JSDoc 型上書き例:
 *   `@type {Array<{ indexA: number, indexB: number, valueA: string, valueB: string, score: number, distance: number | null }>}`
 *   `const pairs = Fuzzy.findDuplicates(items, opts);`
 */
export function findDuplicates(items: string[], options?: object): object[] {
  return coreFindDuplicates(
    items,
    options as FindDuplicatesOptions | undefined,
  );
}

/**
 * 類似ペアを Union-Find でクラスタリングし、同一実体と思われる名寄せグループ配列を返します。
 *
 * @param {string[]} items 比較対象の文字列配列。
 * @param {Object} [options] FindDuplicatesOptions オブジェクト（findDuplicates と同一構造、省略可）。
 *   利用側での引数 JSDoc 型補完例:
 *   `@type {{ algorithm?: "levenshtein" | "jaro-winkler" | "bigram", maxDistance?: number, minScore?: number, limit?: number, normalize?: boolean | { nfkc?: boolean, lowercase?: boolean, removeSpaces?: boolean, removePunctuation?: boolean, stripCorporateType?: boolean, unifyKana?: boolean, unifyVariants?: boolean, customMap?: Record<string, string> } }}`
 * @return {Object[]} DuplicateGroup オブジェクトの配列。
 *   各要素のプロパティ: { indices: number[], values: string[], representative: string }
 *   利用側での戻り値 JSDoc 型上書き例:
 *   `@type {Array<{ indices: number[], values: string[], representative: string }>}`
 *   `const groups = Fuzzy.groupDuplicates(items, opts);`
 */
export function groupDuplicates(items: string[], options?: object): object[] {
  return coreGroupDuplicates(
    items,
    options as FindDuplicatesOptions | undefined,
  );
}

/**
 * 元の配列と同じ長さの重複グループ ID 配列（例: ["G001", "G001", "", "G002", "G002"]）を返します。
 * スプレッドシートの隣列へそのまま書き戻す用途に最適です。
 *
 * @param {string[]} items 比較対象の文字列配列。
 * @param {Object} [options] AnnotateDuplicateGroupsOptions オブジェクト（FindDuplicatesOptions を拡張、省略可）。
 *   追加プロパティ:
 *   - prefix {string} グループ ID の接頭辞（既定: "G"）
 *   - padLength {number} 連番のゼロ埋め桁数（既定: 3 -> "G001"）
 *   - emptyValue {string} 重複なし行に割り当てる値（既定: ""）
 *   利用側での引数 JSDoc 型補完例:
 *   `@type {{ algorithm?: "levenshtein" | "jaro-winkler" | "bigram", maxDistance?: number, minScore?: number, limit?: number, normalize?: boolean | { nfkc?: boolean, lowercase?: boolean, removeSpaces?: boolean, removePunctuation?: boolean, stripCorporateType?: boolean, unifyKana?: boolean, unifyVariants?: boolean, customMap?: Record<string, string> }, prefix?: string, padLength?: number, emptyValue?: string }}`
 * @return {string[]} 各行に対応するグループ ID の配列。
 */
export function annotateDuplicateGroups(
  items: string[],
  options?: object,
): string[] {
  return coreAnnotateDuplicateGroups(
    items,
    options as AnnotateDuplicateGroupsOptions | undefined,
  );
}

/**
 * 1 つの検索クエリに対して候補配列からファジー検索し、類似度上位 topK 件を返します。
 *
 * @param {string} query 検索クエリ文字列。
 * @param {string[]} candidates 検索対象の候補文字列配列。
 * @param {Object} [options] FuzzySearchOptions オブジェクト（省略可）。
 *   プロパティ:
 *   - algorithm {string} "levenshtein" | "jaro-winkler" | "bigram"（既定: "jaro-winkler"）
 *   - maxDistance {number} levenshtein 時の許容編集距離上限（既定: 3）
 *   - minScore {number} jaro-winkler / bigram 時の最小スコア 0.0〜1.0（既定: 0.7）
 *   - topK {number} 返却する上位件数（既定: 10）
 *   - normalize {boolean|Object} true で既定正規化、false で無効、または NormalizeOptions オブジェクト（既定: true）
 *   利用側での引数 JSDoc 型補完例:
 *   `@type {{ algorithm?: "levenshtein" | "jaro-winkler" | "bigram", maxDistance?: number, minScore?: number, topK?: number, normalize?: boolean | { nfkc?: boolean, lowercase?: boolean, removeSpaces?: boolean, removePunctuation?: boolean, stripCorporateType?: boolean, unifyKana?: boolean, unifyVariants?: boolean, customMap?: Record<string, string> } }}`
 * @return {Object[]} FuzzySearchResult オブジェクトの配列。
 *   各要素のプロパティ: { index: number, value: string, score: number, distance: number | null }
 *   利用側での戻り値 JSDoc 型上書き例:
 *   `@type {Array<{ index: number, value: string, score: number, distance: number | null }>}`
 *   `const hits = Fuzzy.fuzzySearch("さいだーらぼ", candidates, opts);`
 */
export function fuzzySearch(
  query: string,
  candidates: string[],
  options?: object,
): object[] {
  return coreFuzzySearch(
    query,
    candidates,
    options as FuzzySearchOptions | undefined,
  );
}

/**
 * 候補配列の正規化を 1 回だけ事前計算し、複数クエリで高速に使い回せるサーチャーオブジェクトを生成します。
 * 10,000 件マスタへの連続突合などで正規化コストを大幅に削減できます。
 *
 * @param {string[]} candidates 検索対象の候補文字列配列。
 * @param {Object} [options] FuzzySearchOptions オブジェクト（fuzzySearch と同一構造、省略可）。
 *   利用側での引数 JSDoc 型補完例:
 *   `@type {{ algorithm?: "levenshtein" | "jaro-winkler" | "bigram", maxDistance?: number, minScore?: number, topK?: number, normalize?: boolean | { nfkc?: boolean, lowercase?: boolean, removeSpaces?: boolean, removePunctuation?: boolean, stripCorporateType?: boolean, unifyKana?: boolean, unifyVariants?: boolean, customMap?: Record<string, string> } }}`
 * @return {Object} FuzzySearcher オブジェクト。
 *   プロパティ・メソッド:
 *   - size {number} 登録候補件数（読み取り専用・getter のみ / readonly）
 *   - search(query, overrideOptions?) -> FuzzySearchResult[]
 *       overrideOptions は `{ algorithm?, maxDistance?, minScore?, topK? }` のみ上書き可能（`normalize` は事前計算済みのため上書き不可）
 *   - match(query, overrideOptions?) -> FuzzySearchResult | null
 *       overrideOptions は `{ algorithm?, maxDistance?, minScore? }` のみ上書き可能（`normalize` 上書き不可、`topK` は 1 固定のため無効）
 *   - matchMany(queries, overrideOptions?) -> Array<FuzzySearchResult | null>
 *       overrideOptions は `{ algorithm?, maxDistance?, minScore? }` のみ上書き可能（`normalize` 上書き不可、`topK` は 1 固定のため無効）
 *   利用側での戻り値 JSDoc 型上書き例:
 *   `@type {{ readonly size: number, search: (q: string, opts?: { algorithm?: "levenshtein" | "jaro-winkler" | "bigram", maxDistance?: number, minScore?: number, topK?: number }) => Array<{ index: number, value: string, score: number, distance: number | null }>, match: (q: string, opts?: { algorithm?: "levenshtein" | "jaro-winkler" | "bigram", maxDistance?: number, minScore?: number }) => ({ index: number, value: string, score: number, distance: number | null } | null), matchMany: (qs: string[], opts?: { algorithm?: "levenshtein" | "jaro-winkler" | "bigram", maxDistance?: number, minScore?: number }) => Array<{ index: number, value: string, score: number, distance: number | null } | null> }}`
 *   `const searcher = Fuzzy.createFuzzySearcher(candidates, opts);`
 */
export function createFuzzySearcher(
  candidates: string[],
  options?: object,
): object {
  return coreCreateFuzzySearcher(
    candidates,
    options as FuzzySearchOptions | undefined,
  );
}

/**
 * スプレッドシートの 2 次元配列マスタ（getValues() の戻り値等）に対して、複数クエリを一括ファジー VLOOKUP します。
 *
 * @param {string[]} queries 照合したいクエリ文字列の配列。
 * @param {Object[]} masterRows 2 次元配列（Array<Array<*>>、例: sheet.getRange("A2:C100").getValues()）。
 *   利用側での引数 JSDoc 型補完例: `@type {any[][]}`
 * @param {Object} [options] FuzzyLookupOptions オブジェクト（FuzzySearchOptions から `topK` を除いた構成に以下を追加。内部で `match` を使うため `topK` は無効、省略可）。
 *   追加プロパティ:
 *   - keyColumn {number} マスタ配列の照合キー列インデックス（0 始まり、既定: 0）
 *   - valueColumn {number} 取り出す値列インデックス（省略時は一致した行配列全体を value に格納）
 *   利用側での引数 JSDoc 型補完例:
 *   `@type {{ algorithm?: "levenshtein" | "jaro-winkler" | "bigram", maxDistance?: number, minScore?: number, normalize?: boolean | { nfkc?: boolean, lowercase?: boolean, removeSpaces?: boolean, removePunctuation?: boolean, stripCorporateType?: boolean, unifyKana?: boolean, unifyVariants?: boolean, customMap?: Record<string, string> }, keyColumn?: number, valueColumn?: number }}`
 * @return {Object[]} FuzzyLookupHit オブジェクトの配列（`matched` による判別可能ユニオン）。
 *   - 一致時 (`matched: true`): `{ query: string, matched: true, rowIndex: number, matchedKey: string, value: any, row: any[], score: number, distance: number | null }`
 *   - 不一致時 (`matched: false`): `{ query: string, matched: false, rowIndex: null, matchedKey: null, value: null, row: null, score: null, distance: null }`
 *   利用側での戻り値 JSDoc 型上書き例:
 *   `@type {Array<{ query: string, matched: true, rowIndex: number, matchedKey: string, value: any, row: any[], score: number, distance: number | null } | { query: string, matched: false, rowIndex: null, matchedKey: null, value: null, row: null, score: null, distance: null }>}`
 *   `const results = Fuzzy.fuzzyLookup(queries, masterRows, opts);`
 */
export function fuzzyLookup(
  queries: string[],
  masterRows: object[],
  options?: object,
): object[] {
  return coreFuzzyLookup(
    queries,
    masterRows as unknown as unknown[][],
    options as FuzzyLookupOptions | undefined,
  );
}

/**
 * スプレッドシートの指定範囲（1 列）から重複グループを検出し、出力先範囲へグループ ID（"G001" 等）を一括書き戻します。
 *
 * @param {Object} sourceRange 読み込み元の SpreadsheetApp.Range オブジェクト（1 列分、例: sheet.getRange("A2:A1001")）。
 *   ※GAS ライブラリ制約のため型は Object に丸めています。
 *   利用側での引数 JSDoc 型補完例: `@type {GoogleAppsScript.Spreadsheet.Range}`
 * @param {Object} outputRange 書き戻し先の SpreadsheetApp.Range オブジェクト（sourceRange と同じ行数・1 列分、例: sheet.getRange("B2:B1001")）。
 *   ※GAS ライブラリ制約のため型は Object に丸めています。
 *   利用側での引数 JSDoc 型補完例: `@type {GoogleAppsScript.Spreadsheet.Range}`
 * @param {Object} [options] AnnotateDuplicateGroupsOptions オブジェクト（省略可）。
 *   利用側での引数 JSDoc 型補完例:
 *   `@type {{ algorithm?: "levenshtein" | "jaro-winkler" | "bigram", maxDistance?: number, minScore?: number, limit?: number, normalize?: boolean | { nfkc?: boolean, lowercase?: boolean, removeSpaces?: boolean, removePunctuation?: boolean, stripCorporateType?: boolean, unifyKana?: boolean, unifyVariants?: boolean, customMap?: Record<string, string> }, prefix?: string, padLength?: number, emptyValue?: string }}`
 * @return {Object} 実行サマリーオブジェクト: { totalRows: number, groupCount: number, duplicateRows: number }。
 *   利用側での戻り値 JSDoc 型上書き例:
 *   `@type {{ totalRows: number, groupCount: number, duplicateRows: number }}`
 *   `const summary = Fuzzy.annotateRangeDuplicates(sourceRange, outputRange, opts);`
 */
export function annotateRangeDuplicates(
  sourceRange: object,
  outputRange: object,
  options?: object,
): object {
  const src = sourceRange as GoogleAppsScript.Spreadsheet.Range;
  const dst = outputRange as GoogleAppsScript.Spreadsheet.Range;
  const opts = (options as AnnotateDuplicateGroupsOptions | undefined) ?? {};
  const emptyValue = opts.emptyValue ?? "";

  const values = src.getValues().map((row) => String(row[0] ?? ""));
  const labels = coreAnnotateDuplicateGroups(values, opts);
  dst.setValues(labels.map((label) => [label]));

  const uniqueGroups = new Set<string>();
  let duplicateRows = 0;
  for (const label of labels) {
    if (label !== emptyValue) {
      uniqueGroups.add(label);
      duplicateRows++;
    }
  }

  return {
    totalRows: values.length,
    groupCount: uniqueGroups.size,
    duplicateRows,
  };
}

/**
 * スプレッドシートのクエリ列 Range とマスタ Range をファジー突合し、出力先 Range（3 列: [取得値, 一致キー, スコア]）へ一括書き戻します。
 *
 * @param {Object} queryRange 照合元クエリ列の SpreadsheetApp.Range オブジェクト（1 列分、例: sheet.getRange("A2:A501")）。
 *   ※GAS ライブラリ制約のため型は Object に丸めています。
 *   利用側での引数 JSDoc 型補完例: `@type {GoogleAppsScript.Spreadsheet.Range}`
 * @param {Object} masterRange 照合先マスタ表の SpreadsheetApp.Range オブジェクト（複数列可、例: masterSheet.getRange("A2:D1001")）。
 *   ※GAS ライブラリ制約のため型は Object に丸めています。
 *   利用側での引数 JSDoc 型補完例: `@type {GoogleAppsScript.Spreadsheet.Range}`
 * @param {Object} outputRange 書き戻し先の SpreadsheetApp.Range オブジェクト（queryRange と同じ行数・3 列分: [取得値, 一致キー, スコア]）。
 *   ※GAS ライブラリ制約のため型は Object に丸めています。
 *   利用側での引数 JSDoc 型補完例: `@type {GoogleAppsScript.Spreadsheet.Range}`
 * @param {Object} [options] FuzzyLookupOptions オブジェクト（FuzzySearchOptions から `topK` を除いた構成 + `keyColumn` / `valueColumn`。内部で `match` を使うため `topK` は無効、省略可）。
 *   利用側での引数 JSDoc 型補完例:
 *   `@type {{ algorithm?: "levenshtein" | "jaro-winkler" | "bigram", maxDistance?: number, minScore?: number, normalize?: boolean | { nfkc?: boolean, lowercase?: boolean, removeSpaces?: boolean, removePunctuation?: boolean, stripCorporateType?: boolean, unifyKana?: boolean, unifyVariants?: boolean, customMap?: Record<string, string> }, keyColumn?: number, valueColumn?: number }}`
 * @return {Object} 実行サマリーオブジェクト: { totalQueries: number, matchedCount: number, unmatchedCount: number }。
 *   利用側での戻り値 JSDoc 型上書き例:
 *   `@type {{ totalQueries: number, matchedCount: number, unmatchedCount: number }}`
 *   `const summary = Fuzzy.fuzzyLookupRange(queryRange, masterRange, outputRange, opts);`
 */
export function fuzzyLookupRange(
  queryRange: object,
  masterRange: object,
  outputRange: object,
  options?: object,
): object {
  const qRange = queryRange as GoogleAppsScript.Spreadsheet.Range;
  const mRange = masterRange as GoogleAppsScript.Spreadsheet.Range;
  const oRange = outputRange as GoogleAppsScript.Spreadsheet.Range;

  const queries = qRange.getValues().map((row) => String(row[0] ?? ""));
  const masterRows = mRange.getValues();
  const hits = coreFuzzyLookup(
    queries,
    masterRows,
    options as FuzzyLookupOptions | undefined,
  );

  let matchedCount = 0;
  const rowsToWrite = hits.map((hit) => {
    if (hit.matched) matchedCount++;
    const outVal = Array.isArray(hit.value)
      ? JSON.stringify(hit.value)
      : (hit.value ?? "");
    return [outVal, hit.matchedKey ?? "", hit.score ?? ""];
  });

  oRange.setValues(rowsToWrite);

  return {
    totalQueries: queries.length,
    matchedCount,
    unmatchedCount: queries.length - matchedCount,
  };
}
