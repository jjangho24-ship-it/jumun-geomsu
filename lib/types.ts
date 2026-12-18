// 검수 결과의 모양을 정한다. AI 결과, 프로그램 확인, 화면이 모두 이 모양을 함께 쓴다.

/** 주문에서 확인하는 항목의 이름 */
export const ITEM_LABELS = {
  riceCake: "떡 종류와 개수",
  miniFlavor: "미니설기 맛",
  miniDesign: "미니설기 디자인",
  packaging: "포장",
  sticker: "스티커 문구",
  stickerDesign: "스티커 디자인",
  product: "제품",
  quantity: "총수량",
  lettering: "레터링 문구",
  candle: "초",
  wrapColor: "보자기 색상",
  seolgiType: "설기 종류",
  band1: "나무합 띠 문구 1",
  band2: "나무합 띠 문구 2",
  seolgiText: "설기 문구",
  datetime: "날짜와 시간",
  delivery: "수령 방법",
  customerName: "주문자 성함",
  customerPhone: "주문자 연락처",
  parcel: "택배 받는 분",
} as const;

export type ItemKey = keyof typeof ITEM_LABELS;

/**
 * 상품마다 반드시 확인할 항목. 카카오톡 채널의 주문서 양식을 따른다(docs/상품정보.md).
 * 양식에 없는 수령 방법은 모든 상품에, 포장은 PRD에 따라 답례떡에 넣었다.
 */
export const FORM_ITEMS = {
  gift: [
    "riceCake",
    "miniFlavor",
    "miniDesign",
    "packaging",
    "sticker",
    "stickerDesign",
    "quantity",
    "datetime",
    "delivery",
  ],
  giftSet: ["product", "quantity", "datetime", "delivery"],
  stickyCake: ["product", "quantity", "candle", "datetime", "delivery"],
  seolgiCake: ["product", "quantity", "lettering", "candle", "datetime", "delivery"],
  wedding: ["product", "quantity", "wrapColor", "datetime", "delivery"],
  tableSet: ["quantity", "seolgiType", "band1", "band2", "seolgiText", "datetime", "delivery"],
  bulk: ["product", "quantity", "datetime", "delivery"],
} as const satisfies Record<string, readonly ItemKey[]>;

export type ProductKind = keyof typeof FORM_ITEMS;
export const PRODUCT_KINDS = Object.keys(FORM_ITEMS) as ProductKind[];

/** 상품과 상관없이 주문 전체에서 한 번 확인할 항목 */
export const CUSTOMER_KEYS = ["customerName", "customerPhone", "parcel"] as const;

/** 주문에 따라 필요 없을 수 있는 항목 */
export const OPTIONAL_KEYS: readonly ItemKey[] = [
  "miniFlavor",
  "miniDesign",
  "sticker",
  "stickerDesign",
  "parcel",
];

/** 개수를 말하지 않으면 1개로 보는 상품. 주문서에 수량 칸이 없다 */
export const isOneByDefault = (kind: ProductKind) =>
  kind === "stickyCake" || kind === "seolgiCake" || kind === "wedding" || kind === "tableSet";

/** "필요 없음"으로 둘 수 있는 항목인지 */
export const isOptional = (key: ItemKey, kind?: ProductKind) =>
  OPTIONAL_KEYS.includes(key) || (key === "quantity" && kind !== undefined && isOneByDefault(kind));

/** 확인됨 / 대화에 없음 / 답이 여러 개이거나 구체적이지 않음 / 이 주문에는 필요 없음 */
export type ItemStatus = "ok" | "missing" | "ambiguous" | "none";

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
  /** 사진에서 읽었으면 몇 번째 사진인지 (1부터) */
  photo?: number;
  /** 프로그램이 "확인 필요"로 바꾼 까닭. 직원에게 보여 준다 */
  reason?: string;
};

/** 주문서 양식이 있는 상품: 정해진 항목을 검수한다 */
export type CheckedProduct = {
  kind: ProductKind;
  name: string;
  items: OrderItem[];
};

export type OtherDetail = {
  label: string;
  value: string;
  evidence: string[];
  /** 사진에서 읽었으면 몇 번째 사진인지 (1부터) */
  photo?: number;
  /** 근거를 대화에서 찾지 못했을 때만 true */
  needsCheck?: true;
};

/** 주문서 양식이 없는 상품: 내용만 정리하고 필수 항목은 검수하지 않는다 */
export type OtherProduct = {
  kind: "other";
  name: string;
  details: OtherDetail[];
};

/** 대화 하나에 여러 상품이 들어 있을 수 있다 */
export type ReviewResult = {
  /** 주문자 정보. 상품이 없으면 비어 있다 */
  customer?: OrderItem[];
  products: (CheckedProduct | OtherProduct)[];
};
