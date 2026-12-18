// 상품별 금액 계산 테스트
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildMessages } from "../lib/messages.ts";
import { findPrice } from "../lib/prices.ts";
import type { ItemKey, ProductKind } from "../lib/types.ts";

function price(kind: ProductKind, values: Partial<Record<ItemKey, string>>) {
  const items = Object.entries(values).map(([key, value]) => ({
    key: key as ItemKey,
    status: "ok" as const,
    value,
    evidence: [],
    previous: [],
    candidates: [],
    source: "chat" as const,
  }));
  return findPrice({ kind, name: "상품", items });
}
const total = (kind: ProductKind, product: string, quantity?: string) =>
  price(kind, quantity ? { product, quantity } : { product })?.total ?? null;
const gift = (riceCake: string, packaging: string, quantity = "10개") =>
  price("gift", { riceCake, packaging, quantity })?.total ?? null;

test("고객이 부르는 이름이 조금 달라도 가격표의 제품을 찾는다", () => {
  assert.equal(total("giftSet", "녹음숲", "3개"), 150_000);
  assert.equal(total("giftSet", "녹음 1단", "두 세트"), 72_000);
  assert.equal(total("giftSet", "나무합 2단선물세트", "1개"), 49_000);
  assert.equal(total("stickyCake", "찰떡케이크 중"), 75_000);
  assert.equal(total("stickyCake", "찰떡케이크 2단"), 220_000);
  assert.equal(total("stickyCake", "단호박설기찰떡케이크"), 110_000);
  assert.equal(total("seolgiCake", "무지개설기케이크 2단"), 100_000);
  assert.equal(total("seolgiCake", "매화백설기케이크(생신) 3호"), 40_000);
  assert.equal(total("seolgiCake", "초코칩미니설기 2단케이크"), 55_000);
  assert.equal(total("wedding", "이바지떡 중 사이즈"), 250_000);
  assert.equal(price("tableSet", {})?.total, 120_000);
});

test("말주문은 말, 낱개, kg 값을 나누어 계산한다", () => {
  assert.equal(total("bulk", "백설기 무늬 없는 것", "2말"), 200_000);
  assert.equal(total("bulk", "백설기 (무늬 있음)", "30개"), 72_000);
  assert.equal(total("bulk", "꿀설기", "30개"), 78_000);
  assert.equal(total("bulk", "앙꼬절편", "1말"), 160_000);
  assert.equal(total("bulk", "쑥 가래떡", "한 말"), 100_000);
  assert.equal(total("bulk", "도장송편", "2kg"), 50_000);
});

test("답례떡은 포장과 떡 종류로 제품을 찾는다", () => {
  assert.equal(gift("떡하지 손잡이(설기)", "떡하지 손잡이", "40개"), 124_000);
  assert.equal(gift("까망(찰떡)", "까망"), 51_000);
  assert.equal(gift("까망(찰떡 2p)", "까망"), 34_000);
  assert.equal(gift("찰떡 3p 답례", "투명 케이스"), 55_000);
});

test("하나로 정해지지 않으면 금액을 짐작하지 않는다", () => {
  const unknown = [
    total("stickyCake", "찰떡케이크"),
    total("seolgiCake", "백설기케이크 2호"),
    total("seolgiCake", "무지개설기케이크"),
    total("giftSet", "녹음숲, 백록", "3개"),
    total("giftSet", "녹음숲 백록", "3개"),
    total("giftSet", "녹음숲", "2개씩 3박스"),
    total("bulk", "백설기", "2말"),
    total("bulk", "단호박설기", "1말"),
    total("bulk", "가래떡", "30개"),
    total("bulk", "도장송편 나무합 포장", "1kg"),
    gift("약밥 1개", "투명봉투"),
    gift("까망(찰떡, 꿀떡)", "까망"),
    gift("흰손잡이(소) 찰떡", "흰손잡이"),
  ];
  assert.deepEqual(unknown, unknown.map(() => null));
});

test("수량을 모르면 1개 값만 알려 준다", () => {
  const found = price("giftSet", { product: "백록" });
  assert.equal(found?.unitPrice, 24_000);
  assert.equal(found?.total, null);
});

test("고객 문구에 금액과 합계를 넣고, 모르는 금액이 있으면 합계를 뺀다", () => {
  const product = (kind: ProductKind, values: Partial<Record<ItemKey, string>>) => ({
    kind,
    name: kind,
    items: Object.entries(values).map(([key, value]) => ({
      key: key as ItemKey,
      status: "ok" as const,
      value,
      evidence: [],
      previous: [],
      candidates: [],
      source: "chat" as const,
    })),
  });
  const confirm = (delivery: string, cake: string) => {
    const built = buildMessages({
      products: [
        product("giftSet", { product: "녹음숲", quantity: "3개", delivery }),
        product("stickyCake", { product: cake, delivery }),
      ],
    });
    assert.ok(built?.kind === "confirm");
    return built.confirm;
  };
  const pickup = confirm("매장 방문", "찰떡케이크 중");
  assert.ok(pickup.includes("- 금액: 150,000원\n"));
  assert.ok(pickup.includes("- 금액: 75,000원 (1개)"));
  assert.ok(pickup.endsWith("합계: 225,000원"));
  assert.ok(confirm("배달", "찰떡케이크 중").endsWith("합계: 225,000원 (배달료·택배비 별도)"));

  const unknown = confirm("매장 방문", "찰떡케이크");
  assert.ok(unknown.includes("- 금액: 150,000원"));
  assert.ok(!unknown.includes("합계"));
});
