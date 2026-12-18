// 코드 검토에서 찾은 문제가 다시 생기지 않는지 확인한다. 모든 대화는 지어낸 것이다.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isOtherChat } from "../lib/chat.ts";
import { checkResult, countNeedsCheck, hasUncheckedProduct } from "../lib/check.ts";
import { LOCK_MS, LoginLimit, MAX_TRIES } from "../lib/login-limit.ts";
import { maskPersonalInfo } from "../lib/mask.ts";
import { buildMessages } from "../lib/messages.ts";
import { FORM_ITEMS } from "../lib/types.ts";
import type { CheckedProduct, ItemKey, OrderItem, ReviewResult } from "../lib/types.ts";

const item = (key: ItemKey, value: string, evidence: string[]): OrderItem => ({
  key,
  status: "ok",
  value,
  evidence,
  previous: [],
  candidates: [],
  source: "chat",
});

function statusOf(key: ItemKey, value: string, evidence: string, chat: string[]) {
  const result: ReviewResult = {
    products: [{ kind: "gift", name: "답례떡", items: [item(key, value, [evidence])] }],
  };
  const messages = chat.map((text) => ({ at: null, user: "손님", text }));
  const [product] = checkResult(result, messages).products;
  assert.ok(product.kind === "gift");
  return product.items.find((each) => each.key === key)?.status;
}

test("AI가 근거에서까지 하트를 빠뜨려도 스티커 문구를 잡아낸다", () => {
  const plain = "졸업을 축하합니다";
  const sticker = (chat: string[]) => statusOf("sticker", plain, plain, chat);
  assert.equal(sticker([`${plain}♥ 로 해주세요`]), "ambiguous");
  assert.equal(sticker([`${plain} ♥`]), "ambiguous");
  assert.equal(sticker([plain, `${plain}♥ 하트 넣어주세요`]), "ambiguous");
  assert.equal(sticker([`${plain}♥`, `하트 빼고 ${plain} 로 해주세요`]), "ok");
});

test("대화와 다른 날짜나 시간을 잡아내고, 다르게 적은 같은 시각은 받아들인다", () => {
  const datetime = (value: string, said: string) => statusOf("datetime", value, said, [said]);
  assert.equal(datetime("12월 20일 오전 11시", "12월 19일 오전 11시에 갈게요"), "ambiguous");
  assert.equal(datetime("12월 19일 오전 10시", "12월 19일 오전 11시에 갈게요"), "ambiguous");
  for (const [value, said] of [
    ["12월 19일 오전 11시", "12/19 오전 11시요"],
    ["12월 19일 오후 3시", "12월 19일 15시"],
    ["12월 19일 오후 3시 30분", "12월 19일 오후 세시 반이요"],
    ["12월 19일 정오", "12월 19일 12시요"],
    ["1월 9일 9시", "01/09 09:00"],
    ["12월 19일 오전 열한시", "12월 19일 오전 열한시"],
    ["12월 19일 오전 11시", "19일 오전 11시요"],
  ]) {
    assert.equal(datetime(value, said), "ok", `${said} → ${value}`);
  }
});

test("주문서 양식이 없는 상품이 있으면 따로 알린다", () => {
  const cake: ReviewResult = { products: [{ kind: "other", name: "피자설기", details: [] }] };
  assert.equal(countNeedsCheck(cake), 0);
  assert.equal(hasUncheckedProduct(cake), true);
  assert.equal(hasUncheckedProduct({ products: [] }), false);
});

test("일부 상품만 날짜가 없으면 어느 상품인지 묻고, 모두 없으면 한 번만 묻는다", () => {
  const gift = (name: string, missing: ItemKey[]): CheckedProduct => ({
    kind: "gift",
    name,
    items: FORM_ITEMS.gift.map((key) => ({
      ...item(key, "값", ["값"]),
      status: missing.includes(key) ? "missing" : "ok",
    })),
  });
  const ask = (...products: CheckedProduct[]) => {
    const built = buildMessages({ products });
    assert.ok(built?.kind === "question");
    return built.question.split("\n").slice(3);
  };
  assert.deepEqual(ask(gift("부서용", []), gift("거래처용", ["datetime"])), [
    "1. [거래처용] 받으실 날짜와 정확한 시간은 언제일까요?",
  ]);
  assert.deepEqual(ask(gift("A", []), gift("B", ["delivery"]), gift("C", ["delivery"])), [
    "1. [B, C] 매장으로 찾으러 오시나요, 아니면 배달해 드릴까요?",
  ]);
  assert.deepEqual(ask(gift("A", ["datetime"]), gift("B", ["datetime"])), [
    "1. 받으실 날짜와 정확한 시간은 언제일까요?",
  ]);
});

test("시를 뺀 주소도 가리고, 주문 내용은 가리지 않는다", () => {
  assert.equal(maskPersonalInfo("당진 새싹로 12 로 배달이요"), "[주소 가림] 로 배달이요");
  assert.equal(maskPersonalInfo("당진 새싹동 101-2번지요"), "[주소 가림]요");
  assert.equal(maskPersonalInfo("충남 당진 가람읍 새싹길 7"), "[주소 가림]");
  assert.equal(maskPersonalInfo("새싹로 12-3으로 배달해주세요"), "[주소 가림]으로 배달해주세요");
  for (const text of [
    "그러면 이걸로 50 부탁드려요",
    "그러면 그걸로 12/20 오전 10시요",
    "가능하면 상자로 30 부탁드려요",
    "당진 매장으로 3시에 갈게요",
    "찰떡으로 20 배달해주세요",
    "그대로 50 보내주세요",
    "상자로 50세트 배달해주세요",
  ]) {
    assert.equal(maskPersonalInfo(text), text);
  }
});

test("대화를 덮어 붙인 것과 이어 쓴 것을 구분한다", () => {
  const chat = "DATE,USER,MESSAGE\n2026-12-07 10:12:05,하늘,돌 답례떡 주문하려고요\n2026-12-07 10:19:20,하늘,꿀설기 50세트요";
  const other = "DATE,USER,MESSAGE\n2026-12-01 13:05:11,나무,학교에서 쓸 떡 80개 주문 가능할까요?\n2026-12-01 13:14:52,나무,영양찰떡이요 감사합니다";
  assert.equal(isOtherChat(chat, other), true);
  assert.equal(isOtherChat(chat, `${chat}\n포장은 상자요`), false);
  assert.equal(isOtherChat(chat, chat.slice(60)), false);
  assert.equal(isOtherChat("", other), false);
  assert.equal(isOtherChat("ㄱ", "가"), false);
});

test("여러 번 틀리면 그곳만 잠기고, 시간이 지나거나 맞게 들어오면 풀린다", () => {
  const limit = new LoginLimit();
  for (let i = 0; i < MAX_TRIES; i++) assert.equal(limit.tryOnce("a", 0), true);
  assert.equal(limit.tryOnce("a", 1), false);
  assert.equal(limit.tryOnce("b", 1), true);
  assert.equal(limit.tryOnce("a", LOCK_MS), true);
  limit.reset("a");
  for (let i = 0; i < MAX_TRIES; i++) assert.equal(limit.tryOnce("a", LOCK_MS), true);
});
