// AI를 연결하기 전까지 쓰는 연습용 결과. 5번 작업(AI 연결)에서 지운다.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReviewResult } from "./types";

export type Sample = {
  label: string;
  text: string;
  startDate: string | null;
  result: ReviewResult;
};

const read = (name: string) =>
  readFileSync(join(process.cwd(), "test", "samples", name), "utf8").replace(/\r\n/g, "\n");

function loadSample(label: string, answerFile: string): Sample {
  const answer = JSON.parse(read(answerFile)) as {
    chats: string[];
    startDate: string | null;
    result: ReviewResult;
  };
  return {
    label,
    text: answer.chats.map(read).join(""),
    startDate: answer.startDate,
    result: answer.result,
  };
}

export const samples: Sample[] = [
  loadSample("포장이 빠진 대화", "01-정답.json"),
  loadSample("다 확인된 대화", "02-정답.json"),
  loadSample("예전 주문이 섞인 대화", "03-정답.json"),
];
