"use client";

import { useState } from "react";
import type { FormEvent } from "react";

export function ReplyForm({ onSubmit }: { onSubmit: (reply: string) => void }) {
  const [reply, setReply] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    if (reply.trim() !== "") onSubmit(reply);
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-line bg-panel p-4 sm:p-5">
      <label htmlFor="reply" className="text-lg font-bold">
        고객 답장이 왔나요?
      </label>
      <p id="reply-help" className="text-base text-soft">
        답장만 붙여넣으면 앞 대화에 이어서 검수해요.
      </p>
      <textarea
        id="reply"
        aria-describedby="reply-help"
        value={reply}
        onChange={(event) => setReply(event.target.value)}
        spellCheck={false}
        className="mt-2 block h-28 w-full resize-y rounded-lg border border-line p-3 text-base"
      />
      <button
        type="submit"
        disabled={reply.trim() === ""}
        className="mt-3 min-h-13 w-full cursor-pointer rounded-lg bg-leaf px-5 text-lg font-bold text-white hover:bg-leaf-dark disabled:cursor-not-allowed disabled:opacity-50"
      >
        다시 검수하기
      </button>
    </form>
  );
}
