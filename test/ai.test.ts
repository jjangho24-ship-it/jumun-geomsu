// AI의 답을 읽는 부분만 확인한다. 실제 AI는 부르지 않으므로 요금이 나가지 않는다.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readAnswer } from "../lib/ai.ts";

type Answer = Parameters<typeof readAnswer>[0];

const answer = (change: Partial<Answer>): Answer => ({
  status: "completed",
  output: [],
  output_text: '{"gifts":[],"others":[{"name":"떡케이크","details":[]}]}',
  ...change,
});

test("정해진 모양의 답은 읽고, 거절하거나 끊기거나 깨진 답은 오류로 본다", () => {
  assert.deepEqual(readAnswer(answer({})), {
    products: [{ kind: "other", name: "떡케이크", details: [] }],
  });
  assert.throws(() => readAnswer(answer({ status: "incomplete" })));
  assert.throws(() => readAnswer(answer({ output_text: '{"gifts":[' })));
  const refusal = {
    type: "message",
    id: "test",
    role: "assistant",
    status: "completed",
    content: [{ type: "refusal", refusal: "거절" }],
  } as Answer["output"][number];
  assert.throws(() => readAnswer(answer({ output: [refusal] })));
});
