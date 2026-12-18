// 핵심 규칙 테스트. 모든 대화는 지어낸 것이다.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { appendReply, filterFrom, getRange, maskMessages, parseChat } from "../lib/chat.ts";
import type { ChatMessage } from "../lib/chat.ts";
import { checkResult, countNeedsCheck } from "../lib/check.ts";
import { maskPersonalInfo } from "../lib/mask.ts";
import { buildMessages } from "../lib/messages.ts";
import type { ItemKey, OrderItem, ReviewResult } from "../lib/types.ts";

const read = (name: string) => readFileSync(join(import.meta.dirname, "samples", name), "utf8");

function load(name: string): { messages: ChatMessage[]; result: ReviewResult } {
  const answer = JSON.parse(read(name)) as {
    chats: string[];
    startDate: string | null;
    result: ReviewResult;
  };
  const all = answer.chats.flatMap((chat) => parseChat(read(chat)));
  return { messages: maskMessages(filterFrom(all, answer.startDate)), result: answer.result };
}

/** 정답의 한 항목만 바꿔, AI가 실수한 상황을 만든다 */
function withMistake(result: ReviewResult, key: ItemKey, change: Partial<OrderItem>): ReviewResult {
  const copy = structuredClone(result);
  const product = copy.products[0];
  assert.ok(product.kind === "gift");
  product.items = product.items.map((item) => (item.key === key ? { ...item, ...change } : item));
  return copy;
}

function statusOf(result: ReviewResult, key: ItemKey) {
  const product = result.products[0];
  assert.ok(product.kind === "gift");
  return product.items.find((item) => item.key === key)?.status;
}

test("전화번호, 계좌번호, 주소를 가린다", () => {
  for (const phone of ["010  0000  0011", "01000000000", "010-0000-0022", "041-000-0000"]) {
    assert.equal(maskPersonalInfo(`번호는 ${phone} 입니다`), "번호는 [전화번호 가림] 입니다");
  }
  assert.equal(maskPersonalInfo("000-0000-0000-00 홍길동"), "[계좌번호 가림] 홍길동");
  assert.equal(
    maskPersonalInfo("한빛시 가람구 새싹로 12 별빛초등학교"),
    "[주소 가림] 별빛초등학교",
  );
  assert.equal(maskPersonalInfo("충남 한빛시 새싹길 12-3, 101동 1203호요"), "[주소 가림]요");
  assert.equal(maskPersonalInfo("푸른아파트 101동 1203호"), "푸른아파트 [주소 가림]");
});

test("날짜, 수량, 시간은 가리지 않는다", () => {
  for (const text of [
    "2026-12-19 오전 11시에 100개요",
    "다시 이걸로 20개 해주세요",
    "가능하면 문구로 2번 해주세요",
    "12/10  오후3시",
    "떡도 찰떡으로 10개, 25개씩 4봉지",
  ]) {
    assert.equal(maskPersonalInfo(text), text);
  }
});

test("여러 줄 메시지와 쉼표가 있는 CSV를 읽는다", () => {
  const messages = parseChat(read("02-중간에-바뀜.csv"));
  assert.equal(messages.length, 14);
  assert.equal(messages[2].text, "영양찰떡 1개씩이요\n12월 22일에 별빛초등학교로 배달 부탁드려요");
  assert.deepEqual(getRange(messages), {
    first: "2026-12-01 13:05:11",
    last: "2026-12-02 09:20:45",
  });
});

test("CSV 아래에 그냥 붙여넣은 답장도 남기고, 날짜가 없는 글은 시각을 비워 둔다", () => {
  const messages = parseChat(`${read("01-답장.csv")}포장은 상자로요, 감사합니다\n네`);
  assert.equal(messages.length, 3);
  assert.deepEqual(messages[2], { at: null, user: null, text: "포장은 상자로요, 감사합니다\n네" });
  assert.equal(getRange(parseChat("떡 50개요")), null);
});

test("시작 날짜 이전의 예전 주문은 뺀다", () => {
  const messages = filterFrom(parseChat(read("03-예전주문과-애매한-답.csv")), "2026-12-01");
  assert.equal(messages.length, 9);
  assert.ok(messages.every(({ text }) => !text.includes("은하산악회")));
});

test("정답을 넣으면 잘못된 경고 없이 그대로 통과한다", () => {
  for (const [name, count] of [
    ["01-정답.json", 2],
    ["01-답장-정답.json", 0],
    ["02-정답.json", 0],
    ["03-정답.json", 10],
    ["04-정답.json", 2],
  ] as const) {
    const { messages, result } = load(name);
    const checked = checkResult(result, messages);
    assert.deepEqual(checked, result, name);
    assert.equal(countNeedsCheck(checked), count, name);
  }
});

