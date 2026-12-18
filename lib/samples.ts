// 화면에서 바로 눌러 볼 수 있는 연습 대화. 모두 지어낸 대화다.
import { readFileSync } from "node:fs";
import { join } from "node:path";

export type Sample = { label: string; text: string; startDate: string | null };

const loadSample = (label: string, file: string, startDate: string | null = null): Sample => ({
  label,
  text: readFileSync(join(process.cwd(), "test", "samples", file), "utf8").replace(/\r\n/g, "\n"),
  startDate,
});

export const samples: Sample[] = [
  loadSample("포장이 빠진 대화", "01-빠짐과-두가지-문구.csv"),
  loadSample("다 확인된 대화", "02-중간에-바뀜.csv"),
  loadSample("예전 주문이 섞인 대화", "03-예전주문과-애매한-답.csv", "2026-12-01"),
  loadSample("상차림 주문서", "04-상차림-주문서.csv"),
];
