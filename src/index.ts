import { type NormalizeOptions, normalizeText } from "./normalize.ts";
import { WASM_BASE64, WASM_BYTE_LENGTH } from "./wasm-binary.ts";

export { type NormalizeOptions, normalizeText } from "./normalize.ts";

export type SimilarityAlgorithm = "levenshtein" | "jaro-winkler" | "bigram";

export interface WasmCoreExports {
  memory: WebAssembly.Memory;
  add(a: number, b: number): number;
  alloc_u16(len: number): number;
  dealloc_u16(ptr: number, len: number): void;
  alloc_u32(len: number): number;
  dealloc_u32(ptr: number, len: number): void;
  levenshtein(ptrA: number, lenA: number, ptrB: number, lenB: number): number;
  jaro_winkler(ptrA: number, lenA: number, ptrB: number, lenB: number): number;
  bigram_dice(ptrA: number, lenA: number, ptrB: number, lenB: number): number;
  count_similar_pairs(
    bufPtr: number,
    bufLen: number,
    offsetsPtr: number,
    lengthsPtr: number,
    count: number,
    maxDist: number,
  ): number;
  find_duplicate_pairs_levenshtein(
    bufPtr: number,
    bufLen: number,
    offsetsPtr: number,
    lengthsPtr: number,
    count: number,
    maxDist: number,
    outPtr: number,
    maxResults: number,
  ): number;
  find_duplicate_pairs_jaro_winkler(
    bufPtr: number,
    bufLen: number,
    offsetsPtr: number,
    lengthsPtr: number,
    count: number,
    minScore10000: number,
    outPtr: number,
    maxResults: number,
  ): number;
  find_duplicate_pairs_bigram(
    bufPtr: number,
    bufLen: number,
    offsetsPtr: number,
    lengthsPtr: number,
    count: number,
    minScore10000: number,
    outPtr: number,
    maxResults: number,
  ): number;
  search_candidates(
    queryPtr: number,
    queryLen: number,
    bufPtr: number,
    bufLen: number,
    offsetsPtr: number,
    lengthsPtr: number,
    count: number,
    algorithm: number,
    threshold: number,
    outPtr: number,
    maxResults: number,
  ): number;
}

export interface WasmLoadMetrics {
  byteLength: number;
  decodeMs: number;
  compileMs: number;
  instantiateMs: number;
  totalMs: number;
}

export interface DuplicatePair {
  indexA: number;
  indexB: number;
  valueA: string;
  valueB: string;
  /** 0.0 ..= 1.0 の正規化類似度 */
  score: number;
  /** algorithm === "levenshtein" のときの編集距離（それ以外は null） */
  distance: number | null;
}

export interface FindDuplicatesOptions {
  /** 使用するアルゴリズム (default: "levenshtein") */
  algorithm?: SimilarityAlgorithm;
  /** algorithm === "levenshtein" 時の許容編集距離上限 (default: 2) */
  maxDistance?: number;
  /** algorithm === "jaro-winkler" | "bigram" 時の最小スコア 0.0..=1.0 (default: 0.85) */
  minScore?: number;
  /** 返却する最大ペア数 (default: 1000) */
  limit?: number;
  /** 比較前の表記ゆれ正規化設定 (default: false / true で既定正規化) */
  normalize?: boolean | NormalizeOptions;
}

export interface DuplicateGroup {
  /** 同一グループに属する元配列のインデックス一覧（昇順） */
  indices: number[];
  /** 元配列の値一覧 */
  values: string[];
  /** 代表値（最初の要素） */
  representative: string;
}

export interface AnnotateDuplicateGroupsOptions extends FindDuplicatesOptions {
  /** グループ ID の接頭辞 (default: "G") */
  prefix?: string;
  /** 連番のゼロ埋め桁数 (default: 3 -> "G001") */
  padLength?: number;
  /** 単独（重複なし）行に割り当てる値 (default: "") */
  emptyValue?: string;
}

