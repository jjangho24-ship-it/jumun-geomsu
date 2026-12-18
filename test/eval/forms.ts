// 상품별 주문서 항목을 실제 AI로 시험한다. 실행할 때마다 요금이 나간다(한 번에 약 200원).
// 실행: npm run eval:forms   (번호를 붙이면 그 대화만 본다). 모두 지어낸 대화다.
import { askAi } from "../../lib/ai.ts";
import { maskMessages } from "../../lib/chat.ts";
import { checkResult, needsCheck } from "../../lib/check.ts";
import type { ItemKey, ProductKind } from "../../lib/types.ts";

type Expected = {
  kind: ProductKind | "other";
  /** "확인 필요"가 떠야 하는 항목. 나머지는 뜨면 안 된다 */
  check?: ItemKey[];
  /** 글자까지 똑같아야 하는 값 */
  values?: Partial<Record<ItemKey, string>>;
};
type FormCase = { title: string; chat: string[]; products: Expected[]; customer?: ItemKey[] };

const cases: FormCase[] = [
  {
    title: "선물세트 양식, 수령 방법 빠짐",
    chat: [
      "<선물세트 주문서>\n\n1. 주문자 성함 : 김하늘\n2. 주문자 연락처 : 010-0000-0001\n3. 필요하신 날짜 및 시간 : 1월 20일 오후 2시\n4. 주문하실 제품명 및 수량 : 녹음숲 3개",
    ],
    products: [{ kind: "giftSet", check: ["delivery"], values: { quantity: "3개" } }],
  },
  {
    title: "답례떡 양식, 미니설기 디자인 빠짐",
    chat: [
      "<답례떡 주문서>\n\n1. 주문자 성함 : 이바다\n2. 주문자 연락처 : 010-0000-0002\n3. 필요하신 날짜 및 시간 : 1월 9일 11시 매장으로 갈게요\n4. 주문하실 제품명 및 수량 : 떡하지 손잡이(설기) 40개\n5. 서비스 스티커 디자인 및 문구 : 돌 3번 / 도윤이의 첫 생일♡\n6. 미니설기 맛 선택 : 초코설기\n     (백설기/꿀설기/초코설기\n      딸기설기/무지개설기)\n7. 미니설기 디자인 선택 :\n     (하트/百/돌/패턴/스티커)",
    ],
    products: [
      { kind: "gift", check: ["miniDesign"], values: { sticker: "도윤이의 첫 생일♡" } },
    ],
  },
  {
    title: "찰떡케이크 양식, 초 빈칸",
    chat: [
      "<찰떡케이크 주문서>\n\n1. 주문자 성함 : 박나무\n2. 주문자 연락처 : 010-0000-0003\n3. 필요하신 날짜 및 시간 : 12월 30일 오전 9시\n4. 주문하실 제품명 : 찰떡케이크 중\n5. 서비스 초 제공여부 : \n     (하트초/숫자초)",
      "매장으로 찾으러 갈게요",
    ],
    products: [{ kind: "stickyCake", check: ["candle"] }],
  },
  {
    title: "설기케이크 대화, 레터링과 연락처 빠짐",
    chat: [
      "무지개설기케이크 2단 하나 주문할게요",
      "1월 3일 오후 1시에 찾으러 갈게요 초는 필요 없어요",
      "이름은 정은하예요",
    ],
    products: [{ kind: "seolgiCake", check: ["lettering"] }],
    customer: ["customerPhone"],
  },
  {
    title: "이바지, 보자기 색상 미정",
    chat: [
      "이바지떡 중 사이즈로 부탁드려요",
      "보자기 색은 청색이랑 홍색 중에 고민이에요",
      "2월 14일 오전 8시에 매장 방문할게요 한별 010-0000-0005",
    ],
    products: [{ kind: "wedding", check: ["wrapColor"] }],
  },
  {
    title: "상차림 양식, 띠 문구가 너무 긺",
    chat: [
      "<상차림 주문서>\n\n1. 주문자 성함 : 최구름\n2. 주문자 연락처 : 010-0000-0006\n3. 필요하신 날짜 및 시간 : 1월 17일 오전 8시\n4. 설기 종류 : 일반설기\n     (일반설기/꿀설기)\n5. 나무합 띠 문구 1 : 김순자 여사님 팔순\n6. 나무합 띠 문구 2 : 축 팔순\n7. 설기 문구 : (6)",
      "배달은 가람아파트 경로당으로 부탁드려요",
    ],
    products: [
      { kind: "tableSet", check: ["band1"], values: { band2: "축 팔순", seolgiText: "팔순" } },
    ],
  },
  {
    title: "말주문, 다 확인됨",
    chat: [
      "백설기 무늬 없는 걸로 2말 주문해요",
      "1월 5일 오전 7시에 찾으러 갈게요 윤새벽 010-0000-0007",
    ],
    products: [{ kind: "bulk" }],
  },
  {
    title: "말주문 양식, 낱개 주문에 수령 방법 빠짐",
    chat: [
      "<말주문 주문서>\n\n1. 주문자 성함 : 남보라\n2. 주문자 연락처 : 010-0000-0010\n3. 필요하신 날짜 및 시간 : 1월 14일 오전 10시\n4. 주문하실 제품명 및 수량 : 꿀설기 30개\n\n*위 주문서를 복사하여 사용해 주세요.\n*제품명 및 가격표는 홈페이지를 참고해 주시기 바랍니다.",
    ],
    products: [{ kind: "bulk", check: ["delivery"], values: { quantity: "30개" } }],
  },
  {
    title: "찰떡케이크 x2, 개수를 놓치지 않음",
    chat: [
      "<찰떡케이크 주문서>\n\n1. 주문자 성함 : 노을빛\n2. 주문자 연락처 : 010-0000-0011\n3. 필요하신 날짜 및 시간 : 1월 21일 오전 9시\n4. 주문하실 제품명 : 찰떡케이크 중 x2\n5. 서비스 초 제공여부 : 하트초\n     (하트초/숫자초)",
      "매장으로 찾으러 갈게요",
    ],
    products: [{ kind: "stickyCake", values: { quantity: "2개" } }],
  },
  {
    title: "택배, 받는 분 연락처 빠짐",
    chat: [
      "녹음1단 2개 택배로 보내고 싶어요",
      "1월 12일 오전 10시까지 도착하게요",
      "보내는 사람 조가을 010-0000-0008",
      "받는 사람 문겨울, 한빛시 가람구 새싹로 33",
    ],
    products: [{ kind: "giftSet" }],
    customer: ["parcel"],
  },
  {
    title: "답례떡과 케이크를 함께, 스티커 필요 없음",
    chat: [
      "답례떡으로 약밥 1개씩 30개랑 백설기케이크 3호 하나요",
      "답례떡은 투명봉투에 하나씩 담아주시고 스티커는 안 붙여주셔도 돼요",
      "케이크에는 칠순 이라고 넣어주시고 하트초로 주세요",
      "둘 다 1월 24일 오전 11시에 찾으러 갈게요 서여름 010-0000-0009",
    ],
    products: [{ kind: "gift" }, { kind: "seolgiCake", values: { lettering: "칠순" } }],
  },
];

