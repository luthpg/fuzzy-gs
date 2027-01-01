import { describe, expect, it } from "vitest";
import {
  annotateDuplicateGroups,
  bigramDice,
  createFuzzySearcher,
  createWasmInstance,
  findDuplicates,
  fuzzyLookup,
  fuzzySearch,
  groupDuplicates,
  jaroWinkler,
  levenshtein,
  normalizeText,
  similarity,
} from "../src/index.ts";

describe("fuzzy-gs: Rust + Wasm fuzzy & deduplication library", () => {
  it("loads and compiles inline Wasm synchronously", () => {
    const { metrics } = createWasmInstance();
    expect(metrics.byteLength).toBeGreaterThan(0);
    expect(levenshtein("abc", "abd")).toBe(1);
  });

  it("normalizes Japanese company names, kana, variants, and custom rules", () => {
    expect(
      normalizeText("株式会社　サイダー・ラボ（東京）", {
        stripCorporateType: true,
        unifyKana: true,
      }),
    ).toBe("さいだーらぼ東京");

    expect(
      normalizeText("髙橋 齋藤 渡邉 﨑山 𠮷田", {
        unifyVariants: true,
      }),
    ).toBe("高橋斉藤渡辺崎山吉田");

    expect(
      normalizeText("Cider Labs Inc.", {
        customMap: { "inc.": "" },
      }),
    ).toBe("ciderlabs");
  });

  it("computes Levenshtein distance accurately via Rust Wasm", () => {
    expect(levenshtein("株式会社サイダーラボ", "株式会社サイダラボ")).toBe(1);
    expect(levenshtein("kitten", "sitting")).toBe(3);
    expect(levenshtein("", "abc")).toBe(3);
    expect(levenshtein("同一文字列", "同一文字列")).toBe(0);
  });

  it("computes Jaro-Winkler and Bigram Dice similarity accurately", () => {
    expect(jaroWinkler("サイダーラボ", "サイダーラボ")).toBe(1);
    expect(jaroWinkler("", "abc")).toBe(0);
    expect(jaroWinkler("サイダーラボ", "サイダラボ")).toBeGreaterThan(0.9);
    expect(similarity("株式会社A", "株式会社A", "levenshtein")).toBe(1);

    expect(
      bigramDice("東京都渋谷区道玄坂1-2-3", "渋谷区道玄坂1-2-3"),
    ).toBeGreaterThan(0.8);
    expect(bigramDice("山田太郎", "太郎山田")).toBeGreaterThan(0.6);
  });

  it("finds duplicate pairs and clusters them across kana and kanji variants", () => {
    const customers = [
      "株式会社 サイダー・ラボ",
      "(株)さいだーらぼ",
      "株式会社サイダラボ",
      "髙橋 齋藤",
      "高橋 斉藤",
      "全く関係ない企業名",
    ];

    const groups = groupDuplicates(customers, {
      algorithm: "levenshtein",
      maxDistance: 1,
      normalize: {
        stripCorporateType: true,
        unifyKana: true,
        unifyVariants: true,
      },
    });
    expect(groups).toHaveLength(2);
    expect(groups[0].indices).toEqual([0, 1, 2]);
    expect(groups[1].indices).toEqual([3, 4]);

    const labels = annotateDuplicateGroups(customers, {
      algorithm: "levenshtein",
      maxDistance: 1,
      prefix: "DUP-",
      padLength: 2,
      normalize: {
        stripCorporateType: true,
        unifyKana: true,
        unifyVariants: true,
      },
    });
    expect(labels).toEqual([
      "DUP-01",
      "DUP-01",
      "DUP-01",
      "DUP-02",
      "DUP-02",
      "",
    ]);
  });

  it("finds duplicate addresses with Bigram algorithm", () => {
    const addresses = [
      "東京都渋谷区道玄坂1-2-3",
      "渋谷区道玄坂1-2-3",
      "千葉県千葉市美浜区高浜1-1",
    ];
    const pairs = findDuplicates(addresses, {
      algorithm: "bigram",
      minScore: 0.75,
      normalize: true,
    });
    expect(pairs).toHaveLength(1);
    expect(pairs[0].indexA).toBe(0);
    expect(pairs[0].indexB).toBe(1);
  });

  it("performs fuzzy search with kana/variant normalization and bigram matching", () => {
    const master = [
      "株式会社サイダーラボ",
      "東京都渋谷区道玄坂1-2-3 渋谷ビル",
      "髙橋 齋藤 事務所",
      "テスト商事",
    ];

    const kanaHits = fuzzySearch("さいだーらぼ", master, {
      algorithm: "jaro-winkler",
      minScore: 0.8,
      topK: 2,
      normalize: { stripCorporateType: true, unifyKana: true },
    });
    expect(kanaHits[0].value).toBe("株式会社サイダーラボ");
    expect(kanaHits[0].score).toBe(1);

    const variantHits = fuzzySearch("高橋斉藤事務所", master, {
      algorithm: "jaro-winkler",
      minScore: 0.9,
      normalize: { unifyVariants: true },
    });
    expect(variantHits[0].value).toBe("髙橋 齋藤 事務所");
    expect(variantHits[0].score).toBe(1);

    const addrHits = fuzzySearch("渋谷区道玄坂1-2-3", master, {
      algorithm: "bigram",
      minScore: 0.6,
      normalize: true,
    });
    expect(addrHits[0].value).toBe("東京都渋谷区道玄坂1-2-3 渋谷ビル");
  });

  it("reuses pre-normalized candidates via createFuzzySearcher and fuzzyLookup", () => {
    const masterRows = [
      ["株式会社 サイダー・ラボ", "C-001", "東京"],
      ["髙橋 齋藤 事務所", "C-002", "千葉"],
      ["合同会社サンライズ", "C-003", "大阪"],
    ];

    const searcher = createFuzzySearcher(
      masterRows.map((r) => r[0]),
      {
        algorithm: "jaro-winkler",
        minScore: 0.85,
        normalize: {
          stripCorporateType: true,
          unifyKana: true,
          unifyVariants: true,
        },
      },
    );
    expect(searcher.size).toBe(3);
    expect(searcher.match("さいだーらぼ")?.value).toBe(
      "株式会社 サイダー・ラボ",
    );
    expect(searcher.match("存在しない名前")).toBeNull();

    const lookupResults = fuzzyLookup(
      ["(株)さいだーらぼ", "高橋斉藤事務所", "未知の会社"],
      masterRows,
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
    expect(lookupResults[0]).toMatchObject({
      matched: true,
      value: "C-001",
      score: 1,
    });
    expect(lookupResults[1]).toMatchObject({
      matched: true,
      value: "C-002",
      score: 1,
    });
    expect(lookupResults[2].matched).toBe(false);
  });
});
