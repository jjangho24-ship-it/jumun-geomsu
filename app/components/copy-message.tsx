"use client";

import { useState } from "react";

export function CopyMessage({ title, note, text }: { title: string; note?: string; text: string }) {
  const [status, setStatus] = useState<"" | "copied" | "failed">("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <section className="rounded-xl border border-line bg-panel p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-lg font-bold">{title}</h3>
        <button
          type="button"
          onClick={copy}
          aria-label={`${title} 복사`}
          className="min-h-11 shrink-0 cursor-pointer rounded-lg bg-leaf px-5 font-bold text-white hover:bg-leaf-dark"
        >
          복사
        </button>
      </div>
      {note && <p className="mt-1 font-bold text-warn">{note}</p>}
      <p role="status" className="mt-1 text-base text-leaf empty:hidden">
        {status === "copied" && "복사했어요. 카카오톡에 붙여넣어 주세요."}
        {status === "failed" && "복사하지 못했어요. 아래 글을 직접 골라 복사해 주세요."}
      </p>
      <p className="mt-3 rounded-lg bg-page p-3 whitespace-pre-wrap">{text}</p>
    </section>
  );
}