export interface FuzzySearchOptions {
  /** 使用するアルゴリズム (default: "jaro-winkler") */
  algorithm?: SimilarityAlgorithm;
  /** algorithm === "levenshtein" 時の許容編集距離上限 (default: 3) */
  maxDistance?: number;
  /** algorithm === "jaro-winkler" | "bigram" 時の最小スコア 0.0..=1.0 (default: 0.7) */
  minScore?: number;
  /** 返却する上位件数 (default: 10) */
  topK?: number;
  /** 比較前の表記ゆれ正規化設定 (default: true) */
  normalize?: boolean | NormalizeOptions;
}

export interface FuzzySearchResult {
  index: number;
  value: string;
  score: number;
  distance: number | null;
}

export interface FuzzySearcher {
  /** 登録されている候補件数 */
  readonly size: number;
  /** 1つのクエリで候補から上位 topK 件をファジー検索する */
  search(
    query: string,
    overrideOptions?: Omit<FuzzySearchOptions, "normalize">,
  ): FuzzySearchResult[];
  /** 最も類似度の高い 1 件のみ返す（見つからない場合は null） */
  match(
    query: string,
    overrideOptions?: Omit<FuzzySearchOptions, "normalize" | "topK">,
  ): FuzzySearchResult | null;
  /** 複数クエリを一括で最上位 1 件ずつ突合する */
  matchMany(
    queries: readonly string[],
    overrideOptions?: Omit<FuzzySearchOptions, "normalize" | "topK">,
  ): (FuzzySearchResult | null)[];
}

export interface FuzzyLookupOptions extends Omit<FuzzySearchOptions, "topK"> {
  /** マスタ 2 次元配列のうち照合キーとして使う列インデックス (0-based, default: 0) */
  keyColumn?: number;
  /** 戻り値として取り出す列インデックス (省略時は行全体配列を返す) */
  valueColumn?: number;
}

export interface FuzzyLookupHit<TRow = unknown[]> {
  query: string;
  matched: boolean;
  rowIndex: number | null;
  matchedKey: string | null;
  value: unknown;
  row: TRow | null;
  score: number | null;
  distance: number | null;
}

/**
 * GAS (Utilities.base64Decode) と Node.js / Browser の双方で動作する Base64 -> Uint8Array デコーダ。
 * GAS の Utilities.base64Decode() は符号付きバイト (-128..127) を返すため & 0xff で正規化する。
 */
export const decodeBase64ToBytes = (
  base64: string,
): Uint8Array<ArrayBuffer> => {
  if (
    typeof Utilities !== "undefined" &&
    typeof Utilities.base64Decode === "function"
  ) {
    const signed = Utilities.base64Decode(base64);
    const bytes = new Uint8Array(new ArrayBuffer(signed.length));
    for (let i = 0; i < signed.length; i++) {
      bytes[i] = signed[i] & 0xff;
    }
    return bytes;
  }

  if (typeof Buffer !== "undefined") {
    const buf = Buffer.from(base64, "base64");
    const ab = new ArrayBuffer(buf.byteLength);
    new Uint8Array(ab).set(buf);
    return new Uint8Array(ab);
  }

  const bin = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
};

let cachedExports: WasmCoreExports | null = null;

export const createWasmInstance = (): {
  exports: WasmCoreExports;
  metrics: WasmLoadMetrics;
} => {
  const t0 = Date.now();
  const bytes = decodeBase64ToBytes(WASM_BASE64);
  const t1 = Date.now();
  const module = new WebAssembly.Module(bytes);
  const t2 = Date.now();
  const instance = new WebAssembly.Instance(module);
  const t3 = Date.now();

  return {
    exports: instance.exports as unknown as WasmCoreExports,
    metrics: {
      byteLength: WASM_BYTE_LENGTH,
      decodeMs: t1 - t0,
      compileMs: t2 - t1,
      instantiateMs: t3 - t2,
      totalMs: t3 - t0,
    },
  };
};

export const getWasmExports = (): WasmCoreExports => {
  if (!cachedExports) {
    cachedExports = createWasmInstance().exports;
  }
  return cachedExports;
};

