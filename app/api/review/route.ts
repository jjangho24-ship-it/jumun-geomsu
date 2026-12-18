import OpenAI from "openai";
import { askAi } from "@/lib/ai";
import { isLoggedIn } from "@/lib/auth";
import { filterFrom, getRange, maskMessages, parseChat } from "@/lib/chat";
import { checkResult } from "@/lib/check";
import { MAX_PHOTOS, MAX_PHOTO_BYTES } from "@/lib/photos";

/** AI가 답하는 데 걸리는 시간을 넉넉히 둔다 (초) */
export const maxDuration = 200;

const MAX_LENGTH = 30_000;

const fail = (status: number, error: string) => Response.json({ error }, { status });

/** 사진을 확인해 base64로 바꾼다. 개수나 크기, 형식이 맞지 않으면 null */
async function readPhotos(values: FormDataEntryValue[]): Promise<string[] | null> {
  if (values.length > MAX_PHOTOS) return null;
  const photos: string[] = [];
  for (const value of values) {
    if (typeof value === "string" || value.size > MAX_PHOTO_BYTES) return null;
    const bytes = Buffer.from(await value.arrayBuffer());
    const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    if (!isJpeg) return null;
    photos.push(bytes.toString("base64"));
  }
  return photos;
}

export async function POST(request: Request) {
  if (!(await isLoggedIn())) return fail(401, "로그인이 풀렸어요. 다시 로그인해 주세요.");

  const form = await request.formData().catch(() => null);
  const text = form?.get("text");
  const startDate = form?.get("startDate");
  if (!form || typeof text !== "string" || text.trim() === "") return fail(400, "대화를 먼저 넣어 주세요.");

  const from = typeof startDate === "string" && startDate !== "" ? startDate : null;
  const messages = maskMessages(filterFrom(parseChat(text), from));
  if (messages.length === 0) {
    return fail(400, "이 날짜 이후의 대화가 없어요. 날짜를 바꿔 주세요.");
  }
  if (messages.reduce((sum, message) => sum + message.text.length, 0) > MAX_LENGTH) {
    return fail(413, "대화가 너무 길어요. 이번 주문 부분만 남기거나 날짜를 골라 주세요.");
  }

  const photos = await readPhotos(form.getAll("photo"));
  if (!photos) return fail(400, "사진을 읽지 못했어요. 사진을 빼고 다시 올려 주세요.");

  try {
    const { result } = await askAi(messages, photos, request.signal);
    return Response.json({
      result: checkResult(result, messages, photos.length),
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
