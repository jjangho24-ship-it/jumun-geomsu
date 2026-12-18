"use client";

import Image from "next/image";
import { useState } from "react";
import { countNeedsCheck, hasUncheckedProduct, isHidden, needsCheck } from "@/lib/check";
import { MASKED_PHONE } from "@/lib/mask";
import { buildMessages } from "@/lib/messages";
import {
  DELIVERY_ZONES,
  findDeliveryFee,
  findPrice,
  isDelivered,
  sumPrices,
  won,
} from "@/lib/prices";
import type { DeliveryZone, Price } from "@/lib/prices";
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
  photo,
  photoUrls,
}: {
  label: string;
  needsCheck: boolean;
  children: React.ReactNode;
  evidence: string[];
  photo?: number;
  photoUrls: string[];
}) {
  const photoUrl = photo && photoUrls[photo - 1];
  return (
    <div className={`px-4 py-3 sm:px-5 ${needsCheck ? "bg-warn-pale" : ""}`}>
      <dt className="flex flex-wrap items-center gap-2 text-base text-soft">
        {label}
        {needsCheck && (
          <span className="rounded bg-warn px-2 py-0.5 text-sm font-bold text-white">확인 필요</span>
        )}
        {photo && (
          <span className="rounded bg-leaf-pale px-2 py-0.5 text-sm font-bold text-leaf-dark">
            사진에서 읽음
          </span>
        )}
      </dt>
      <dd className="mt-0.5">
        {children}
        {photoUrl && (
          <details className="mt-1 text-base text-soft">
            <summary className="inline-block cursor-pointer py-1 underline underline-offset-4">
              사진 {photo} 보고 비교하기
            </summary>
            <Image
              src={photoUrl}
              alt={`고객이 보낸 사진 ${photo}`}
              width={800}
              height={800}
              unoptimized
              className="mt-1 h-auto w-full rounded-lg border border-line"
            />
          </details>
        )}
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

function ItemRow({ item, photoUrls }: { item: OrderItem; photoUrls: string[] }) {
  const isUnclear = needsCheck(item);
  return (
    <Row
      label={ITEM_LABELS[item.key]}
      needsCheck={isUnclear}
      evidence={item.evidence}
      photo={item.photo}
      photoUrls={photoUrls}
    >
      {isUnclear ? (
        <>
          <p className="font-bold text-warn">
            {item.status === "missing"
              ? "대화에 없어요"
              : (item.reason ??
                (item.candidates.length > 1
                  ? "답이 여러 개예요"
                  : item.photo
                    ? "사진만으로는 정확히 알 수 없어요"
                    : "정확하지 않아요"))}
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
        <p className="text-lg font-bold whitespace-pre-wrap">
          {item.status === "none"
            ? "필요 없다고 하셨어요"
            : item.value === MASKED_PHONE
              ? "대화에 있어요"
              : item.value}
        </p>
      )}
      {item.previous.length > 0 && (
        <p className="text-base text-soft">
          바뀌기 전: <s>{item.previous.join(", ")}</s>
        </p>
      )}
    </Row>
  );
}

function ItemRows({ items, photoUrls }: { items: OrderItem[]; photoUrls: string[] }) {
  return items
    .filter((item) => !isHidden(item))
    .map((item) => <ItemRow key={item.key} item={item} photoUrls={photoUrls} />);
}

function DetailRow({ detail, photoUrls }: { detail: OtherDetail; photoUrls: string[] }) {
  return (
    <Row
      label={detail.label}
      needsCheck={detail.needsCheck ?? false}
      evidence={detail.needsCheck || detail.photo ? [] : detail.evidence}
      photo={detail.needsCheck ? undefined : detail.photo}
      photoUrls={photoUrls}
    >
      {detail.needsCheck ? (
        <p className="font-bold text-warn">근거가 되는 대화를 찾지 못했어요</p>
      ) : (
        <p className="text-lg font-bold whitespace-pre-wrap">{detail.value}</p>
      )}
    </Row>
  );
}

/** 가격표로 계산한 금액 */
function PriceRow({ price }: { price: Price | null }) {
  return (
    <div className="px-4 py-3 sm:px-5">
      <dt className="text-base text-soft">금액</dt>
      <dd className="mt-0.5">
        {price === null ? (
          <p>가격표에서 정하지 못했어요. 직접 확인해 주세요.</p>
        ) : (
          <>
            <p className="text-lg font-bold">
              {price.total === null ? "수량이 정해지면 계산해요" : won(price.total)}
            </p>
            <p className="text-base text-soft">
              {price.name} 1{price.unit} {won(price.unitPrice)}
              {price.isAssumedOne
                ? " (개수가 없어 1개로 계산했어요)"
                : price.count !== null && ` × ${price.count}${price.unit}`}
            </p>
          </>
        )}
      </dd>
    </div>
  );
}

/** 거리마다 배달료가 달라서 직원이 직접 고른다. 다시 누르면 취소된다 */
function DeliveryPicker({
  result,
  zone,
  onChange,
}: {
  result: ReviewResult;
  zone: DeliveryZone | null;
  onChange: (zone: DeliveryZone | null) => void;
}) {
  return (
    <div role="group" aria-labelledby="delivery-fee" className="mt-3">
      <p id="delivery-fee" className="font-bold">
        배달 거리를 골라 주세요
      </p>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {DELIVERY_ZONES.map((each) => {
          const isChosen = each === zone;
          const fee = findDeliveryFee(result, each);
          return (
            <button
              key={each.label}
              type="button"
              aria-pressed={isChosen}
              onClick={() => onChange(isChosen ? null : each)}
              className={`min-h-13 cursor-pointer rounded-lg border border-leaf px-1 py-2 text-base font-medium ${isChosen ? "bg-leaf text-white" : "text-leaf hover:bg-leaf-pale"}`}
            >
              <span className="block">{each.label}</span>
              <span className="block font-bold">{fee === 0 ? "무료" : won(fee ?? each.fee)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ResultPanel({
  result,
  range,
  hasUndated,
  photoUrls,
}: Review & { photoUrls: string[] }) {
  const count = countNeedsCheck(result);
  const [zone, setZone] = useState<DeliveryZone | null>(null);
  // 검수하지 않은 상품이 있으면 "빠진 내용이 없어요"라고 하지 않는다
  const hasUnchecked = hasUncheckedProduct(result);
  const prices = result.products.map(findPrice);
  const sum = sumPrices(prices);
  const deliveryFee = sum !== null && zone ? findDeliveryFee(result, zone) : null;
  const messages = buildMessages(result, deliveryFee);

  return (
    <div className="space-y-5">
      <section
        aria-label="검수 결과"
        className={`rounded-xl p-4 text-white sm:p-5 ${count > 0 || hasUnchecked ? "bg-warn" : "bg-leaf"}`}
      >
        <h2 className="text-xl font-bold">
          {messages === null
            ? "주문 내용을 찾지 못했어요"
            : count > 0
              ? `확인 필요 ${count}개`
              : hasUnchecked
                ? "직접 확인할 상품이 있어요"
                : "빠진 내용이 없어요"}
        </h2>
        {range && (
          <p className="mt-1 text-base">
            {readableTime(range.first)} ~ {readableTime(range.last)} 대화
            {hasUndated ? "와 이어 붙인 답장을" : "를"} 봤어요
          </p>
        )}
        {photoUrls.length > 0 && <p className="text-base">사진 {photoUrls.length}장도 봤어요</p>}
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
            {product.kind === "other" ? (
              product.details.map((detail, at) => (
                <DetailRow key={`${detail.label}-${at}`} detail={detail} photoUrls={photoUrls} />
              ))
            ) : (
              <ItemRows items={product.items} photoUrls={photoUrls} />
            )}
            <PriceRow price={prices[index]} />
          </dl>
        </section>
      ))}

      {result.products.length > 0 && (
        <section className="rounded-xl border border-line bg-panel p-4 sm:p-5">
          <h3 className="text-lg font-bold">
            {sum === null ? "합계는 아직 계산하지 못했어요" : `합계 ${won(sum + (deliveryFee ?? 0))}`}
          </h3>
          <p className="mt-1 text-base text-soft">
            홈페이지 가격표 기준이에요.{" "}
            {deliveryFee === null
              ? "배달료와 택배비, 추가 요금은 빠져 있어요."
              : `상품 ${won(sum ?? 0)} + 배달료 ${deliveryFee === 0 ? "무료" : won(deliveryFee)}. 택배비와 추가 요금은 빠져 있어요.`}
            {messages?.kind === "confirm" &&
              (sum === null
                ? " 금액을 정하지 못한 상품은 고객 문구에도 금액이 없어요."
                : " 고객 문구에도 들어가니 보내기 전에 확인해 주세요.")}
          </p>
          {sum !== null && result.products.some(isDelivered) && (
            <DeliveryPicker result={result} zone={zone} onChange={setZone} />
          )}
        </section>
      )}

      {result.customer && result.customer.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-line bg-panel">
          <h3 className="px-4 pt-4 pb-2 text-lg font-bold sm:px-5">주문하는 분</h3>
          <dl className="divide-y divide-line border-t border-line">
            <ItemRows items={result.customer} photoUrls={photoUrls} />
          </dl>
        </section>
      )}

      {messages?.kind === "question" && (
        <CopyMessage title="고객에게 보낼 질문" text={messages.question} />
      )}
      {messages?.kind === "confirm" && (
        <>
          <CopyMessage title="1. 주문 내역 확인" text={messages.confirm} />
          <CopyMessage
            title="2. 주문 완료 안내"
            note={
              hasUnchecked
                ? "빠진 내용이 없는지 직접 확인하고, 고객이 맞다고 답장한 뒤에 보내세요."
                : "고객이 맞다고 답장한 뒤에 보내세요."
            }
            text={messages.done}
          />
        </>
      )}
    </div>
  );
}