const resolveNormalized = (
  items: readonly string[],
  normalizeOpt: boolean | NormalizeOptions | undefined,
): readonly string[] => {
  if (!normalizeOpt) return items;
  const opts = normalizeOpt === true ? {} : normalizeOpt;
  return items.map((s) => normalizeText(s, opts));
};

const packStringsToWasm = (
  wasm: WasmCoreExports,
  items: readonly string[],
): {
  bufPtr: number;
  totalChars: number;
  offsetsPtr: number;
  lengthsPtr: number;
  count: number;
} => {
  const count = items.length;
  let totalChars = 0;
  for (let i = 0; i < count; i++) {
    totalChars += items[i].length;
  }

  const bufPtr = wasm.alloc_u16(totalChars);
  const offsetsPtr = wasm.alloc_u32(count);
  const lengthsPtr = wasm.alloc_u32(count);

  const bufView = new Uint16Array(wasm.memory.buffer, bufPtr, totalChars);
  const offsetsView = new Uint32Array(wasm.memory.buffer, offsetsPtr, count);
  const lengthsView = new Uint32Array(wasm.memory.buffer, lengthsPtr, count);

  let offset = 0;
  for (let i = 0; i < count; i++) {
    const str = items[i];
    const len = str.length;
    offsetsView[i] = offset;
    lengthsView[i] = len;
    for (let k = 0; k < len; k++) {
      bufView[offset + k] = str.charCodeAt(k);
    }
    offset += len;
  }

  return { bufPtr, totalChars, offsetsPtr, lengthsPtr, count };
};

const freePackedStrings = (
  wasm: WasmCoreExports,
  packed: {
    bufPtr: number;
    totalChars: number;
    offsetsPtr: number;
    lengthsPtr: number;
    count: number;
  },
): void => {
  wasm.dealloc_u16(packed.bufPtr, packed.totalChars);
  wasm.dealloc_u32(packed.offsetsPtr, packed.count);
  wasm.dealloc_u32(packed.lengthsPtr, packed.count);
};

const callPairMetric = (
  a: string,
  b: string,
  fn: (
    wasm: WasmCoreExports,
    ptrA: number,
    lenA: number,
    ptrB: number,
    lenB: number,
  ) => number,
): number => {
  const wasm = getWasmExports();
  const lenA = a.length;
  const lenB = b.length;
  const ptrA = wasm.alloc_u16(lenA);
  const ptrB = wasm.alloc_u16(lenB);

  try {
    if (lenA > 0) {
      const viewA = new Uint16Array(wasm.memory.buffer, ptrA, lenA);
      for (let i = 0; i < lenA; i++) viewA[i] = a.charCodeAt(i);
    }
    if (lenB > 0) {
      const viewB = new Uint16Array(wasm.memory.buffer, ptrB, lenB);
      for (let i = 0; i < lenB; i++) viewB[i] = b.charCodeAt(i);
    }
    return fn(wasm, ptrA, lenA, ptrB, lenB);
  } finally {
    wasm.dealloc_u16(ptrA, lenA);
    wasm.dealloc_u16(ptrB, lenB);
  }
};

/** Rust Wasm 版のレーベンシュタイン距離 */
export const levenshtein = (a: string, b: string): number => {
  return callPairMetric(a, b, (w, pA, lA, pB, lB) =>
    w.levenshtein(pA, lA, pB, lB),
  );
};

/** Rust Wasm 版の Jaro-Winkler 類似度 (0.0 ..= 1.0) */
export const jaroWinkler = (a: string, b: string): number => {
  return callPairMetric(a, b, (w, pA, lA, pB, lB) =>
    w.jaro_winkler(pA, lA, pB, lB),
  );
};

/** Rust Wasm 版の 2-gram (Bigram) Dice 類似度 (0.0 ..= 1.0) */
export const bigramDice = (a: string, b: string): number => {
  return callPairMetric(a, b, (w, pA, lA, pB, lB) =>
    w.bigram_dice(pA, lA, pB, lB),
  );
};

