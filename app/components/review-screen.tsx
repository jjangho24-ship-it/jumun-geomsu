"use client";

import { useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { getRange, parseChat } from "@/lib/chat";
import type { Sample } from "@/lib/samples";
import type { ReviewResult } from "@/lib/types";
import { ResultPanel } from "./result-panel";

type Review = { result: ReviewResult; range: { first: string; last: string } | null };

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
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState("");
  const [isReviewing, setIsReviewing] = useState(false);
  const request = useRef<AbortController | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const chatRange = getRange(parseChat(text));

  // 대화가 바뀌면 옛 결과를 지워, 옛 문구를 고객에게 보내는 일을 막는다
  function changeInput(nextText: string, nextDate: string) {
    request.current?.abort();
    setIsReviewing(false);
    setText(nextText);
    setStartDate(nextDate);
    setReview(null);
    setError("");
  }

  async function openFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      changeInput((await readTextFile(file)).replace(/\r\n/g, "\n"), "");
    } catch {
      setError("파일을 열지 못했어요. 대화를 복사해서 붙여넣어 주세요.");
    }
    // 같은 파일을 다시 골라도 열리게 한다
    input.value = "";
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (isReviewing) return;
    if (text.trim() === "") {
      setError("대화를 먼저 넣어 주세요.");
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setError("");
    setReview(null);
    setIsReviewing(true);
    try {
      const response = await fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, startDate }),
        signal: controller.signal,
      });
      const data = (await response.json()) as Review & { error?: string };
      if (controller.signal.aborted) return;
      if (!response.ok) {
        setError(data.error ?? "검수하지 못했어요. 잠시 뒤에 다시 눌러 주세요.");
        return;
      }
      setReview(data);
    } catch {
      // 검수 중에 대화를 고쳤으면 오류가 아니다
      if (!controller.signal.aborted) {
        setError("검수하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.");
      }
      return;
    } finally {
      if (request.current === controller) setIsReviewing(false);
    }
    // 휴대폰에서는 결과가 아래에 있으니 그곳으로 옮겨 준다
    requestAnimationFrame(() => {
      resultRef.current?.focus({ preventScroll: true });
      resultRef.current?.scrollIntoView({ block: "start" });
    });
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
            onChange={(event) => changeInput(event.target.value, startDate)}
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
                  onClick={() => changeInput(sample.text, sample.startDate ?? "")}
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
            <ResultPanel result={review.result} range={review.range} />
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