test("AI가 항목을 빠뜨리거나 잘못 적으면 확인 필요로 바꾼다", () => {
  const { messages, result } = load("02-정답.json");
  const mistakes: [string, ItemKey, Partial<OrderItem>][] = [
    ["대화에 없는 근거", "packaging", { evidence: ["금색 상자에 담아주세요"] }],
    ["근거 없음", "delivery", { evidence: [] }],
    ["빈 값", "riceCake", { value: " " }],
    ["하트가 빠진 문구", "sticker", { value: "6학년 졸업을 축하합니다" }],
    ["띄어쓰기가 바뀐 문구", "sticker", { value: "6학년 졸업을축하합니다♥" }],
    ["바뀐 수량", "quantity", { value: "10개" }],
    ["시간이 없는 날짜", "datetime", { value: "12월 22일" }],
    ["애매한 말", "packaging", { value: "알아서 포장" }],
  ];
  for (const [name, key, change] of mistakes) {
    const checked = checkResult(withMistake(result, key, change), messages);
    assert.notEqual(statusOf(checked, key), "ok", name);
    assert.equal(countNeedsCheck(checked), 1, name);
  }

  const missing = structuredClone(result);
  assert.ok(missing.products[0].kind === "gift");
  missing.products[0].items = missing.products[0].items.filter(({ key }) => key !== "packaging");
  assert.equal(statusOf(checkResult(missing, messages), "packaging"), "missing");
});

test("자동 메뉴 안내는 주문 근거로 쓰지 않는다", () => {
  const { messages, result } = load("02-정답.json");
  const menu = { at: null, user: "떡하지(메뉴)", text: "금색 상자 포장" };
  const wrong = withMistake(result, "packaging", { value: "금색 상자", evidence: ["금색 상자 포장"] });
  assert.equal(statusOf(checkResult(wrong, [...messages, menu]), "packaging"), "ambiguous");
});

test("확인할 것이 있으면 질문 문구만 만든다", () => {
  const { messages, result } = load("01-정답.json");
  assert.deepEqual(buildMessages(checkResult(result, messages)), {
    kind: "question",
    question: [
      "안녕하세요, 고객님!",
      "주문 준비를 위해 2가지만 확인 부탁드려요.",
      "",
      "1. 포장은 어떤 것으로 해 드릴까요?",
      "2. 스티커 문구: 아래 중 어느 것이 맞을까요?",
      "   - 서준이 첫 돌♡ 감사합니다.",
      "   - 서준이의 첫 생일, 고맙습니다!",
    ].join("\n"),
  });
});

test("확인할 것이 없으면 내역 확인 문구와 완료 안내를 만든다", () => {
  const { messages, result } = load("02-정답.json");
  const built = buildMessages(checkResult(result, messages));
  assert.ok(built?.kind === "confirm");
  assert.ok(built.confirm.includes("주문 내역을 확인해 주세요. 맞으면 답장 부탁드려요"));
  assert.ok(built.confirm.includes("- 스티커 문구: 6학년 졸업을 축하합니다♥\n"));
  assert.ok(!built.confirm.includes("80개"));
  assert.ok(built.done.includes("주문이 완료되었습니다"));
});

test("근거 없는 값은 고객 문구에 넣지 않고, 주문이 없으면 문구를 만들지 않는다", () => {
  const { messages, result } = load("02-정답.json");
  const wrong = withMistake(result, "sticker", { value: "없던 문구" });
  const built = buildMessages(checkResult(wrong, messages));
  assert.ok(built?.kind === "question");
  assert.ok(!built.question.includes("없던 문구"));
  assert.equal(buildMessages({ products: [] }), null);
});

test("고객 답장을 이어 붙이면 질문과 함께 남고, 따옴표와 쉼표도 그대로다", () => {
  const reply = '"서준이 첫 돌♡ 감사합니다." 로요,, 포장은 상자요';
  const joined = appendReply(read("01-빠짐과-두가지-문구.csv"), "1. 포장은요?", reply);
  const messages = parseChat(joined);
  assert.equal(messages.length, 11);
  assert.deepEqual(messages.at(-1), {
    at: null,
    user: null,
    text: `[가게가 보낸 질문]\n1. 포장은요?\n[고객 답장]\n${reply}`,
  });

  // 카카오톡 파일에서 복사한 답장은 시각과 이름을 살린다
  const csv = parseChat(appendReply(joined, "2. 스티커는요?", read("01-답장.csv")));
  assert.equal(csv.length, 13);
  assert.equal(csv.at(-1)?.at, "2026-12-07 14:03:10");
});

test("사진에서 읽은 내용은 실제로 올린 사진일 때만 받아들인다", () => {
  const { messages, result } = load("02-정답.json");
  const fromPhoto = withMistake(result, "sticker", {
    value: "사진 속 문구♥",
    evidence: ["없는 대화"],
    source: "photo",
    photo: 1,
  });
  const checked = checkResult(fromPhoto, messages, 1);
  assert.equal(statusOf(checked, "sticker"), "ok");
  assert.ok(checked.products[0].kind === "gift");
  assert.deepEqual(checked.products[0].items.find(({ key }) => key === "sticker")?.evidence, []);
  assert.equal(statusOf(checkResult(fromPhoto, messages, 0), "sticker"), "ambiguous");
});