/** 2文字列の正規化類似度 (0.0 ..= 1.0) */
export const similarity = (
  a: string,
  b: string,
  algorithm: SimilarityAlgorithm = "jaro-winkler",
): number => {
  if (algorithm === "jaro-winkler") return jaroWinkler(a, b);
  if (algorithm === "bigram") return bigramDice(a, b);
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return 1 - levenshtein(a, b) / maxLen;
};

/**
 * スプレッドシート列などの配列から重複・類似候補ペアを一括検出する
 */
export const findDuplicates = (
  items: readonly string[],
  options: FindDuplicatesOptions = {},
): DuplicatePair[] => {
  const {
    algorithm = "levenshtein",
    maxDistance = 2,
    minScore = 0.85,
    limit = 1000,
    normalize = false,
  } = options;

  if (items.length < 2 || limit <= 0) return [];

  const target = resolveNormalized(items, normalize);
  const wasm = getWasmExports();
  const packed = packStringsToWasm(wasm, target);
  const outPtr = wasm.alloc_u32(limit * 3);

  try {
    const scoreThreshold = Math.round(
      Math.min(1, Math.max(0, minScore)) * 10000,
    );
    let written: number;
    if (algorithm === "levenshtein") {
      written = wasm.find_duplicate_pairs_levenshtein(
        packed.bufPtr,
        packed.totalChars,
        packed.offsetsPtr,
        packed.lengthsPtr,
        packed.count,
        maxDistance,
        outPtr,
        limit,
      );
    } else if (algorithm === "jaro-winkler") {
      written = wasm.find_duplicate_pairs_jaro_winkler(
        packed.bufPtr,
        packed.totalChars,
        packed.offsetsPtr,
        packed.lengthsPtr,
        packed.count,
        scoreThreshold,
        outPtr,
        limit,
      );
    } else {
      written = wasm.find_duplicate_pairs_bigram(
        packed.bufPtr,
        packed.totalChars,
        packed.offsetsPtr,
        packed.lengthsPtr,
        packed.count,
        scoreThreshold,
        outPtr,
        limit,
      );
    }

    const outView = new Uint32Array(wasm.memory.buffer, outPtr, written * 3);
    const pairs: DuplicatePair[] = [];

    for (let k = 0; k < written; k++) {
      const indexA = outView[k * 3];
      const indexB = outView[k * 3 + 1];
      const metric = outView[k * 3 + 2];

      if (algorithm === "levenshtein") {
        const maxLen = Math.max(target[indexA].length, target[indexB].length);
        const score =
          maxLen === 0 ? 1 : Number((1 - metric / maxLen).toFixed(4));
        pairs.push({
          indexA,
          indexB,
          valueA: items[indexA],
          valueB: items[indexB],
          score,
          distance: metric,
        });
      } else {
        pairs.push({
          indexA,
          indexB,
          valueA: items[indexA],
          valueB: items[indexB],
          score: Number((metric / 10000).toFixed(4)),
          distance: null,
        });
      }
    }

    pairs.sort((x, y) => y.score - x.score);
    return pairs;
  } finally {
    wasm.dealloc_u32(outPtr, limit * 3);
    freePackedStrings(wasm, packed);
  }
};

/**
 * 類似ペアを Union-Find で連結クラスタリングし、名寄せグループ配列を返す
 */
