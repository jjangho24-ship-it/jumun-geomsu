// 검수 결과의 모양을 정한다. AI 결과, 프로그램 확인, 화면이 모두 이 모양을 함께 쓴다.

/** 답례떡 주문에서 반드시 확인할 6가지 항목 */
export type ItemKey =
  | "riceCake" // 떡 종류와 개수
  | "packaging" // 포장
  | "sticker" // 스티커에 들어갈 이름·문구
  | "quantity" // 총수량
  | "datetime" // 날짜와 시간
  | "delivery"; // 수령 방법

/** 확인됨 / 대화에 없음 / 답이 여러 개이거나 구체적이지 않음 */
export type ItemStatus = "ok" | "missing" | "ambiguous";

export type OrderItem = {
  key: ItemKey;
  status: ItemStatus;
  /** 확정된 값. 확인이 필요하면 null */
  value: string | null;
  /** 근거가 된 대화 원문 */
  evidence: string[];
  /** 고객이 바꾸기 전의 내용 */
  previous: string[];
  /** 답이 여러 개일 때의 후보 */
  candidates: string[];
  source: "chat" | "photo" | null;
};

/** 답례떡: 6가지 항목을 검수한다 */
export type GiftProduct = {
  kind: "gift";
  name: string;
  items: OrderItem[];
};

/** 답례떡이 아닌 상품: 내용만 정리하고 필수 항목은 검수하지 않는다 */
export type OtherProduct = {
  kind: "other";
  name: string;
  details: { label: string; value: string; evidence: string[] }[];
};

/** 대화 하나에 여러 상품이 들어 있을 수 있다 */
export type ReviewResult = {
  products: (GiftProduct | OtherProduct)[];
};
