// 고객에게 보낼 문구를 정해진 틀로 만든다.
// AI가 문구를 쓰지 않으므로 주문 내용에 없는 정보가 섞이지 않는다.
import { countNeedsCheck, isHidden, needsCheck } from "./check.ts";
import { MASKED_ADDRESS, MASKED_PHONE } from "./mask.ts";
import { findPrice, sumPrices, won } from "./prices.ts";
import { ITEM_LABELS } from "./types.ts";
import type { ItemKey, OrderItem, ReviewResult } from "./types.ts";

export type CustomerMessages =
  /** 확인할 것이 남아 있을 때: 질문만 보낸다 */
  | { kind: "question"; question: string }
  /** 확인할 것이 없을 때: 내역 확인을 먼저, 완료 안내는 고객이 답장한 뒤에 보낸다 */
  | { kind: "confirm"; confirm: string; done: string };

const GREETING = "안녕하세요, 고객님!";

const ASK: Record<ItemKey, string> = {
  riceCake: "떡 종류와 개수는 어떻게 준비해 드릴까요?",
  miniFlavor:
    "미니설기 맛은 어떤 것으로 해 드릴까요? (백설기, 꿀설기, 초코설기, 딸기설기, 무지개설기)",
  miniDesign: "미니설기 디자인은 어떤 것으로 해 드릴까요? (하트, 百, 돌, 패턴, 스티커)",
  packaging: "포장은 어떤 것으로 해 드릴까요?",
  sticker: "스티커 문구는 어떻게 넣어 드릴까요?",
  stickerDesign: "스티커 디자인은 몇 번으로 해 드릴까요? 디자인은 홈페이지에서 보실 수 있어요.",
  product: "어떤 제품으로 준비해 드릴까요?",
  lettering:
    "레터링 문구는 어떤 것으로 해 드릴까요? (생신, 생일, 백일, 첫돌, 고희, 환갑, 칠순, 팔순, 구순)",
  candle: "초는 하트초와 숫자초 중 어떤 것으로 드릴까요? 필요 없으시면 말씀해 주세요.",
  wrapColor: "보자기 색상은 청색 계열과 홍색 계열 중 어떤 것으로 해 드릴까요?",
  seolgiType: "설기는 일반설기와 꿀설기 중 어떤 것으로 해 드릴까요?",
  band1: "첫 번째 나무합 띠 문구는 어떻게 넣어 드릴까요? 5자까지 넣을 수 있어요.",
  band2: "두 번째 나무합 띠 문구는 어떻게 넣어 드릴까요? 5자까지 넣을 수 있어요.",
  seolgiText:
    "설기 문구는 어떤 것으로 해 드릴까요? 12개 모두 같은 문구로 들어가요. (百, 첫돌, ❤, 환갑, 칠순, 팔순, 투명스티커에 원하시는 문구)",
  quantity: "총 몇 개 준비해 드릴까요?",
  datetime: "받으실 날짜와 정확한 시간은 언제일까요?",
  delivery: "매장으로 찾으러 오시나요, 아니면 배달해 드릴까요?",
  customerName: "주문하시는 분 성함을 알려 주시겠어요?",
  customerPhone: "주문하시는 분 연락처를 알려 주시겠어요?",
  parcel: "택배 받으실 분의 성함, 연락처, 주소를 모두 알려 주시겠어요?",
};

/** 주문 전체에 한 번만 물어보면 되는 항목 */
const ASK_ONCE: ItemKey[] = ["datetime", "delivery"];

const readable = (text: string) =>
  text.replaceAll(MASKED_ADDRESS, "말씀해 주신 주소").replaceAll(MASKED_PHONE, "말씀해 주신 번호");

function askItem({ key, candidates }: OrderItem): string {
  if (candidates.length < 2) return ASK[key];
  const choices = candidates.map((candidate) => `   - ${readable(candidate)}`).join("\n");
  return `${ITEM_LABELS[key]}: 아래 중 어느 것이 맞을까요?\n${choices}`;
}

