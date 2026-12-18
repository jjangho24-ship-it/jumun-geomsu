// AI에 보내기 전에 전화번호, 계좌번호, 주소를 가린다.
// 주소는 적는 방식이 다양해 모두 잡지는 못한다. 주문 수량까지 가리는 실수를 막기 위해
// "시·군·구 + 도로명 + 번호"처럼 주소가 분명한 경우만 가린다.

export const MASKED_PHONE = "[전화번호 가림]";
export const MASKED_ACCOUNT = "[계좌번호 가림]";
export const MASKED_ADDRESS = "[주소 가림]";

const MOBILE = /(?<!\d)(?:\+?82[ .-]*)?0?1[016789][ .-]*\d{3,4}[ .-]*\d{4}(?!\d)/g;
const LANDLINE = /(?<!\d)0(?:2|[3-6]\d|70|50\d)[ .)-]*\d{3,4}[ .-]*\d{4}(?!\d)/g;

const HYPHENATED_NUMBER = /(?<!\d)\d{2,6}(?:-\d{2,8}){2,3}(?!\d)/g;
const LONG_NUMBER = /(?<!\d)\d{10,16}(?!\d)/g;

const SIDO =
  "(?:서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주|충청[남북]도|전라[남북]도|경상[남북]도)(?:특별자치시|특별자치도|특별시|광역시|시|도)?";
// "다시", "혹시"처럼 지역 이름이 아닌 말은 뺀다
const AREA = "(?!(?:다시|혹시|잠시|역시|몇시|일시|필요시)\\s)[가-힣]+(?:시|군|구|읍|면)";
const REGION = `(?:${SIDO}\\s+)?(?:${AREA}\\s+)+`;
// 번호 뒤에 개수나 시간 단위가 오면 주소가 아니라 주문 내용이다
const NOT_COUNT = "(?![\\d-])(?!\\s*(?:개|세트|상자|박스|봉|팩|명|인|시|분|월|일|원|번(?!지|길)|말|kg|호(?!수)))";
const DETAIL = "(?:,?\\s*\\d{1,4}동)?(?:\\s*\\d{1,4}호)?";
const ROAD_ADDRESS = new RegExp(
  `${REGION}[가-힣0-9]*[가-힣](?<!으)(?:로|길)\\s*\\d+(?:번길\\s*\\d+)?(?:-\\d+)?${NOT_COUNT}${DETAIL}`,
  "g",
);
const LOT_ADDRESS = new RegExp(
  `${REGION}[가-힣0-9]+(?:동|리|가)\\s*\\d+(?:-\\d+)?(?:번지)?${NOT_COUNT}${DETAIL}`,
  "g",
);
const APARTMENT = /\d{1,4}동\s*\d{1,4}호/g;

export function maskPersonalInfo(text: string): string {
  return text
    .replace(MOBILE, MASKED_PHONE)
    .replace(LANDLINE, MASKED_PHONE)
    .replace(HYPHENATED_NUMBER, (found) =>
      // 2026-12-19 같은 날짜(8자리)는 남긴다
      found.replace(/\D/g, "").length >= 10 ? MASKED_ACCOUNT : found,
    )
    .replace(LONG_NUMBER, MASKED_ACCOUNT)
    .replace(ROAD_ADDRESS, MASKED_ADDRESS)
    .replace(LOT_ADDRESS, MASKED_ADDRESS)
    .replace(APARTMENT, MASKED_ADDRESS);
}
