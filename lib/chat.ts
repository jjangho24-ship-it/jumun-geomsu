// 채널 관리자센터에서 저장한 CSV(DATE,USER,MESSAGE)나 복사해 붙여넣은 글을 읽는다.
import { maskPersonalInfo } from "./mask.ts";

export type ChatMessage = {
  /** "2026-12-07 10:12:05". 붙여넣은 글처럼 시각을 모르면 null */
  at: string | null;
  user: string | null;
  text: string;
};

const CSV_START = /^(?:DATE,USER,MESSAGE\s*(?:\n|$)|\d{4}-\d{2}-\d{2} \d{2}:\d{2}(?::\d{2})?,)/;
const DATE_TIME = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/;

/** CSV를 줄 단위로 나눈다. 따옴표 안의 줄바꿈과 쉼표는 내용으로 본다. */
function readCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') field += char;
      else if (text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = false;
    } else if (char === '"' && field === "") quoted = true;
    else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      rows.push([...row, field]);
      row = [];
      field = "";
    } else field += char;
  }
  if (field !== "" || row.length > 0) rows.push([...row, field]);
  return rows;
}

export function parseChat(input: string): ChatMessage[] {
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (text === "") return [];
  if (!CSV_START.test(text)) return [{ at: null, user: null, text }];

  const messages: ChatMessage[] = [];
  for (const [at, user = "", ...rest] of readCsv(text)) {
    const message = rest.join(",");
    if (at === "DATE" && user === "USER") continue;
    if (DATE_TIME.test(at)) {
      messages.push({ at, user, text: message });
      continue;
    }
    // CSV 아래에 그냥 붙여넣은 답장도 버리지 않는다
    const line = [at, user, ...rest].filter((part) => part !== "").join(",");
    if (line.trim() === "") continue;
    const last = messages.at(-1);
    if (last && last.at === null) last.text += `\n${line}`;
    else messages.push({ at: null, user: null, text: line });
  }
  return messages;
}

/** 시작 날짜("2026-12-01") 이후만 남긴다. 시각을 모르는 글은 새로 붙인 것으로 보고 남긴다. */
export function filterFrom(messages: ChatMessage[], startDate: string | null): ChatMessage[] {
  if (!startDate) return messages;
  return messages.filter(({ at }) => at === null || at.slice(0, 10) >= startDate);
}

/** 검수한 대화의 첫 시각과 마지막 시각. 시각이 없는 글이면 null */
export function getRange(messages: ChatMessage[]): { first: string; last: string } | null {
  const times = messages.flatMap(({ at }) => (at ? [at] : [])).sort();
  return times.length > 0 ? { first: times[0], last: times[times.length - 1] } : null;
}

export function maskMessages(messages: ChatMessage[]): ChatMessage[] {
  return messages.map((message) => ({ ...message, text: maskPersonalInfo(message.text) }));
}
