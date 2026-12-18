import { countNeedsCheck } from "@/lib/check";
import { buildMessages } from "@/lib/messages";
import { ITEM_LABELS } from "@/lib/types";
import type { OrderItem, OtherDetail, ReviewResult } from "@/lib/types";
import { CopyMessage } from "./copy-message";

export type Review = {
  result: ReviewResult;
  range: { first: string; last: string } | null;
  /** 시각을 모르는 글(이어 붙인 답장 등)도 함께 봤는지 */
  hasUndated: boolean;
};

/** "2026-12-07 10:12:05" → "12월 7일 10:12" */
function readableTime(at: string): string {
  const [, month, day, time] = at.match(/^\d{4}-(\d{2})-(\d{2}) (\d{2}:\d{2})/) ?? [];
  return month ? `${Number(month)}월 ${Number(day)}일 ${time}` : at;
}

function Row({
  label,
  needsCheck,
  children,
  evidence,
}: {
  label: string;
  needsCheck: boolean;
  children: React.ReactNode;
  evidence: string[];
}) {
  return (
    <div className={`px-4 py-3 sm:px-5 ${needsCheck ? "bg-warn-pale" : ""}`}>
      <dt className="flex flex-wrap items-center gap-2 text-base text-soft">
        {label}
        {needsCheck && (
          <span className="rounded bg-warn px-2 py-0.5 text-sm font-bold text-white">확인 필요</span>
        )}
      </dt>
      <dd className="mt-0.5">
        {children}
        {evidence.length > 0 && (
          <details className="mt-1 text-base text-soft">
            <summary className="inline-block cursor-pointer py-1 underline underline-offset-4">
              대화 보기
            </summary>
            <ul className="mt-1 space-y-1 border-l-2 border-line pl-3">
              {evidence.map((quote) => (
                <li key={quote} className="whitespace-pre-wrap">
                  {quote}
                </li>
              ))}
            </ul>
          </details>
        )}
      </dd>
    </div>
  );
}

function ItemRow({ item }: { item: OrderItem }) {
  const needsCheck = item.status !== "ok";
  return (
    <Row label={ITEM_LABELS[item.key]} needsCheck={needsCheck} evidence={item.evidence}>
      {needsCheck ? (
        <>
          <p className="font-bold text-warn">
            {item.status === "missing"
              ? "대화에 없어요"
              : (item.reason ??
                (item.candidates.length > 1 ? "답이 여러 개예요" : "정확하지 않아요"))}
          </p>
          {item.candidates.length > 1 && (
            <ul className="mt-1 list-disc pl-5">
              {item.candidates.map((candidate) => (
                <li key={candidate} className="whitespace-pre-wrap">
                  {candidate}
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <p className="text-lg font-bold whitespace-pre-wrap">{item.value}</p>
      )}
      {item.previous.length > 0 && (
        <p className="text-base text-soft">
          바뀌기 전: <s>{item.previous.join(", ")}</s>
        </p>
      )}
    </Row>
  );
}

function DetailRow({ detail }: { detail: OtherDetail }) {
  return (
    <Row
      label={detail.label}
      needsCheck={detail.needsCheck ?? false}
      evidence={detail.needsCheck ? [] : detail.evidence}
    >
      {detail.needsCheck ? (
        <p className="font-bold text-warn">근거가 되는 대화를 찾지 못했어요</p>
      ) : (
        <p className="text-lg font-bold whitespace-pre-wrap">{detail.value}</p>
      )}
    </Row>
  );
}

export function ResultPanel({ result, range, hasUndated }: Review) {
  const count = countNeedsCheck(result);
  const messages = buildMessages(result);

  return (
    <div className="space-y-5">
      <section
        aria-label="검수 결과"
        className={`rounded-xl p-4 text-white sm:p-5 ${count > 0 ? "bg-warn" : "bg-leaf"}`}
      >
        <h2 className="text-xl font-bold">
          {messages === null
            ? "주문 내용을 찾지 못했어요"
            : count > 0
              ? `확인 필요 ${count}개`
              : "빠진 내용이 없어요"}
        </h2>
        {range && (
          <p className="mt-1 text-base">
            {readableTime(range.first)} ~ {readableTime(range.last)} 대화
            {hasUndated ? "와 이어 붙인 답장을" : "를"} 봤어요
          </p>
        )}
      </section>

      {result.products.map((product, index) => (
        <section
          key={`${product.name}-${index}`}
          className="overflow-hidden rounded-xl border border-line bg-panel"
        >
          <h3 className="px-4 pt-4 pb-2 text-lg font-bold sm:px-5">{product.name}</h3>
          {product.kind === "other" && (
            <p className="px-4 pb-2 text-base text-soft sm:px-5">
              필수 항목 검수는 안 됨. 빠진 내용은 직접 확인해 주세요.
            </p>
          )}
          <dl className="divide-y divide-line border-t border-line">
            {product.kind === "gift"
              ? product.items.map((item) => <ItemRow key={item.key} item={item} />)
              : product.details.map((detail, at) => (
                  <DetailRow key={`${detail.label}-${at}`} detail={detail} />
                ))}
          </dl>
        </section>
      ))}

      {messages?.kind === "question" && (
        <CopyMessage title="고객에게 보낼 질문" text={messages.question} />
      )}
      {messages?.kind === "confirm" && (
        <>
          <CopyMessage title="1. 주문 내역 확인" text={messages.confirm} />
          <CopyMessage
            title="2. 주문 완료 안내"
            note="고객이 맞다고 답장한 뒤에 보내세요."
            text={messages.done}
          />
        </>
      )}
    </div>
  );
}
