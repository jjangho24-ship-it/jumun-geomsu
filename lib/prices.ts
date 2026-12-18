// 홈페이지 가격표(docs/상품정보.md, 2026-12-18 기준)로 상품별 금액을 계산한다.
// 어떤 제품인지 하나로 정해지지 않으면 짐작하지 않고 null을 돌려준다.
// 홈페이지 가격이 바뀌면 이 파일과 docs/상품정보.md를 함께 고친다.
import { isOneByDefault } from "./types.ts";
import type { CheckedProduct, ItemKey, OtherProduct, ProductKind, ReviewResult } from "./types.ts";

type Unit = "개" | "말" | "kg";
type Entry = {
  name: string;
  /** 고객이 부르는 이름. 없으면 크기만으로 정한다 */
  words?: string[];
  size?: string;
  prices: Partial<Record<Unit, number>>;
  /** 이 말이 있어야 하는 제품 */
  when?: RegExp;
  /** 이 말이 있으면 아닌 제품 */
  unless?: RegExp;
};

export type Price = {
  name: string;
  unit: Unit;
  unitPrice: number;
  /** 수량을 모르면 null */
  count: number | null;
  total: number | null;
  /** 개수 이야기가 없어서 1개로 본 것 */
  isAssumedOne: boolean;
};

const each = (name: string, price: number, word = name, size?: string): Entry => ({
  name,
  words: [word],
  size,
  prices: { 개: price },
});
const mal = (name: string, price: number, words = [name], piece?: number): Entry => ({
  name,
  words,
  prices: piece ? { 말: price, 개: piece } : { 말: price },
});

const FLAVOR = /현미|호박|쑥/;
const WITH_PATTERN = /무늬\s*(?:가|는|를)?\s*(?:있|넣|○)/;
const NO_PATTERN = /무늬\s*(?:가|는|를)?\s*(?:없|안|빼)|민무늬/;
const WOOD_BOX = /나무합/;

/** 맛에 따라 값이 다른 떡 */
const flavored = (name: string, price: number, flavors: string, flavorPrice: number, words = [name]) => [
  { ...mal(name, price, words), unless: FLAVOR },
  { ...mal(`${name}(${flavors})`, flavorPrice, words), when: FLAVOR },
];

