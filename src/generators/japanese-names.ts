/** Fantasy names built from Japanese morae, rather than Latin namebase suffix rules. */
const beginnings = [
  "アル",
  "エル",
  "ヴェル",
  "セレ",
  "ルミ",
  "オル",
  "カル",
  "ネリ",
  "ティア",
  "イリ",
  "レオ",
  "フィル",
  "ミル",
  "ラヴィ",
  "ノア",
  "ゼル",
  "シル",
  "リュ",
  "アス",
  "フェイ"
];
const middles = [
  "ラ",
  "ディ",
  "ヴァ",
  "レ",
  "ノ",
  "ミ",
  "セ",
  "ダ",
  "メ",
  "リ",
  "ド",
  "ナ",
  "ファ",
  "ル",
  "ヴィ",
  "シア"
];
const placeEndings = [
  "リア",
  "ニア",
  "オン",
  "テラ",
  "ドール",
  "ハイム",
  "エル",
  "リス",
  "アラ",
  "エン",
  "リオン",
  "アス",
  "ディア",
  "ノール",
  "ルーン",
  "シア"
];
const personEndings = ["ン", "ル", "ア", "ナ", "エル", "リス", "オン", "ディア", "ス", "ミア", "レン", "リア"];
const familyBeginnings = [
  "グレイ",
  "シルヴァ",
  "アッシュ",
  "ウィン",
  "ローゼン",
  "ヴァル",
  "フェル",
  "レイヴン",
  "ルーン",
  "エヴァー",
  "クロム",
  "アイゼン"
];
const familyEndings = [
  "フォード",
  "ウッド",
  "ハート",
  "ベルク",
  "フィールド",
  "ヴェイル",
  "フェル",
  "リード",
  "ストーン",
  "ウィック",
  "ウェル",
  "ハルト"
];
const epithets = [
  "星詠み",
  "暁光",
  "月影",
  "永遠",
  "守護",
  "帰還",
  "誓約",
  "深淵",
  "銀霜",
  "黎明",
  "残響",
  "希望",
  "黄昏",
  "追憶",
  "解放",
  "調和"
];
const pick = (values: readonly string[], random: () => number) => values[Math.floor(random() * values.length)];

export function generateJapaneseName(random: () => number = Math.random): string {
  return pick(beginnings, random) + pick(middles, random) + pick(placeEndings, random);
}

export function generateJapanesePersonName(random: () => number = Math.random): string {
  return `${pick(beginnings, random)}${pick(personEndings, random)}・${pick(familyBeginnings, random)}${pick(familyEndings, random)}`;
}

export function generateJapaneseItemName(form: string, random: () => number): string {
  return `${pick(epithets, random)}の${form}「${generateJapaneseName(random)}」`;
}
