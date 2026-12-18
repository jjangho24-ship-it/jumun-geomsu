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
// "당진 무수동로 12"처럼 "시"나 "군"을 빼고 적는 지역 이름
const CITY =
  "(?:수원|성남|의정부|안양|부천|광명|평택|동두천|안산|고양|과천|구리|남양주|오산|시흥|군포|의왕|하남|용인|파주|이천|안성|김포|화성|광주|양주|포천|여주|연천|가평|양평|" +
  "춘천|원주|강릉|동해|태백|속초|삼척|홍천|횡성|영월|평창|정선|철원|화천|양구|인제|고성|양양|청주|충주|제천|보은|옥천|영동|증평|진천|괴산|음성|단양|" +
  "천안|공주|보령|아산|서산|논산|계룡|당진|금산|부여|서천|청양|홍성|예산|태안|전주|군산|익산|정읍|남원|김제|완주|진안|무주|장수|임실|순창|고창|부안|" +
  "목포|여수|순천|나주|광양|담양|곡성|구례|고흥|보성|화순|장흥|강진|해남|영암|무안|함평|영광|장성|완도|진도|신안|" +
  "포항|경주|김천|안동|구미|영주|영천|상주|문경|경산|의성|청송|영양|영덕|청도|고령|성주|칠곡|예천|봉화|울진|울릉|" +
  "창원|진주|통영|사천|김해|밀양|거제|양산|의령|함안|창녕|남해|하동|산청|함양|거창|합천|서귀포)";
// "다시", "그러면"처럼 지역 이름이 아닌 말은 뺀다
const NOT_AREA =
  "(?:다시|혹시|잠시|역시|몇시|일시|필요시|[가-힣]*(?:러면|하면|되면|으면|다면|라면|시면|니면|려면))";
const AREA = `(?!${NOT_AREA}\\s)[가-힣]+(?:시|군|구|읍|면)`;
const REGION = `(?:${SIDO}\\s+)?(?:(?:(?<![가-힣])${CITY}\\s+)(?:${AREA}\\s+)*|(?:${AREA}\\s+)+)`;
// "떡으로", "이걸로", "그대로"의 "로"는 길 이름이 아니다
const ROAD = "[가-힣0-9]*[가-힣](?<![으걸거])(?<!그대)(?:로|길)";
const ROAD_NUMBER = "\\s*\\d+(?:번길\\s*\\d+)?(?:-\\d+)?";
// 번호 뒤에 개수나 시간 단위가 오면 주소가 아니라 주문 내용이다
const NOT_COUNT = "(?![\\d-])(?!\\s*(?:개|세트|상자|박스|봉|팩|명|인|시|분|월|일|원|번(?!지|길)|말|kg|호(?!수)))";
const DETAIL = "(?:,?\\s*\\d{1,4}동)?(?:\\s*\\d{1,4}호)?";
const ROAD_ADDRESS = new RegExp(
  `${REGION}${ROAD}${ROAD_NUMBER}${NOT_COUNT}${DETAIL}`,
  "g",
);
// 지역 이름이 없어도 바로 뒤에 배달 이야기가 나오면 주소로 본다
const ROAD_TO_DELIVER = new RegExp(
  `${ROAD}${ROAD_NUMBER}${NOT_COUNT}${DETAIL}(?=\\s*(?:으로|로|에|까지)?\\s*(?:배달|택배|보내))`,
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
    .replace(ROAD_TO_DELIVER, MASKED_ADDRESS)
    .replace(LOT_ADDRESS, MASKED_ADDRESS)
    .replace(APARTMENT, MASKED_ADDRESS);
}