const PRICE_LIST: Record<Exclude<ProductKind, "gift">, Entry[]> = {
  giftSet: [
    each("백록", 24_000),
    each("녹음1단", 36_000),
    each("녹음숲", 50_000),
    each("녹음2단", 70_000),
    each("밤빛2단", 125_000),
    each("밤빛3단", 165_000),
    each("나무합 2단선물세트", 49_000, "나무합"),
  ],
  stickyCake: [
    each("찰떡케이크 소", 55_000, "찰떡케이크", "소"),
    each("찰떡케이크 중", 75_000, "찰떡케이크", "중"),
    each("찰떡케이크 대", 130_000, "찰떡케이크", "대"),
    each("찰떡케이크 2단", 220_000, "찰떡케이크", "2단"),
    each("단호박설기찰떡케이크", 110_000),
    each("시루찰떡케이크 2켜", 110_000, "시루찰떡케이크", "2켜"),
    each("시루찰떡케이크 4켜", 170_000, "시루찰떡케이크", "4켜"),
    each("꿀떡케이크 4호", 50_000, "꿀떡케이크", "4호"),
  ],
  seolgiCake: [
    each("금무지개설기케이크 3호", 45_000, "금무지개", "3호"),
    each("백설기케이크 3호", 40_000, "백설기", "3호"),
    each("매화백설기케이크 3호", 40_000, "매화백설기", "3호"),
    each("금백설기케이크 3호", 40_000, "금백설기", "3호"),
    each("금단호박설기 3호", 45_000, "금단호박", "3호"),
    each("시루떡케이크 3호", 50_000, "시루떡케이크", "3호"),
    // 3호(금무지개)도 있어서 2단이라고 했을 때만 정한다
    { ...each("무지개설기케이크 2단", 100_000, "무지개", "2단"), when: /2\s*단/ },
    each("매화무지개케이크 2단", 100_000, "매화무지개", "2단"),
    each("초코칩미니설기 2단케이크", 55_000, "초코칩미니설기", "2단"),
    each("미니설기 3단케이크", 58_000, "미니설기", "3단"),
    each("수박설기케이크 2단", 55_000, "수박설기", "2단"),
    each("수박설기케이크 3단", 80_000, "수박설기", "3단"),
  ],
  wedding: [
    { name: "이바지떡 소", size: "소", prices: { 개: 150_000 } },
    { name: "이바지떡 중", size: "중", prices: { 개: 250_000 } },
    { name: "이바지떡 대", size: "대", prices: { 개: 350_000 } },
  ],
  tableSet: [{ name: "상차림 세트", prices: { 개: 120_000 } }],
  bulk: [
    ...flavored("가래떡", 90_000, "현미·호박·쑥", 100_000),
    mal("떡볶이떡", 90_000),
    mal("절편", 130_000),
    mal("앙꼬절편", 160_000),
    mal("떡국떡", 100_000),
    mal("오색떡국떡", 110_000),
    mal("감자떡", 140_000),
    mal("꿀떡", 130_000),
    mal("바람떡", 130_000),
    mal("쑥개떡", 150_000, ["쑥개떡", "해풍쑥개떡"]),
    mal("증편", 150_000),
    mal("잔기지", 160_000),
    mal("모찌경단", 200_000),
    ...flavored("콩인절미", 150_000, "호박·쑥", 160_000),
    ...flavored("흑임자인절미", 160_000, "호박·쑥", 170_000),
    ...flavored("기피인절미", 160_000, "호박·쑥", 170_000),
    ...flavored("녹두인절미", 170_000, "호박·쑥", 180_000),
    mal("카스테라인절미", 170_000),
    { ...mal("백설기(무늬 없음)", 100_000, ["백설기"], 2_200), unless: WITH_PATTERN },
    { ...mal("백설기(무늬 있음)", 110_000, ["백설기"], 2_400), unless: NO_PATTERN },
    mal("꿀설기", 130_000, ["꿀설기"], 2_600),
    mal("초코설기", 150_000, ["초코설기"], 3_000),
    mal("딸기설기", 150_000, ["딸기설기"], 3_000),
    mal("무지개설기", 150_000, ["무지개설기"], 3_000),
    mal("흑미단호박", 150_000, ["흑미단호박"], 3_000),
    mal("호박설기", 150_000),
    mal("쑥설기", 150_000),
    mal("콩밤무리", 150_000),
    mal("녹두샌드", 140_000),
    mal("콩무리", 130_000),
    mal("콩밤호박고지", 160_000),
    each("미니설기", 1_500),
    mal("녹두시루떡", 160_000),
    mal("팥시루떡", 180_000),
    mal("콩시루떡", 150_000),
    mal("기피시루떡", 150_000, ["기피시루떡", "흰팥시루떡"]),
    mal("떡하지 찰떡 10종", 200_000, ["떡하지찰떡", "찰떡10종"]),
    ...["깨", "기피", "콩주물럭", "모시", "왕쑥"].map((kind) => mal(`${kind}송편`, 160_000)),
    // 나무합 포장은 값이 더해져서 직원이 직접 확인한다
    { name: "전통수수팥단지", words: ["전통수수팥단지", "수수팥단지"], prices: { kg: 40_000 }, unless: WOOD_BOX },
    { name: "도장송편", words: ["도장송편"], prices: { kg: 25_000 }, unless: WOOD_BOX },
  ],
};

/** 한 줄에 제품이 여러 개 적힌 것. 어느 제품이 몇 개인지 알 수 없다 */
const SEVERAL = /[,+&/]|하고\s|랑\s|[와과]\s/;
const SIZE = /\d+\s*(?:단|호|켜)|(?<![가-힣])[소중대](?![가-힣])|(?<![가-힣])[소중대](?=자|짜|형|사이즈)/g;

/** 글에 나온 제품 이름. "앙꼬절편"을 "절편"으로 읽지 않게 긴 이름부터 찾는다 */
function findWords(text: string, entries: Entry[]): Set<string> {
  const words = [...new Set(entries.flatMap((entry) => entry.words ?? []))];
  if (words.length === 0) return new Set();
  const pattern = words
    .sort((a, b) => b.length - a.length)
    .map((word) => [...word].filter((letter) => letter !== " ").join("\\s*"))
    .join("|");
  const found = text.match(new RegExp(`(?<![가-힣])(?:${pattern})`, "g")) ?? [];
  return new Set(found.map((word) => word.replace(/\s/g, "")));
}

function findEntry(text: string, entries: Entry[]): Entry | null {
  if (SEVERAL.test(text)) return null;
  const found = findWords(text, entries);
  const sizes = (text.match(SIZE) ?? []).map((size) => size.replace(/\s/g, ""));
  const matched = entries.filter(({ name, words, size, when, unless }) => {
    if (words && !words.some((word) => found.has(word.replace(/\s/g, "")))) return false;
    if ((when && !when.test(text)) || unless?.test(text)) return false;
    return sizes.every((said) => (size ? said === size : name.includes(said)));
  });
  return found.size <= 1 && matched.length === 1 ? matched[0] : null;
}

