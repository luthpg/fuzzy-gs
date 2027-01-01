export interface NormalizeOptions {
  /** Unicode NFKC 正規化（全角英数・記号・半角カナ統一）を行う (default: true) */
  nfkc?: boolean;
  /** 英字を小文字に統一する (default: true) */
  lowercase?: boolean;
  /** 空白文字（半角・全角スペース、タブ等）を除去する (default: true) */
  removeSpaces?: boolean;
  /** 中黒・ハイフン・括弧などの区切り記号を除去する (default: true) */
  removePunctuation?: boolean;
  /** 日本の主な法人格表記（株式会社、(株)、合同会社、有限会社 等）を除去する (default: false) */
  stripCorporateType?: boolean;
  /** カタカナをひらがなへ統一する (default: false) */
  unifyKana?: boolean;
  /** 日本の人名・社名・住所で頻出する異体字・旧字体を常用漢字へ統一する (default: false) */
  unifyVariants?: boolean;
  /** ユーザー独自の置換マップ（キー文字列を値文字列へ置換） */
  customMap?: Readonly<Record<string, string>>;
}

const CORPORATE_PATTERN =
  /(株式会社|有限会社|合同会社|合資会社|合名会社|一般社団法人|一般財団法人|公益社団法人|公益財団法人|特定非営利活動法人|医療法人|学校法人|社会福祉法人|\(株\)|\(有\)|\(同\)|\(一社\)|\(一財\)|\(特非\)|㈱|㈲|㈳|㈶)/g;

const SPACE_PATTERN = /[\s\u3000]+/g;
const PUNCTUATION_PATTERN = /[・･\-‐‑‒–—―.,、。/／()（）「」『』【】[\]]/g;

/** 日本語の名寄せで頻出する異体字・旧字体マップ */
const VARIANT_KANJI_MAP: Readonly<Record<string, string>> = {
  髙: "高",
  﨑: "崎",
  嵜: "崎",
  齊: "斉",
  齋: "斉",
  斎: "斉",
  邊: "辺",
  邉: "辺",
  澤: "沢",
  濱: "浜",
  濵: "浜",
  廣: "広",
  櫻: "桜",
  國: "国",
  學: "学",
  舊: "旧",
  萬: "万",
  實: "実",
  寶: "宝",
  壽: "寿",
  惠: "恵",
  榮: "栄",
  會: "会",
  團: "団",
  關: "関",
  鐵: "鉄",
  鑛: "鉱",
  龍: "竜",
  嶋: "島",
  嶌: "島",
  峯: "峰",
  冨: "富",
  栁: "柳",
  𠮷: "吉",
  渡邉: "渡辺",
  渡邊: "渡辺",
  眞: "真",
  愼: "慎",
  條: "条",
  藝: "芸",
  藏: "蔵",
  點: "点",
  總: "総",
  醫: "医",
  藥: "薬",
  驛: "駅",
  縣: "県",
  區: "区",
  廳: "庁",
  鹽: "塩",
  辯: "弁",
  瓣: "弁",
  辨: "弁",
};

const VARIANT_KANJI_PATTERN = new RegExp(
  Object.keys(VARIANT_KANJI_MAP).join("|"),
  "gu",
);

const katakanaToHiragana = (input: string): string => {
  let out = "";
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    // カタカナ ァ(0x30A1) .. ヶ(0x30F6) -> ひらがな ぁ(0x3041) .. ゖ(0x3096)
    if (code >= 0x30a1 && code <= 0x30f6) {
      out += String.fromCharCode(code - 0x60);
    } else {
      out += input[i];
    }
  }
  return out;
};

/**
 * スプレッドシートの顧客名・社名・住所・商品名などの表記ゆれを吸収するテキスト正規化
 */
export const normalizeText = (
  input: string,
  options: NormalizeOptions = {},
): string => {
  const {
    nfkc = true,
    lowercase = true,
    removeSpaces = true,
    removePunctuation = true,
    stripCorporateType = false,
    unifyKana = false,
    unifyVariants = false,
    customMap,
  } = options;

  let text = input;
  if (nfkc) {
    text = text.normalize("NFKC");
  }
  if (unifyVariants) {
    text = text.replace(
      VARIANT_KANJI_PATTERN,
      (ch) => VARIANT_KANJI_MAP[ch] ?? ch,
    );
  }
  if (stripCorporateType) {
    text = text.replace(CORPORATE_PATTERN, "");
  }
  if (unifyKana) {
    text = katakanaToHiragana(text);
  }
  if (lowercase) {
    text = text.toLowerCase();
  }
  if (customMap) {
    for (const [from, to] of Object.entries(customMap)) {
      if (from.length > 0) {
        text = text.replaceAll(from, to);
      }
    }
  }
  if (removePunctuation) {
    text = text.replace(PUNCTUATION_PATTERN, "");
  }
  if (removeSpaces) {
    text = text.replace(SPACE_PATTERN, "");
  }
  return text.trim();
};
