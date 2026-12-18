// 상품별 주문서 항목을 확인하는 테스트. 모든 대화는 지어낸 것이다.
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkResult, countNeedsCheck } from "../lib/check.ts";
import { buildMessages } from "../lib/messages.ts";
import { CUSTOMER_KEYS, FORM_ITEMS, isOneByDefault, PRODUCT_KINDS } from "../lib/types.ts";
import type { ItemKey, ItemStatus, OrderItem, ProductKind } from "../lib/types.ts";

type Said = Partial<Record<ItemKey, [value: string | null, evidence: string, status?: ItemStatus]>>;

/** AI가 said처럼 답했을 때의 검수 결과. said에 없는 항목은 AI가 빠뜨린 것으로 본다 */
function check(kind: ProductKind, said: Said, extra: string[] = []) {
  const items = Object.entries(said).map(
    ([key, [value, evidence, status = "ok"]]): OrderItem => ({
      key: key as ItemKey,
      status,
      value,
      evidence: evidence ? [evidence] : [],
      previous: [],
      candidates: [],
      source: "chat",
    }),
  );
  const isCustomer = ({ key }: OrderItem) => (CUSTOMER_KEYS as readonly ItemKey[]).includes(key);
  const texts = [...items.flatMap(({ evidence }) => evidence), ...extra];
  const result = checkResult(
    {
      customer: items.filter(isCustomer),
      products: [{ kind, name: "상품", items: items.filter((item) => !isCustomer(item)) }],
    },
    texts.map((text) => ({ at: null, user: "손님", text })),
  );
  const [product] = result.products;
  assert.ok(product.kind !== "other");
  const all = [...product.items, ...(result.customer ?? [])];
  return { result, status: (key: ItemKey) => all.find((item) => item.key === key)?.status };
}

test("상품마다 주문서에 있는 항목이 빠지면 모두 확인 필요로 알린다", () => {
  for (const kind of PRODUCT_KINDS) {
    const { result } = check(kind, {});
    // 주문자 성함과 연락처 2개를 더한다. 택배가 아니면 받는 분은 묻지 않는다
    // 답례떡은 떡 종류를 모르면 미니설기 2가지를 아직 묻지 않는다
    // 케이크, 이바지, 상차림은 개수가 없으면 1개로 보고 묻지 않는다
    const notYet = kind === "gift" ? 2 : isOneByDefault(kind) ? 1 : 0;
    assert.equal(countNeedsCheck(result), FORM_ITEMS[kind].length + 2 - notYet, kind);
    const built = buildMessages(result);
    assert.ok(built?.kind === "question");
    assert.ok(built.question.includes("성함을 알려 주시겠어요?"));
  }
});

test("상차림: 띠 문구는 5자까지, 설기 문구는 번호로 골라도 된다", () => {
  const band = (value: string) => check("tableSet", { band1: [value, `띠 문구 ${value}`] });
  assert.equal(band("하율이 첫돌").status("band1"), "ok");
  assert.equal(band("사랑해❤️").status("band1"), "ok");
  assert.equal(band("하율이의 첫돌").status("band1"), "ambiguous");

  assert.equal(check("tableSet", { seolgiText: ["첫돌", "2번이요"] }).status("seolgiText"), "ok");
  const made = check("tableSet", { seolgiText: ["없던 문구", "7번이요"] });
  assert.equal(made.status("seolgiText"), "ambiguous");
});

test("상차림: 안내문의 보기를 함께 근거로 들어도 고객이 고른 말이 있으면 받아들인다", () => {
  const seolgiText = (evidence: string[]): OrderItem => ({
    key: "seolgiText",
    status: "ok",
    value: "첫돌",
    evidence,
    previous: [],
    candidates: [],
    source: "chat",
  });
  const statusOf = (evidence: string[]) => {
    const [product] = checkResult(
      { products: [{ kind: "tableSet", name: "상차림", items: [seolgiText(evidence)] }] },
      [
        { at: null, user: "떡하지(메뉴)", text: "(1) 百 12개\n (2) 첫돌 12개" },
        { at: null, user: "손님", text: "2번이요" },
      ],
    ).products;
    assert.ok(product.kind !== "other");
    return product.items.find(({ key }) => key === "seolgiText")?.status;
  };
  assert.equal(statusOf(["2번이요", "(2) 첫돌 12개"]), "ok");
  assert.equal(statusOf(["(2) 첫돌 12개"]), "ambiguous");
});

