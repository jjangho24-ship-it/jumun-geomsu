"use client";

import { useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { appendReply, getRange, isOtherChat, parseChat } from "@/lib/chat";
import { buildMessages } from "@/lib/messages";
import type { Sample } from "@/lib/samples";
import type { Photo } from "@/lib/photos";
import { PhotoPicker } from "./photo-picker";
import { ReplyForm } from "./reply-form";
import { ResultPanel } from "./result-panel";
import type { Review } from "./result-panel";

/** 다시 시도하면 풀릴 수 있는 오류 */
type Failure = { message: string; needsLogin?: true };

/** 카카오톡에서 저장한 파일을 읽는다. 옛 한글 방식(EUC-KR) 파일도 깨지지 않게 한다. */
async function readTextFile(file: File): Promise<string> {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("euc-kr").decode(bytes);
  }
}

export function ReviewScreen({ samples }: { samples: Sample[] }) {
  const [text, setText] = useState("");
  const [startDate, setStartDate] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState("");
  const [failure, setFailure] = useState<Failure | null>(null);
  const [isReviewing, setIsReviewing] = useState(false);
  const request = useRef<AbortController | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const chatRange = getRange(parseChat(text));

  // 대화가 바뀌면 옛 결과를 지워, 옛 문구를 고객에게 보내는 일을 막는다
  function changeInput(nextText: string, nextDate: string) {
    clearReview();
    setText(nextText);
    setStartDate(nextDate);
    // 다른 고객의 사진이 섞이지 않게, 대화를 비우면 사진도 뺀다
    if (nextText.trim() === "") replacePhotos([]);
  }

  /** 다른 대화를 통째로 불러온다. 앞 대화의 사진은 뺀다 */
  function openChat(nextText: string, nextDate: string) {
    changeInput(nextText, nextDate);
    replacePhotos([]);
  }

  function editChat(nextText: string) {
    if (!isOtherChat(text, nextText)) {
      changeInput(nextText, startDate);
      return;
    }
    // 지우지 않고 덮어 붙였을 때도 앞 고객의 사진과 시작 날짜가 남지 않게 한다
    openChat(nextText, "");
    if (photos.length > 0) {
      setError("다른 대화로 바뀌어서 앞 사진을 뺐어요. 같은 주문이면 사진을 다시 올려 주세요.");
    }
  }

  function replacePhotos(next: Photo[]) {
    for (const photo of photos) if (!next.includes(photo)) URL.revokeObjectURL(photo.url);
    setPhotos(next);
  }

  function clearReview() {
    request.current?.abort();
    setIsReviewing(false);
    setReview(null);
    setError("");
    setFailure(null);
  }

  async function openFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      openChat((await readTextFile(file)).replace(/\r\n/g, "\n"), "");
    } catch {
      setError("파일을 열지 못했어요. 대화를 복사해서 붙여넣어 주세요.");
    }
    // 같은 파일을 다시 골라도 열리게 한다
    input.value = "";
  }

  function showResultArea() {
    // 휴대폰에서는 결과가 아래에 있으니 그곳으로 옮겨 준다
    requestAnimationFrame(() => {
      resultRef.current?.focus({ preventScroll: true });
      resultRef.current?.scrollIntoView({ block: "start" });
    });
  }

  async function runReview(chat: string) {
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setFailure(null);
    setReview(null);
    setIsReviewing(true);
    showResultArea();
    try {
      const form = new FormData();
      form.set("text", chat);
      form.set("startDate", startDate);
      for (const { blob } of photos) form.append("photo", blob, "photo.jpg");
      const response = await fetch("/api/review", {
        method: "POST",
        body: form,
        signal: controller.signal,
      });
      const data = (await response.json()) as Review & { error?: string };
      if (controller.signal.aborted) return;
      if (response.ok) setReview(data);
      else if (response.status === 401) setFailure({ message: data.error ?? "", needsLogin: true });
      else if (response.status >= 500) setFailure({ message: data.error ?? "검수하지 못했어요." });
      // 대화를 고쳐야 하는 오류는 다시 시도해도 소용없으므로 입력 칸 아래에 알린다
      else setError(data.error ?? "대화를 확인해 주세요.");
      showResultArea();
    } catch {
      // 검수 중에 대화를 고쳤으면 오류가 아니다
      if (controller.signal.aborted) return;
      setFailure({ message: "검수하지 못했어요. 인터넷 연결을 확인해 주세요." });
    } finally {
      if (request.current === controller) setIsReviewing(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (isReviewing) return;
    if (text.trim() === "") setError("대화를 먼저 넣어 주세요.");
    else void runReview(text);
  }

  function addReply(reply: string) {
    const messages = review && buildMessages(review.result);
    const nextText = appendReply(
      text,
      messages?.kind === "question" ? messages.question : null,
      reply,
    );
    setText(nextText);
    void runReview(nextText);
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-10">
      <h1 className="text-2xl font-bold text-leaf">주문검수</h1>

      <div className="mt-5 grid items-start gap-6 lg:grid-cols-2">
        <form onSubmit={submit} className="rounded-xl border border-line bg-panel p-4 sm:p-6">
          <label htmlFor="chat" className="text-lg font-bold">
            상담 대화
          </label>
          <textarea
            id="chat"
            value={text}
            onChange={(event) => editChat(event.target.value)}
            placeholder="카카오톡 대화를 붙여넣어 주세요"
            spellCheck={false}
            className="mt-2 block h-64 w-full resize-y rounded-lg border border-line p-3 text-base placeholder:text-soft lg:h-80"
          />

          <p className="mt-2 text-base text-soft">
            전화번호와 주소는 자동으로 가려요. 못 가리는 주소도 있으니 보이면 지워 주세요.
          </p>

          <label className="mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-leaf px-4 font-medium text-leaf hover:bg-leaf-pale has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-leaf">
            대화 파일 열기
            <input type="file" accept=".csv,.txt" onChange={openFile} className="sr-only" />
          </label>

          {text.trim() !== "" && (
            <div className="mt-5">
              {chatRange ? (
                <>
                  <label htmlFor="start-date" className="font-bold">
                    언제부터 볼까요?
                  </label>
                  <input
                    id="start-date"
                    type="date"
                    value={startDate}
                    min={chatRange.first.slice(0, 10)}
                    max={chatRange.last.slice(0, 10)}
                    onChange={(event) => changeInput(text, event.target.value)}
                    className="mt-1 block min-h-11 rounded-lg border border-line px-3"
                  />
                  <p className="mt-1 text-base text-soft">비워 두면 대화 전체를 봐요.</p>
                </>
              ) : (
                <p className="text-base text-soft">
                  날짜가 없는 대화예요. 이번 주문 부분만 남겨 주세요.
                </p>
              )}
            </div>
          )}

          <PhotoPicker
            photos={photos}
            onChange={(next) => {
              clearReview();
              replacePhotos(next);
            }}
          />

          <button
            type="submit"
            disabled={isReviewing}
            className="mt-5 min-h-13 w-full cursor-pointer rounded-lg bg-leaf px-5 text-lg font-bold text-white hover:bg-leaf-dark disabled:cursor-wait disabled:opacity-70"
          >
            {isReviewing ? "검수하고 있어요" : "검수하기"}
          </button>
          <p role="alert" className="mt-3 font-medium text-warn empty:hidden">
            {error}
          </p>

          <fieldset className="mt-6 border-t border-line pt-4">
            <legend className="sr-only">연습 대화</legend>
            <p className="text-base text-soft">연습 대화로 먼저 해 보세요.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {samples.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => openChat(sample.text, sample.startDate ?? "")}
                  className="min-h-11 cursor-pointer rounded-lg bg-leaf-pale px-3 text-base text-leaf-dark hover:bg-line"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </fieldset>
        </form>

        <div ref={resultRef} tabIndex={-1} className="scroll-mt-4 outline-none">
          {review ? (
            <div className="space-y-5">
              <ResultPanel {...review} photoUrls={photos.map(({ url }) => url)} />
              <ReplyForm onSubmit={addReply} />
            </div>
          ) : failure ? (
            <div role="alert" className="rounded-xl border border-line bg-panel p-5 sm:p-6">
              <p className="font-bold text-warn">{failure.message}</p>
              {failure.needsLogin && (
                <p className="mt-1">
                  <a
                    href="/login"
                    target="_blank"
                    className="font-bold text-leaf underline underline-offset-4"
                  >
                    새 창에서 로그인
                  </a>
                  한 뒤 여기로 돌아와 다시 시도해 주세요. 넣은 대화는 그대로 있어요.
                </p>
              )}
              <button
                type="button"
                onClick={() => runReview(text)}
                className="mt-4 min-h-11 cursor-pointer rounded-lg bg-leaf px-5 font-bold text-white hover:bg-leaf-dark"
              >
                다시 시도
              </button>
            </div>
          ) : (
            <p
              role="status"
              className="rounded-xl border border-dashed border-line p-6 text-center text-soft"
            >
              {isReviewing
                ? "AI가 대화를 읽고 있어요. 1분쯤 걸릴 수 있어요."
                : "검수 결과가 여기에 나와요."}
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
