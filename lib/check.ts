// AI가 정리한 결과를 정해진 규칙으로 다시 확인한다.
// 하나라도 어긋나면 값을 믿지 않고 "확인 필요"로 바꾼다.
import type { ChatMessage } from "./chat.ts";
import { ITEM_KEYS } from "./types.ts";
import type { ItemKey, OrderItem, OtherDetail, ReviewResult } from "./types.ts";

const VAGUE = /저번|지난\s*번|예전처럼|전이랑|알아서|아무거나|적당히|대충|비슷하게/;
const DATE = /\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*[/.]\s*\d{1,2}|\d{4}-\d{1,2}-\d{1,2}|\d{1,2}\s*일/;
const TIME = /\d{1,2}\s*시|\d{1,2}:\d{2}|정오|[가-힣]+\s*시(?:\s|$|반|까지|에)/;
// 문구 끝에 붙어 있으면 문구의 일부로 보는 기호
const MARK_AFTER = /^(?:\p{S}|[.!?~]| +\p{So})/u;
const MARK_BEFORE = /\p{S}$/u;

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

/** 확정된 값에서 문제를 찾아 까닭을 돌려준다. 문제가 없으면 null */
function findProblem(item: OrderItem, value: string, texts: string[]): string | null {
  // 사진에서 읽은 내용은 대화와 비교할 수 없어 직원이 사진과 비교한다
  if (item.source !== "photo") {
    const squeezed = texts.map(squeeze);
    const inChat = (quote: string) =>
      squeeze(quote) !== "" && squeezed.some((text) => text.includes(squeeze(quote)));
    if (item.evidence.length === 0 || !item.evidence.every(inChat)) {
      return "근거가 되는 대화를 찾지 못했어요";
    }
    if (item.key === "sticker") {
      // AI가 근거를 옮기면서 하트를 빠뜨릴 수 있으니, 근거가 아니라 마지막으로 나온 대화 원문과 비교한다
      const original = texts.findLast((text) => text.includes(value));
      if (original === undefined) return "스티커 문구가 대화와 똑같지 않아요";
      if (isCutOff(value, original)) return "스티커 문구의 기호가 빠졌을 수 있어요";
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
  // 문구에는 어떤 말이든 들어갈 수 있으니 애매한 말 검사는 하지 않는다
  if (item.key !== "sticker" && VAGUE.test(value)) return "구체적인 내용이 아니에요";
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
  return {
    products: result.products.map((product) =>
      product.kind === "gift"
        ? {
            ...product,
            items: ITEM_KEYS.map((key) =>
              checkItem(
                key,
                product.items.filter((item) => item.key === key),
                texts,
                photoCount,
              ),
            ),
          }
        : {
            ...product,
            details: product.details.map((detail) => checkDetail(detail, texts, photoCount)),
          },
    ),
  };
}

/** 답례떡이 아닌 상품은 필수 항목을 검수하지 않으므로 직원이 직접 확인해야 한다 */
export const hasUncheckedProduct = (result: ReviewResult) =>
  result.products.some(({ kind }) => kind === "other");

/** "확인 필요" 개수 */
export function countNeedsCheck(result: ReviewResult): number {
  return result.products.reduce(
    (sum, product) =>
      sum +
      (product.kind === "gift"
        ? product.items.filter(({ status }) => status !== "ok").length
        : product.details.filter(({ needsCheck }) => needsCheck).length),
    0,
  );
}