test("케이크: 양식에 있던 보기는 고객의 답으로 보지 않는다", () => {
  const candle = (evidence: string) =>
    check("stickyCake", { candle: ["하트초", evidence] }).status("candle");
  assert.equal(candle("(하트초/숫자초)"), "ambiguous");
  assert.equal(candle("5. 서비스 초 제공여부 : 하트초"), "ok");
  assert.equal(check("seolgiCake", { lettering: ["없음", "문구는 없어도 돼요"] }).status("lettering"), "ok");
});

test("케이크: 개수가 없으면 1개로 보고, x2를 AI가 놓치면 확인 필요로 알린다", () => {
  const quantity = (line: string, said: Said = {}) =>
    check("stickyCake", { product: ["찰떡케이크 중", line], ...said }).status("quantity");
  assert.equal(quantity("찰떡케이크 중"), "none");
  assert.equal(quantity("찰떡케이크 중 x2", { quantity: ["2개", "찰떡케이크 중 x2"] }), "ok");
  assert.equal(quantity("찰떡케이크 중 x2", { quantity: [null, "", "none"] }), "ambiguous");
  assert.equal(quantity("찰떡케이크 중 x2", { quantity: ["3개", "찰떡케이크 중 x2"] }), "ambiguous");
});

test("답례떡: 스티커와 미니설기는 필요 없을 때만 건너뛴다", () => {
  const skipped = check("gift", {
    sticker: [null, "스티커는 안 붙여주셔도 돼요", "none"],
    miniFlavor: [null, "", "none"],
  });
  assert.equal(skipped.status("sticker"), "none");
  assert.equal(skipped.status("stickerDesign"), "none");
  assert.equal(skipped.status("miniFlavor"), "none");

  const wrong = check("gift", {
    riceCake: ["미니설기 2개", "미니설기 2개씩이요"],
    miniFlavor: [null, "", "none"],
    sticker: [null, "", "none"],
    stickerDesign: [null, "", "none"],
    packaging: [null, "", "none"],
  });
  for (const key of ["miniFlavor", "sticker", "stickerDesign", "packaging"] as const) {
    assert.equal(wrong.status(key), "missing", key);
  }
});

test("답례떡: 어떤 떡인지 모르면 미니설기 맛과 디자인은 아직 묻지 않는다", () => {
  const unknown = check("gift", {
    riceCake: [null, "", "missing"],
    miniFlavor: [null, "", "missing"],
  });
  assert.equal(unknown.status("riceCake"), "missing");
  assert.equal(unknown.status("miniFlavor"), "none");
});

test("택배일 때만 받는 분을 확인하고, 연락처가 없으면 알린다", () => {
  const to = "받는 분 박나무 [전화번호 가림] [주소 가림]";
  const parcel = (delivery: string, evidence: string, status?: ItemStatus) =>
    check("giftSet", { delivery: [delivery, delivery], parcel: ["박나무", evidence, status] }).status("parcel");
  assert.equal(parcel("택배", to), "ok");
  assert.equal(parcel("택배", "받는 분 박나무"), "ambiguous");
  assert.equal(parcel("택배", "", "none"), "missing");
  assert.equal(parcel("매장 방문", to), "none");
});

test("말주문: 양식을 다 채워도 양식에 없는 수령 방법은 묻는다", () => {
  const order = "4. 주문하실 제품명 및 수량 : 가래떡 2말";
  const { result, status } = check("bulk", {
    product: ["가래떡", order],
    quantity: ["2말", order],
    datetime: ["1월 14일 오전 10시", "3. 필요하신 날짜 및 시간 : 1월 14일 오전 10시"],
    customerName: ["남보라", "1. 주문자 성함 : 남보라"],
    customerPhone: ["[전화번호 가림]", "2. 주문자 연락처 : [전화번호 가림]"],
  });
  assert.equal(status("delivery"), "missing");
  assert.equal(countNeedsCheck(result), 1);
});

test("모두 확인되면 주문자 성함까지 확인 문구에 넣고 연락처는 뺀다", () => {
  const { result } = check("giftSet", {
    product: ["녹음숲", "녹음숲 3개요"],
    quantity: ["3개", "녹음숲 3개요"],
    datetime: ["12월 27일 오전 10시", "12월 27일 오전 10시에 찾으러 갈게요"],
    delivery: ["매장 방문", "12월 27일 오전 10시에 찾으러 갈게요"],
    customerName: ["최구름", "최구름 [전화번호 가림]"],
    customerPhone: ["[전화번호 가림]", "최구름 [전화번호 가림]"],
  });
  const built = buildMessages(result);
  assert.ok(built?.kind === "confirm");
  assert.ok(built.confirm.endsWith("[주문하시는 분]\n- 주문자 성함: 최구름"));
});
