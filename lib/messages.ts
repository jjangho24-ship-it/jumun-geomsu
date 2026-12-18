// 고객에게 보낼 문구를 정해진 틀로 만든다.
// AI가 문구를 쓰지 않으므로 주문 내용에 없는 정보가 섞이지 않는다.
import { countNeedsCheck } from "./check.ts";
import { MASKED_ADDRESS, MASKED_PHONE } from "./mask.ts";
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
  packaging: "포장은 어떤 것으로 해 드릴까요?",
  sticker: "스티커 문구는 어떻게 넣어 드릴까요?",
  quantity: "총 몇 개 준비해 드릴까요?",
  datetime: "받으실 날짜와 정확한 시간은 언제일까요?",
  delivery: "매장으로 찾으러 오시나요, 아니면 배달해 드릴까요?",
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
  const gifts = result.products.filter((product) => product.kind === "gift");
  const questions: string[] = [];

  /** 날짜와 수령 방법은 한 번만 묻되, 일부 상품만 정해지지 않았으면 어느 상품인지 적는다 */
  function askOnce(item: OrderItem): string {
    const question = askItem(item);
    const waiting = gifts.filter(({ items }) =>
      items.some((each) => each.key === item.key && each.status !== "ok" && askItem(each) === question),
    );
    if (waiting.length === gifts.length) return question;
    return `[${waiting.map(({ name }) => name).join(", ")}] ${question}`;
  }

  for (const product of result.products) {
    const name = needsName ? `[${product.name}] ` : "";
    if (product.kind === "other") {
      for (const { label, needsCheck } of product.details) {
        if (needsCheck) questions.push(`${name}${label} 한 번 더 말씀해 주시겠어요?`);
      }
      continue;
    }
    for (const item of product.items) {
      if (item.status === "ok") continue;
      questions.push(ASK_ONCE.includes(item.key) ? askOnce(item) : name + askItem(item));
    }
  }
  const unique = [...new Set(questions)];
  return [
    GREETING,
    `주문 준비를 위해 ${unique.length}가지만 확인 부탁드려요.`,
    "",
    ...unique.map((question, index) => `${index + 1}. ${question}`),
  ].join("\n");
}

function buildConfirm(result: ReviewResult): string {
  const products = result.products.map((product) => {
    const lines =
      product.kind === "gift"
        ? product.items.map(({ key, value }) => `- ${ITEM_LABELS[key]}: ${readable(value ?? "")}`)
        : product.details.map(({ label, value }) => `- ${label}: ${readable(value)}`);
    return [`[${product.name}]`, ...lines].join("\n");
  });
  return [GREETING, "주문 내역을 확인해 주세요. 맞으면 답장 부탁드려요.", ...products].join("\n\n");
}

/** checkResult를 거친 결과만 넣는다. 주문을 찾지 못했으면 null */
export function buildMessages(result: ReviewResult): CustomerMessages | null {
  if (result.products.length === 0) return null;
  if (countNeedsCheck(result) > 0) return { kind: "question", question: buildQuestion(result) };
  return {
    kind: "confirm",
    confirm: buildConfirm(result),
    done: "고객님, 주문이 완료되었습니다.\n예쁘고 맛있게 준비하겠습니다. 감사합니다!",
  };
}