function buildQuestion(result: ReviewResult): string {
  const needsName = result.products.length > 1;
  const checked = result.products.filter((product) => product.kind !== "other");
  const questions: string[] = [];

  /** 날짜와 수령 방법은 한 번만 묻되, 일부 상품만 정해지지 않았으면 어느 상품인지 적는다 */
  function askOnce(item: OrderItem): string {
    const question = askItem(item);
    const waiting = checked.filter(({ items }) =>
      items.some((each) => each.key === item.key && needsCheck(each) && askItem(each) === question),
    );
    if (waiting.length === result.products.length) return question;
    return `[${waiting.map(({ name }) => name).join(", ")}] ${question}`;
  }

  for (const product of result.products) {
    const name = needsName ? `[${product.name}] ` : "";
    if (product.kind === "other") {
      for (const { label, needsCheck: isUnclear } of product.details) {
        if (isUnclear) questions.push(`${name}${label} 한 번 더 말씀해 주시겠어요?`);
      }
      continue;
    }
    for (const item of product.items) {
      if (!needsCheck(item)) continue;
      questions.push(ASK_ONCE.includes(item.key) ? askOnce(item) : name + askItem(item));
    }
  }
  for (const item of result.customer ?? []) if (needsCheck(item)) questions.push(askItem(item));
  const unique = [...new Set(questions)];
  return [
    GREETING,
    `주문 준비를 위해 ${unique.length}가지만 확인 부탁드려요.`,
    "",
    ...unique.map((question, index) => `${index + 1}. ${question}`),
  ].join("\n");
}

const itemLines = (items: OrderItem[]) =>
  items
    .filter((item) => !isHidden(item))
    .map(
      ({ key, status, value }) =>
        `- ${ITEM_LABELS[key]}: ${status === "none" ? "없음" : readable(value ?? "")}`,
    );

/** 합계에 아직 들어가지 않은 배달료나 택배비를 알린다 */
function feeNote(result: ReviewResult, deliveryFee: number | null): string {
  const extra = new Set<string>();
  for (const product of result.products) {
    const items = product.kind === "other" ? [] : product.items;
    const delivery = items.find(({ key }) => key === "delivery")?.value ?? "";
    const isKnown = /매장|방문|배달|택배/.test(delivery);
    if ((delivery.includes("배달") && deliveryFee === null) || !isKnown) extra.add("배달료");
    if (delivery.includes("택배") || !isKnown) extra.add("택배비");
  }
  return extra.size > 0 ? ` (${[...extra].join("·")} 별도)` : "";
}

function buildConfirm(result: ReviewResult, deliveryFee: number | null): string {
  const prices = result.products.map(findPrice);
  const sum = sumPrices(prices);
  const products = result.products.map((product, index) => {
    const lines =
      product.kind === "other"
        ? product.details.map(({ label, value }) => `- ${label}: ${readable(value)}`)
        : itemLines(product.items);
    const price = prices[index];
    const total = price?.total ?? null;
    // 금액을 정하지 못한 상품은 짐작해서 적지 않는다
    if (total !== null) {
      lines.push(`- 금액: ${won(total)}${price?.isAssumedOne ? " (1개)" : ""}`);
    }
    return [`[${product.name}]`, ...lines].join("\n");
  });
  if (sum !== null) {
    const fee =
      deliveryFee === null
        ? []
        : [`상품 금액: ${won(sum)}`, `배달료: ${deliveryFee === 0 ? "무료" : won(deliveryFee)}`];
    const total = `합계: ${won(sum + (deliveryFee ?? 0))}${feeNote(result, deliveryFee)}`;
    products.push([...fee, total].join("\n"));
  }
  // 가려진 연락처는 적어도 뜻이 없으니 뺀다
  const customer = itemLines((result.customer ?? []).filter(({ key }) => key !== "customerPhone"));
  if (customer.length > 0) products.push(["[주문하시는 분]", ...customer].join("\n"));
  return [GREETING, "주문 내역을 확인해 주세요. 맞으면 답장 부탁드려요.", ...products].join("\n\n");
}

/**
 * checkResult를 거친 결과만 넣는다. 주문을 찾지 못했으면 null.
 * deliveryFee는 직원이 거리를 골라 정해진 배달료이고, 아직 고르지 않았으면 null이다.
 */
export function buildMessages(
  result: ReviewResult,
  deliveryFee: number | null = null,
): CustomerMessages | null {
  if (result.products.length === 0) return null;
  if (countNeedsCheck(result) > 0) return { kind: "question", question: buildQuestion(result) };
  return {
    kind: "confirm",
    confirm: buildConfirm(result, deliveryFee),
    done: "고객님, 주문이 완료되었습니다.\n예쁘고 맛있게 준비하겠습니다. 감사합니다!",
  };
}
