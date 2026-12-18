import OpenAI from "openai";
import { askAi } from "@/lib/ai";
import { isLoggedIn } from "@/lib/auth";
import { filterFrom, getRange, maskMessages, parseChat } from "@/lib/chat";
import { checkResult } from "@/lib/check";

/** AI가 답하는 데 걸리는 시간을 넉넉히 둔다 (초) */
export const maxDuration = 200;

const MAX_LENGTH = 30_000;

const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(request: Request) {
  if (!(await isLoggedIn())) return fail(401, "로그인이 풀렸어요. 다시 로그인해 주세요.");

  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) return fail(400, "대화를 먼저 넣어 주세요.");
  const { text, startDate } = body as { text?: unknown; startDate?: unknown };
  if (typeof text !== "string" || text.trim() === "") return fail(400, "대화를 먼저 넣어 주세요.");

  const from = typeof startDate === "string" && startDate !== "" ? startDate : null;
  const messages = maskMessages(filterFrom(parseChat(text), from));
  if (messages.length === 0) {
    return fail(400, "이 날짜 이후의 대화가 없어요. 날짜를 바꿔 주세요.");
  }
  if (messages.reduce((sum, message) => sum + message.text.length, 0) > MAX_LENGTH) {
    return fail(413, "대화가 너무 길어요. 이번 주문 부분만 남기거나 날짜를 골라 주세요.");
  }

  try {
    const { result } = await askAi(messages, request.signal);
    return Response.json({
      result: checkResult(result, messages),
      range: getRange(messages),
      hasUndated: messages.some(({ at }) => at === null),
    });
  } catch (error) {
    // 고객 대화가 기록에 남지 않게 오류 종류만 적는다
    console.error(
      "검수 실패:",
      error instanceof OpenAI.APIError
        ? `${error.name} ${error.status ?? ""} ${error.code ?? ""}`
        : error instanceof SyntaxError
          ? "답의 모양이 잘못됨"
          : error instanceof Error
            ? error.message
            : "알 수 없음",
    );
    return fail(502, "검수하지 못했어요. 넣은 대화는 그대로 있어요.");
  }
}
