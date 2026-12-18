// 대화 20건으로 앱의 점수를 잰다. 실제 AI를 부르므로 실행할 때마다 요금이 나간다(한 번에 약 300원).
// 실행: npm run eval   (번호를 붙이면 그 대화만 잰다. 예: npm run eval -- 3 7)
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { askAi } from "../../lib/ai.ts";
import { maskMessages } from "../../lib/chat.ts";
import { checkResult } from "../../lib/check.ts";
import { needsCheck } from "../../lib/check.ts";
import { ITEM_LABELS } from "../../lib/types.ts";
import type { CheckedProduct, ItemKey } from "../../lib/types.ts";
import { cases } from "./cases.ts";
import type { EvalCase, ExpectedProduct } from "./cases.ts";

// gpt-6.2-sol의 100만 토큰당 요금(달러)
const PRICE = { input: 2, output: 10 };
const AT_ONCE = 5;

/** PRD의 답례떡 필수 6항목. 정답(items)의 글자 순서와 같다 */
const SCORED: ItemKey[] = ["riceCake", "packaging", "sticker", "quantity", "datetime", "delivery"];

type Score = {
  flaws: number;
  found: number;
  falseAlarms: number;
  wrongValues: number;
  notes: string[];
  cost: number;
};

function toMessages(chat: string) {
  return chat.split("\n").map((line, index) => ({
    at: `2026-12-18 10:${String(index).padStart(2, "0")}:00`,
    user: line.startsWith("떡|") ? "떡하지" : "손님",
    text: line.slice(2),
  }));
}

/** 정답의 상품과 AI가 정리한 상품을 짝짓는다. 개수가 같으면 순서대로, 다르면 이름으로 찾는다 */
function findProduct(gifts: CheckedProduct[], expected: EvalCase["products"], index: number) {
  if (gifts.length === expected.length) return gifts[index];
  const { name } = expected[index];
  return gifts.find((gift) => `${gift.name} ${gift.items[0].value ?? ""}`.includes(name));
}

function scoreProduct(expected: ExpectedProduct, gift: CheckedProduct | undefined, score: Score) {
  // 20건에는 미니설기가 없으므로 미니설기를 묻는다면 잘못된 표시다
  for (const item of gift?.items ?? []) {
    if ((item.key === "miniFlavor" || item.key === "miniDesign") && needsCheck(item)) {
      score.falseAlarms++;
      score.notes.push(`잘못된 표시: ${expected.name} / ${ITEM_LABELS[item.key]}`);
    }
  }
  SCORED.forEach((key, index) => {
    const isFlaw = expected.items[index] === "x";
    const item = gift?.items.find((each) => each.key === key);
    const where = `${expected.name} / ${ITEM_LABELS[key]}`;
    if (isFlaw) {
      score.flaws++;
      if (item && item.status !== "ok") score.found++;
      else score.notes.push(`놓침: ${where} → ${item ? item.value : "상품이 없음"}`);
      return;
    }
    if (!item || item.status !== "ok") {
      score.falseAlarms++;
      score.notes.push(`잘못된 표시: ${where} → ${item?.reason ?? item?.status ?? "상품이 없음"}`);
      return;
    }
    const value = item.value ?? "";
    const isWrong =
      (key === "sticker" && value !== expected.sticker) ||
      (key === "quantity" && value.replace(/\D/g, "") !== String(expected.quantity));
    if (isWrong) {
      score.wrongValues++;
      score.notes.push(`값이 다름: ${where} → ${value}`);
    }
  });
}

async function runCase({ chat, products }: EvalCase): Promise<Score> {
  const messages = maskMessages(toMessages(chat));
  const { result, usage } = await askAi(messages);
  const gifts = checkResult(result, messages).products.flatMap((each) =>
    each.kind === "gift" ? [each] : [],
  );
  const score: Score = {
    flaws: 0,
    found: 0,
    falseAlarms: 0,
    wrongValues: 0,
    notes: [],
    cost: usage
      ? (usage.input_tokens * PRICE.input + usage.output_tokens * PRICE.output) / 1e6
      : 0,
  };
  if (gifts.length !== products.length) {
    score.notes.push(`상품 개수가 다름: ${products.length}개인데 ${gifts.length}개로 정리`);
  }
  products.forEach((expected, index) =>
    scoreProduct(expected, findProduct(gifts, products, index), score),
  );
  return score;
}

const only = process.argv.slice(2).map(Number);
const chosen = cases
  .map((each, index) => ({ ...each, number: index + 1 }))
  .filter(({ number }) => only.length === 0 || only.includes(number));

const scores = new Map<number, Score>();
const failed: number[] = [];
const waiting = [...chosen];
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      try {
        scores.set(next.number, await runCase(next));
      } catch (error) {
        failed.push(next.number);
        console.error(`${next.number}번 실패:`, error instanceof Error ? error.message : error);
      }
    }
  }),
);

const rows = chosen.flatMap(({ number, title }) => {
  const score = scores.get(number);
  return score ? [{ number, title, ...score }] : [];
});
const sum = (pick: (score: Score) => number) => rows.reduce((total, row) => total + pick(row), 0);
const flaws = sum(({ flaws }) => flaws);
const found = sum(({ found }) => found);
const worst = Math.max(0, ...rows.map(({ falseAlarms }) => falseAlarms));
const passed = failed.length === 0 && found >= flaws * 0.99 && worst <= 1;

const report = [
  "# 점수표",
  "",
  `- 잰 날: ${new Date().toLocaleDateString("sv-SE")}`,
  `- 결과: **${passed ? "목표 통과" : "목표 미달"}**`,
  `- 빠지거나 애매한 항목 ${flaws}개 중 **${found}개 찾음** (목표 99% 이상)`,
  `- 잘못된 "확인 필요" 표시: 모두 ${sum(({ falseAlarms }) => falseAlarms)}개, 대화 1건에 가장 많을 때 ${worst}개 (목표 1개 이하)`,
  `- 스티커 문구나 수량이 정답과 다른 것: ${sum(({ wrongValues }) => wrongValues)}개`,
  `- 요금: 약 $${sum(({ cost }) => cost).toFixed(3)}`,
  ...(failed.length > 0 ? [`- 재지 못한 대화: ${failed.join(", ")}번`] : []),
  "",
  "| 번호 | 대화 | 찾음 | 잘못된 표시 | 참고 |",
  "|---|---|---|---|---|",
  ...rows.map(
    (row) =>
      `| ${row.number} | ${row.title} | ${row.found}/${row.flaws} | ${row.falseAlarms} | ${row.notes.join("<br>")} |`,
  ),
  "",
].join("\n");

console.log(report);
// 20건을 모두 쟀을 때만 점수표 파일을 바꾼다
if (only.length === 0 && failed.length === 0) {
  writeFileSync(join(import.meta.dirname, "점수표.md"), report);
}