async function runCase({ chat, products, customer = [] }: FormCase) {
  const messages = maskMessages(
    chat.map((text, index) => ({ at: `2026-12-18 10:0${index}:00`, user: "손님", text })),
  );
  const { result, usage } = await askAi(messages);
  const checked = checkResult(result, messages);
  const problems: string[] = [];
  const compare = (where: string, flagged: ItemKey[], expected: ItemKey[]) => {
    for (const key of expected) if (!flagged.includes(key)) problems.push(`놓침: ${where} ${key}`);
    for (const key of flagged) if (!expected.includes(key)) problems.push(`잘못된 표시: ${where} ${key}`);
  };
  const kinds = checked.products.map(({ kind }) => kind).join(", ");
  if (kinds !== products.map(({ kind }) => kind).join(", ")) problems.push(`상품이 다름: ${kinds}`);
  products.forEach(({ kind, check = [], values = {} }, index) => {
    const product = checked.products[index];
    if (!product || product.kind === "other") return;
    compare(kind, product.items.filter(needsCheck).map(({ key }) => key), check);
    for (const { key, value } of product.items) {
      if (values[key] && values[key] !== value) problems.push(`값이 다름: ${key} → ${value}`);
    }
  });
  compare("주문자", (checked.customer ?? []).filter(needsCheck).map(({ key }) => key), customer);
  const cost = usage ? (usage.input_tokens * 2 + usage.output_tokens * 10) / 1e6 : 0;
  return { problems, cost, checked };
}

const only = process.argv.slice(2).map(Number);
const chosen = cases.filter((_, index) => only.length === 0 || only.includes(index + 1));
const done = await Promise.allSettled(chosen.map(runCase));
let cost = 0;
let passed = 0;
done.forEach((each, index) => {
  const number = cases.indexOf(chosen[index]) + 1;
  if (each.status === "rejected") {
    console.log(`${number}. 실패 ${chosen[index].title}:`, String(each.reason));
    return;
  }
  cost += each.value.cost;
  if (each.value.problems.length === 0) passed++;
  console.log(`${number}. ${each.value.problems.length === 0 ? "통과" : "틀림"} ${chosen[index].title}`);
  for (const problem of each.value.problems) console.log(`   - ${problem}`);
  if (each.value.problems.length > 0) console.log(JSON.stringify(each.value.checked));
});
console.log(`${chosen.length}건 중 ${passed}건 통과, 요금 약 $${cost.toFixed(3)}`);
if (passed < chosen.length) process.exitCode = 1;