export const groupDuplicates = (
  items: readonly string[],
  options: FindDuplicatesOptions = {},
): DuplicateGroup[] => {
  const pairs = findDuplicates(items, options);
  if (pairs.length === 0) return [];

  const parent = new Map<number, number>();
  const find = (x: number): number => {
    let curr = x;
    while (parent.has(curr) && parent.get(curr) !== curr) {
      curr = parent.get(curr) as number;
    }
    let node = x;
    while (parent.has(node) && parent.get(node) !== curr) {
      const next = parent.get(node) as number;
      parent.set(node, curr);
      node = next;
    }
    return curr;
  };
  const union = (a: number, b: number): void => {
    if (!parent.has(a)) parent.set(a, a);
    if (!parent.has(b)) parent.set(b, b);
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) {
      if (ra < rb) parent.set(rb, ra);
      else parent.set(ra, rb);
    }
  };

  for (const pair of pairs) {
    union(pair.indexA, pair.indexB);
  }

  const buckets = new Map<number, number[]>();
  for (const idx of parent.keys()) {
    const root = find(idx);
    const list = buckets.get(root);
    if (list) list.push(idx);
    else buckets.set(root, [idx]);
  }

  const groups: DuplicateGroup[] = [];
  for (const indices of buckets.values()) {
    indices.sort((a, b) => a - b);
    const values = indices.map((i) => items[i]);
    groups.push({
      indices,
      values,
      representative: values[0],
    });
  }

  groups.sort((a, b) => a.indices[0] - b.indices[0]);
  return groups;
};

/**
 * 元の配列と同じ長さの重複グループ ID 配列を生成する（スプレッドシートの隣列への書き戻し向け）
 * 例: ["G001", "G001", "", "G002", "G002"]
 */
export const annotateDuplicateGroups = (
  items: readonly string[],
  options: AnnotateDuplicateGroupsOptions = {},
): string[] => {
  const { prefix = "G", padLength = 3, emptyValue = "", ...findOpts } = options;
  const labels = new Array<string>(items.length).fill(emptyValue);
  const groups = groupDuplicates(items, findOpts);

  for (let g = 0; g < groups.length; g++) {
    const id = `${prefix}${String(g + 1).padStart(padLength, "0")}`;
    for (const idx of groups[g].indices) {
      labels[idx] = id;
    }
  }

  return labels;
};

const searchNormalizedCandidates = (
  normalizedQuery: string,
  candidates: readonly string[],
  normalizedCandidates: readonly string[],
  algorithm: SimilarityAlgorithm,
  maxDistance: number,
  minScore: number,
  topK: number,
): FuzzySearchResult[] => {
  if (candidates.length === 0 || topK <= 0) return [];

  const wasm = getWasmExports();
  const packed = packStringsToWasm(wasm, normalizedCandidates);
  const queryLen = normalizedQuery.length;
  const queryPtr = wasm.alloc_u16(queryLen);
  const maxRaw = candidates.length;
  const outPtr = wasm.alloc_u32(maxRaw * 2);

  try {
    if (queryLen > 0) {
      const qView = new Uint16Array(wasm.memory.buffer, queryPtr, queryLen);
      for (let i = 0; i < queryLen; i++) {
        qView[i] = normalizedQuery.charCodeAt(i);
      }
    }

    const algoCode =
      algorithm === "levenshtein" ? 0 : algorithm === "jaro-winkler" ? 1 : 2;
    const threshold =
      algorithm === "levenshtein"
        ? maxDistance
        : Math.round(Math.min(1, Math.max(0, minScore)) * 10000);

    const written = wasm.search_candidates(
      queryPtr,
      queryLen,
      packed.bufPtr,
      packed.totalChars,
      packed.offsetsPtr,
      packed.lengthsPtr,
      packed.count,
      algoCode,
      threshold,
      outPtr,
      maxRaw,
    );

    const outView = new Uint32Array(wasm.memory.buffer, outPtr, written * 2);
    const results: FuzzySearchResult[] = [];

    for (let k = 0; k < written; k++) {
      const index = outView[k * 2];
      const metric = outView[k * 2 + 1];
      if (algorithm === "levenshtein") {
        const maxLen = Math.max(
          normalizedQuery.length,
          normalizedCandidates[index].length,
        );
        const score =
          maxLen === 0 ? 1 : Number((1 - metric / maxLen).toFixed(4));
        results.push({
          index,
          value: candidates[index],
          score,
          distance: metric,
        });
      } else {
        results.push({
          index,
          value: candidates[index],
          score: Number((metric / 10000).toFixed(4)),
          distance: null,
        });
      }
    }

    results.sort((x, y) => y.score - x.score);
    return results.slice(0, topK);
  } finally {
    wasm.dealloc_u16(queryPtr, queryLen);
    wasm.dealloc_u32(outPtr, maxRaw * 2);
    freePackedStrings(wasm, packed);
  }
};

