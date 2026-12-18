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

/** 시각으로 시작하는 CSV 줄이나 제목 줄인지 */
const CSV_ROW = /^(?:DATE,USER,|\d{4}-\d{2}-\d{2} \d{2}:\d{2}(?::\d{2})?,)/;

/**
 * CSV를 줄 단위로 나눈다. 따옴표 안의 줄바꿈과 쉼표는 내용으로 본다.
 * CSV가 아닌 줄(이어 붙인 답장)은 따옴표와 쉼표까지 그대로 둔다.
 */
function readCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    if (!quoted && field === "" && row.length === 0) {
      const end = text.indexOf("\n", i);
      const line = text.slice(i, end === -1 ? text.length : end);
      if (!CSV_ROW.test(line)) {
        rows.push([line]);
        i += line.length;
        continue;
      }
    }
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
    if (at.trim() === "") continue;
    const last = messages.at(-1);
    if (last && last.at === null) last.text += `\n${at}`;
    else messages.push({ at: null, user: null, text: at });
  }
  return messages;
}

/**
 * 대화 칸의 글이 다른 대화로 통째로 바뀌었는지 확인한다.
 * 이어 쓰거나 일부만 지운 것은 같은 대화로 본다.
 */
export function isOtherChat(before: string, after: string): boolean {
  const shorter = Math.min(before.length, after.length);
  if (before.trim().length < 20) return false;
  let start = 0;
  while (start < shorter && before[start] === after[start]) start++;
  let end = 0;
  while (end < shorter - start && before.at(-1 - end) === after.at(-1 - end)) end++;
  const kept = start + end;
  return kept < before.length / 2 && kept < after.length / 2;
}

/**
 * 고객의 답장을 대화 끝에 이어 붙인다. "1번은 상자로, 2번은 첫 번째 거요" 같은 답장을
 * 이해할 수 있게 앱이 만든 질문도 함께 붙인다. CSV에는 질문이 이미 들어 있으므로 답장만 붙인다.
 */
export function appendReply(text: string, question: string | null, reply: string): string {
  const added = reply.trim();
  const parts =
    question && !CSV_START.test(added)
      ? ["[가게가 보낸 질문]", question, "[고객 답장]", added]
      : [added];
  return [text.trimEnd(), ...parts].join("\n");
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
