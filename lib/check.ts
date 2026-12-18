// AI가 정리한 결과를 정해진 규칙으로 다시 확인한다.
// 하나라도 어긋나면 값을 믿지 않고 "확인 필요"로 바꾼다.
import type { ChatMessage } from "./chat.ts";
import { MASKED_PHONE } from "./mask.ts";
import { CUSTOMER_KEYS, FORM_ITEMS, isOneByDefault, isOptional } from "./types.ts";
import type {
  CheckedProduct,
  ItemKey,
  OrderItem,
  OtherDetail,
  ProductKind,
  ReviewResult,
} from "./types.ts";

const VAGUE = /저번|지난\s*번|예전처럼|전이랑|알아서|아무거나|적당히|대충|비슷하게/;
const DATE = /\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*[/.]\s*\d{1,2}|\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\s*일/;
const TIME = /\d{1,2}\s*시|\d{1,2}:\d{2}|정오|[가-힣]+\s*시(?:\s|$|반|까지|에)/;
// 문구 끝에 붙어 있으면 문구의 일부로 보는 기호
const MARK_AFTER = /^(?:\p{S}|[.!?~]| +\p{So})/u;
const MARK_BEFORE = /\p{S}$/u;

/** 떡이나 스티커에 그대로 들어가는 글. 한 글자도 달라지면 안 된다 */
const EXACT_KEYS: ItemKey[] = ["sticker", "lettering", "band1", "band2", "seolgiText"];
/** 주문서 양식의 보기에서 번호로도 고를 수 있는 문구 */
const CHOICES: Partial<Record<ItemKey, string[]>> = {
  lettering: ["생신", "생일", "백일", "첫돌", "고희", "환갑", "칠순", "팔순", "구순"],
  seolgiText: ["百", "첫돌", "❤", "환갑", "칠순", "팔순"],
};
const NO_TEXT = "없음";
const MAX_BAND = 5;
const MINI = /미니\s*설기|손잡이\s*\(?\s*설기/;
/** 고객이 양식을 복사할 때 딸려 온 "(하트초/숫자초)" 같은 보기. 고객의 답이 아니다 */
const FORM_CHOICES = /^\([^()]*\/[^()]*\)$/;

const countLetters = (text: string) =>
  [...new Intl.Segmenter("ko", { granularity: "grapheme" }).segment(text.replace(/\s/g, ""))].length;

/** "찰떡케이크 중 x2"처럼 제품 이름에 붙여 적은 개수 */
const TIMES = /(?<![a-z])[x×*]\s*(?:[2-9]|\d{2,})/i;

const squeeze = (text: string) => text.replace(/\s+/g, " ").trim();

/** 가게의 자동 메뉴 안내(주문서 양식)는 고객의 주문 근거가 될 수 없다 */
const isAutoMenu = ({ user }: ChatMessage) => user?.endsWith("(메뉴)") ?? false;

function emptyItem(key: ItemKey): OrderItem {
  return {
    key,
    status: "missing",
    value: null,
    evidence: [],
    previous: [],
    candidates: [],
    source: null,
  };
}

/** 문구 앞뒤의 하트나 느낌표가 잘려 나갔는지 확인한다 */
function isCutOff(value: string, text: string): boolean {
  for (let at = text.indexOf(value); at !== -1; at = text.indexOf(value, at + 1)) {
    const before = text.slice(0, at);
    const after = text.slice(at + value.length);
    if (!MARK_BEFORE.test(before) && !MARK_AFTER.test(after)) return false;
  }
  return true;
}

const HOURS = ["한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉", "열", "열한", "열두"];
const HOUR_WORD = new RegExp(`(?<![가-힣])(${[...HOURS].reverse().join("|")})\\s*시`, "g");

const numbersIn = (text: string) => (text.match(/\d+/g) ?? []).map(Number);

/** 날짜와 시간의 숫자가 모두 근거 대화에 있는지 확인한다 */
function isSameDatetime(value: string, evidence: string): boolean {
  const said = evidence
    .replace(HOUR_WORD, (_, word: string) => `${HOURS.indexOf(word) + 1}시`)
    .replace(/정오/g, "12시")
    .replace(/시\s*반/g, "시 30분");
  const given = new Set(numbersIn(said));
  // "15시"를 "오후 3시"로 적는 것은 같은 시각이다
  for (const [, hour] of said.matchAll(/(\d{1,2})\s*(?:시|:)/g)) {
    if (Number(hour) > 12) given.add(Number(hour) - 12);
    else if (/오후|저녁|낮/.test(said)) given.add(Number(hour) + 12);
  }
  // 고객이 "19일"이라고만 했을 때 앞에 붙인 달은 비교하지 않는다
  const saidMonth = /월|\d\s*[/.-]\s*\d/.test(said);
  const wanted = value
    .replace(/정오/g, "12시")
    .replace(/시\s*반/g, "시 30분")
    .replace(/\d+\s*월/, (month) => (saidMonth ? month : ""));
  return numbersIn(wanted).every((number) => number === 0 || given.has(number));
}

/** 떡이나 스티커에 들어갈 글이 대화와 똑같은지 확인한다 */
function findTextProblem({ key, evidence }: OrderItem, value: string, texts: string[]) {
  if (key !== "sticker" && value === NO_TEXT) {
    return evidence.some((quote) => /없|안|빼|필요/.test(quote)) ? null : "문구가 정확하지 않아요";
  }
  if (CHOICES[key]?.includes(value)) return null;
  // AI가 근거를 옮기면서 하트를 빠뜨릴 수 있으니, 근거가 아니라 마지막으로 나온 대화 원문과 비교한다
  const original = texts.findLast((text) => text.includes(value));
  if (original === undefined) return "문구가 대화와 똑같지 않아요";
  if (isCutOff(value, original)) return "문구의 기호가 빠졌을 수 있어요";
  return null;
}

/** 확정된 값에서 문제를 찾아 까닭을 돌려준다. 문제가 없으면 null */
function findProblem(item: OrderItem, value: string, texts: string[]): string | null {
  // 사진에서 읽은 내용은 대화와 비교할 수 없어 직원이 사진과 비교한다
  if (item.source !== "photo") {
    const squeezed = texts.map(squeeze);
    const inChat = (quote: string) =>
      squeeze(quote) !== "" &&
      !FORM_CHOICES.test(squeeze(quote)) &&
      squeezed.some((text) => text.includes(squeeze(quote)));
    if (item.evidence.length === 0 || !item.evidence.every(inChat)) {
      return "근거가 되는 대화를 찾지 못했어요";
    }
    if (EXACT_KEYS.includes(item.key)) {
      const problem = findTextProblem(item, value, texts);
      if (problem) return problem;
    }
    if (item.key === "customerName" && !texts.some((text) => text.includes(value))) {
      return "성함이 대화와 똑같지 않아요";
    }
    if (
      (item.key === "customerPhone" || item.key === "parcel") &&
      !item.evidence.some((quote) => quote.includes(MASKED_PHONE))
    ) {
      return "연락처를 찾지 못했어요";
    }
    if (item.key === "quantity") {
      const evidence = item.evidence.join(" ").replaceAll(",", "");
      const wanted = value.replaceAll(",", "").match(/\d+/g) ?? [];
      const given: string[] = evidence.match(/\d+/g) ?? [];
      if (given.length > 0 && !wanted.every((number) => given.includes(number))) {
        return "수량이 대화와 달라요";
      }
    }
    if (item.key === "datetime" && !isSameDatetime(value, item.evidence.join(" "))) {
      return "날짜나 시간이 대화와 달라요";
    }
  }
  if ((item.key === "band1" || item.key === "band2") && countLetters(value) > MAX_BAND) {
    return `띠 문구는 ${MAX_BAND}자까지만 돼요`;
  }
  // 문구에는 어떤 말이든 들어갈 수 있으니 애매한 말 검사는 하지 않는다
  if (!EXACT_KEYS.includes(item.key) && VAGUE.test(value)) return "구체적인 내용이 아니에요";
  if (item.key === "datetime" && !(DATE.test(value) && TIME.test(value))) {
    return "날짜나 시간이 정확하지 않아요";
  }
  return null;
}

const isRealPhoto = (photo: number | undefined, photoCount: number) =>
  photo !== undefined && Number.isInteger(photo) && photo >= 1 && photo <= photoCount;

function checkItem(
  key: ItemKey,
  found: OrderItem[],
  texts: string[],
  photoCount: number,
  kind?: ProductKind,
): OrderItem {
  if (found.length === 0) return emptyItem(key);

  const joined = texts.join("\n");
  const realOnly = (quotes: string[]) => quotes.filter((q) => q.trim() !== "" && joined.includes(q));
  const [item] = found;
  // 올리지 않은 사진을 근거로 댔으면 대화에서 근거를 찾게 해 "확인 필요"가 되게 한다
  const isPhoto = item.source === "photo" && isRealPhoto(item.photo, photoCount);

  if (found.length > 1) {
    return {
      ...item,
      status: "ambiguous",
      value: null,
      evidence: realOnly(found.flatMap((each) => each.evidence)),
      candidates: [
        ...new Set(realOnly(found.flatMap((each) => [each.value ?? "", ...each.candidates]))),
      ],
      reason: "답이 여러 개예요",
    };
  }

  if (item.status === "none") {
    const evidence = realOnly(item.evidence);
    // 스티커는 고객이 필요 없다고 말했을 때만 뺀다
    const isAllowed = isOptional(key, kind) && (key !== "sticker" || evidence.length > 0);
    return isAllowed ? { ...emptyItem(key), status: "none", evidence } : emptyItem(key);
  }

  const cleaned: OrderItem = {
    ...item,
    source: item.source === "photo" && !isPhoto ? "chat" : item.source,
    // 사진에서 읽은 항목의 대화 근거는 참고용이므로 실제 대화에 있는 것만 보여 준다
    evidence: isPhoto ? realOnly(item.evidence) : item.evidence,
    previous: isPhoto ? item.previous : realOnly(item.previous),
    candidates: isPhoto ? item.candidates : realOnly(item.candidates),
  };

  if (!isPhoto) delete cleaned.photo;

  if (cleaned.status !== "ok") {
    return {
      ...cleaned,
      value: null,
      evidence: isPhoto ? cleaned.evidence : realOnly(cleaned.evidence),
    };
  }
  if (!cleaned.value?.trim()) return emptyItem(key);

  const reason = findProblem(cleaned, cleaned.value, texts);
  if (!reason) return cleaned;
  return {
    ...cleaned,
    status: "ambiguous",
    value: null,
    evidence: realOnly(cleaned.evidence),
    // 믿을 수 없는 값은 고객에게 보내는 문구에 들어가지 않게 버린다
    candidates: [],
    reason,
  };
}

/** 서로 이어진 항목을 맞춘다. 필요한 항목을 AI가 "필요 없음"으로 넘기지 못하게 한다 */
function linkItems(product: CheckedProduct): CheckedProduct {
  const find = (key: ItemKey) => product.items.find((item) => item.key === key);
  const cake = find("riceCake");
  const hasMini = [
    product.name,
    cake?.value ?? "",
    ...(cake?.evidence ?? []),
    ...(cake?.candidates ?? []),
  ].some((text) => MINI.test(text));
  const noSticker = find("sticker")?.status === "none";
  const named = find("product");
  const hasTimes = [named?.value ?? "", ...(named?.evidence ?? [])].some((text) => TIMES.test(text));
  return {
    ...product,
    items: product.items.map((item): OrderItem => {
      if (item.key === "quantity" && isOneByDefault(product.kind)) {
        if (item.status !== "none" && item.status !== "missing") return item;
        // "x2"라고 적혀 있는데 AI가 개수를 놓쳤으면 1개로 넘기지 않는다
        return hasTimes
          ? { ...emptyItem(item.key), status: "ambiguous", reason: "개수를 다시 확인해 주세요" }
          : { ...emptyItem(item.key), status: "none" };
      }
      if (item.key === "stickerDesign") {
        if (noSticker) return { ...emptyItem(item.key), status: "none" };
        if (item.status === "none") return emptyItem(item.key);
      }
      const isMini = item.key === "miniFlavor" || item.key === "miniDesign";
      if (!isMini) return item;
      if (hasMini) return item.status === "none" ? emptyItem(item.key) : item;
      // 어떤 떡인지 모를 때는 떡 종류부터 묻는다. 미니설기로 정해지면 그때 맛과 디자인을 묻는다
      const isTooEarly = cake?.status !== "ok" && item.status === "missing";
      return isTooEarly ? { ...emptyItem(item.key), status: "none" } : item;
    }),
  };
}

function checkDetail(detail: OtherDetail, texts: string[], photoCount: number): OtherDetail {
  if (isRealPhoto(detail.photo, photoCount)) return detail;
  const squeezed = texts.map(squeeze);
  const verified =
    detail.evidence.length > 0 &&
    detail.evidence.every((q) => q.trim() !== "" && squeezed.some((t) => t.includes(squeeze(q))));
  return verified ? detail : { ...detail, needsCheck: true };
}

/** messages에는 AI에 보낸 것과 똑같은 대화(날짜를 고르고 개인정보를 가린 것)를 넣는다 */
export function checkResult(
  result: ReviewResult,
  messages: ChatMessage[],
  photoCount = 0,
): ReviewResult {
  const texts = messages.filter((message) => !isAutoMenu(message)).map(({ text }) => text);
  const menus = messages.filter(isAutoMenu).map(({ text }) => squeeze(text));
  /** "2번이요"처럼 골랐을 때 함께 온 안내문 보기는 빼고, 고객의 말만 근거로 남긴다 */
  function dropMenuQuotes(item: OrderItem): OrderItem {
    const said = item.evidence.filter((quote) => !menus.some((menu) => menu.includes(squeeze(quote))));
    return CHOICES[item.key] && said.length > 0 ? { ...item, evidence: said } : item;
  }
  const checkAll = (keys: readonly ItemKey[], items: OrderItem[], kind?: ProductKind) =>
    keys.map((key) =>
      checkItem(
        key,
        items.filter((item) => item.key === key).map(dropMenuQuotes),
        texts,
        photoCount,
        kind,
      ),
    );
  const products = result.products.map((product) =>
    product.kind === "other"
      ? {
          ...product,
          details: product.details.map((detail) => checkDetail(detail, texts, photoCount)),
        }
      : linkItems({ ...product, items: checkAll(FORM_ITEMS[product.kind], product.items, product.kind) }),
  );
  if (!result.customer) return { products };

  // 택배일 때만 받는 분 정보가 필요하다
  const isParcel = products.some(
    (product) =>
      product.kind !== "other" &&
      product.items.some(({ key, value }) => key === "delivery" && value?.includes("택배")),
  );
  const customer = checkAll(CUSTOMER_KEYS, result.customer).map((item): OrderItem => {
    if (item.key !== "parcel") return item;
    if (!isParcel) return { ...emptyItem("parcel"), status: "none" };
    return item.status === "none" ? emptyItem("parcel") : item;
  });
  return { customer: products.length > 0 ? customer : [], products };
}

/** 주문서 양식이 없는 상품은 필수 항목을 검수하지 않으므로 직원이 직접 확인해야 한다 */
export const hasUncheckedProduct = (result: ReviewResult) =>
  result.products.some(({ kind }) => kind === "other");

export const needsCheck = ({ status }: OrderItem) => status === "missing" || status === "ambiguous";

/** 필요 없어서 보여 주지 않는 항목. 스티커가 필요 없다는 말은 직원이 볼 수 있게 남긴다 */
export const isHidden = ({ key, status }: OrderItem) => status === "none" && key !== "sticker";

/** "확인 필요" 개수 */
export function countNeedsCheck({ customer = [], products }: ReviewResult): number {
  return products.reduce(
    (sum, product) =>
      sum +
      (product.kind === "other"
        ? product.details.filter((detail) => detail.needsCheck).length
        : product.items.filter(needsCheck).length),
    customer.filter(needsCheck).length,
  );
}