function findGift(text: string): Entry | null {
  const gift = (name: string, price: number): Entry => ({ name, prices: { 개: price } });
  if (/흰\s*손잡이/.test(text)) return null;
  const pieces = new Set([...text.matchAll(/(\d+)\s*[pP]/g)].map(([, count]) => Number(count)));
  const isBlack = text.includes("까망");
  const isHandle = text.includes("손잡이");
  const kinds = ["시루떡", "찰떡", "꿀떡", "바람떡", "설기"].filter((kind) => text.includes(kind));
  if (kinds.length !== 1 || pieces.size > 1 || (isBlack && isHandle)) return null;
  const [kind] = kinds;
  const [piece] = pieces;

  if (isHandle) {
    if (piece) return null;
    if (kind === "찰떡") return gift("떡하지 손잡이(찰떡)", 3_900);
    return kind === "설기" ? gift("떡하지 손잡이(설기)", 3_100) : null;
  }
  if (isBlack) {
    if (kind === "찰떡" && piece === 2) return gift("까망(찰떡 2p)", 3_400);
    // "2개씩"이 2p 제품인지 알 수 없다
    if (piece || kind === "설기" || /2\s*개|두\s*개/.test(text)) return null;
    return gift(`까망(${kind})`, kind === "시루떡" ? 3_500 : 5_100);
  }
  const byPiece: Record<number, number> = { 3: 5_500, 4: 7_100, 5: 8_700 };
  return kind === "찰떡" && byPiece[piece] ? gift(`찰떡 ${piece}p 답례`, byPiece[piece]) : null;
}

const COUNT_WORDS = ["하나", "둘", "셋", "넷"];
const COUNTS = ["한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉", "열"];

/** "총 30개", "x2" → 30개, 2개. "30개씩 2박스"처럼 계산이 필요한 수량은 null */
function readCount(text: string): { count: number; unit: Unit } | null {
  const [, number, said] =
    text
      .replace(/[,\s]/g, "")
      .match(/^(?:총|[x×*])?(\d+(?:\.\d+)?|[가-힣]+?)(개|세트|말|kg|킬로)?$/i) ?? [];
  if (!number) return null;
  const count = /^\d/.test(number) ? Number(number) : Math.max(COUNTS.indexOf(number), COUNT_WORDS.indexOf(number)) + 1;
  if (count <= 0) return null;
  if (said === "말") return { count, unit: "말" };
  return { count, unit: /^(?:kg|킬로)$/i.test(said ?? "") ? "kg" : "개" };
}

/** checkResult를 거친 상품의 금액. 알 수 없으면 null */
export function findPrice(product: CheckedProduct | OtherProduct): Price | null {
  if (product.kind === "other") return null;
  const valueOf = (key: ItemKey) => {
    const item = product.items.find((each) => each.key === key);
    return item?.status === "ok" ? (item.value ?? "") : "";
  };
  const text = valueOf("product");
  const entry =
    product.kind === "gift"
      ? findGift(`${valueOf("riceCake")} ${valueOf("packaging")}`)
      : findEntry(text, PRICE_LIST[product.kind]);
  if (!entry) return null;

  const said = valueOf("quantity");
  // 개수가 애매하면 1개로 보지 않는다
  const isAssumedOne =
    isOneByDefault(product.kind) &&
    (product.items.find(({ key }) => key === "quantity")?.status ?? "none") === "none";
  const quantity = isAssumedOne ? { count: 1, unit: "개" as const } : readCount(said);
  if (!quantity) {
    // 수량을 아직 모르면 1개 값만 알려 준다
    const unitPrice = entry.prices.개;
    if (said || product.kind === "bulk" || !unitPrice) return null;
    return { name: entry.name, unit: "개", unitPrice, count: null, total: null, isAssumedOne };
  }
  const { count, unit } = quantity;
  const unitPrice = entry.prices[unit];
  if (!unitPrice) return null;
  const total = Math.round(unitPrice * count);
  return { name: entry.name, unit, unitPrice, count, total, isAssumedOne };
}

/** 모든 상품의 금액을 알 때만 더한다. 하나라도 모르면 null */
export function sumPrices(prices: (Price | null)[]): number | null {
  let sum = 0;
  for (const price of prices) {
    if (price === null || price.total === null) return null;
    sum += price.total;
  }
  return sum;
}

/** 배달료(docs/상품정보.md). 거리는 직원이 고른다 */
export const DELIVERY_ZONES = [
  { label: "10km 미만", fee: 6_000, freeFrom: 50_000 },
  { label: "10~20km", fee: 12_000, freeFrom: 100_000 },
  { label: "20~30km", fee: 20_000, freeFrom: 300_000 },
] as const;
export type DeliveryZone = (typeof DELIVERY_ZONES)[number];

export const isDelivered = (product: ReviewResult["products"][number]) =>
  product.kind !== "other" &&
  product.items.some(({ key, value }) => key === "delivery" && value?.includes("배달"));

/** 배달하는 상품의 금액이 기준을 넘으면 무료다 */
export function findDeliveryFee({ products }: ReviewResult, zone: DeliveryZone): number | null {
  const amount = sumPrices(products.filter(isDelivered).map(findPrice));
  if (amount === null) return null;
  return amount >= zone.freeFrom ? 0 : zone.fee;
}

export const won = (amount: number) => `${amount.toLocaleString("ko-KR")}원`;