/**
 * 1つの検索クエリに対して候補配列からファジー検索し、類似度上位 topK 件を返す
 */
export const fuzzySearch = (
  query: string,
  candidates: readonly string[],
  options: FuzzySearchOptions = {},
): FuzzySearchResult[] => {
  const {
    algorithm = "jaro-winkler",
    maxDistance = 3,
    minScore = 0.7,
    topK = 10,
    normalize = true,
  } = options;

  if (candidates.length === 0 || topK <= 0) return [];

  const normalizedQuery = normalize
    ? normalizeText(query, normalize === true ? {} : normalize)
    : query;
  const target = resolveNormalized(candidates, normalize);

  return searchNormalizedCandidates(
    normalizedQuery,
    candidates,
    target,
    algorithm,
    maxDistance,
    minScore,
    topK,
  );
};

/**
 * 候補配列の正規化を 1 回だけ事前計算し、複数クエリで高速に使い回せるファジーサーチャーを生成する
 */
export const createFuzzySearcher = (
  candidates: readonly string[],
  options: FuzzySearchOptions = {},
): FuzzySearcher => {
  const defaultAlgorithm = options.algorithm ?? "jaro-winkler";
  const defaultMaxDistance = options.maxDistance ?? 3;
  const defaultMinScore = options.minScore ?? 0.7;
  const defaultTopK = options.topK ?? 10;
  const normalizeOpt = options.normalize ?? true;

  const original = candidates.slice();
  const normalizedCandidates = resolveNormalized(original, normalizeOpt);
  const normObj = normalizeOpt === true ? {} : normalizeOpt;

  const normalizeQuery = (query: string): string =>
    normalizeOpt ? normalizeText(query, normObj || {}) : query;

  const search: FuzzySearcher["search"] = (query, overrideOptions = {}) => {
    return searchNormalizedCandidates(
      normalizeQuery(query),
      original,
      normalizedCandidates,
      overrideOptions.algorithm ?? defaultAlgorithm,
      overrideOptions.maxDistance ?? defaultMaxDistance,
      overrideOptions.minScore ?? defaultMinScore,
      overrideOptions.topK ?? defaultTopK,
    );
  };

  const match: FuzzySearcher["match"] = (query, overrideOptions = {}) => {
    const hits = search(query, { ...overrideOptions, topK: 1 });
    return hits.length > 0 ? hits[0] : null;
  };

  const matchMany: FuzzySearcher["matchMany"] = (
    queries,
    overrideOptions = {},
  ) => {
    return queries.map((q) => match(q, overrideOptions));
  };

  return {
    get size() {
      return original.length;
    },
    search,
    match,
    matchMany,
  };
};

/**
 * スプレッドシート 2 次元配列マスタに対する一括ファジー VLOOKUP ヘルパー
 * 内部で createFuzzySearcher を 1 回だけ構築し、全クエリを高速突合する
 */
export const fuzzyLookup = <TRow extends readonly unknown[] = unknown[]>(
  queries: readonly string[],
  masterRows: readonly TRow[],
  options: FuzzyLookupOptions = {},
): FuzzyLookupHit<TRow>[] => {
  const { keyColumn = 0, valueColumn, ...searchOpts } = options;
  const keys = masterRows.map((row) => String(row[keyColumn] ?? ""));
  const searcher = createFuzzySearcher(keys, searchOpts);

  return queries.map((query) => {
    const hit = searcher.match(query);
    if (!hit) {
      return {
        query,
        matched: false,
        rowIndex: null,
        matchedKey: null,
        value: null,
        row: null,
        score: null,
        distance: null,
      };
    }

    const row = masterRows[hit.index];
    return {
      query,
      matched: true,
      rowIndex: hit.index,
      matchedKey: hit.value,
      value: valueColumn === undefined ? row : (row[valueColumn] ?? null),
      row,
      score: hit.score,
      distance: hit.distance,
    };
  });
};
