// 로그인 규칙 테스트. 아래 값은 테스트용으로 지어낸 것이다.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  SESSION_SECONDS,
  createSession,
  isCorrectLogin,
  isValidSession,
  readLoginConfig,
} from "../lib/session.ts";

const config = { id: "test-staff", password: "test-only-password", secret: "t".repeat(32) };

test("아이디와 비밀번호가 모두 맞아야 들어간다", () => {
  assert.equal(isCorrectLogin("test-staff", "test-only-password", config), true);
  assert.equal(isCorrectLogin("test-staff", "wrong", config), false);
  assert.equal(isCorrectLogin("other", "test-only-password", config), false);
  assert.equal(isCorrectLogin("", "", config), false);
});

test("고치거나, 시간이 지나거나, 비밀번호가 바뀐 로그인은 막는다", () => {
  const token = createSession(config, 0);
  const signature = token.split(".")[1];
  assert.equal(isValidSession(token, config, 1), true);
  assert.equal(isValidSession(token, config, SESSION_SECONDS * 1000), false);
  assert.equal(isValidSession(`${SESSION_SECONDS * 2000}.${signature}`, config, 1), false);
  assert.equal(isValidSession(token, { ...config, password: "changed" }, 1), false);
  assert.equal(isValidSession(undefined, config, 1), false);
  assert.equal(isValidSession("아무 글자", config, 1), false);
});

test("로그인 설정이 빠졌거나 비밀 글자가 짧으면 아무도 들어가지 못한다", () => {
  const env = { APP_LOGIN_ID: "a", APP_LOGIN_PASSWORD: "b", SESSION_SECRET: "t".repeat(32) };
  assert.ok(readLoginConfig(env));
  assert.equal(readLoginConfig({ ...env, APP_LOGIN_PASSWORD: "" }), null);
  assert.equal(readLoginConfig({ ...env, SESSION_SECRET: "short" }), null);
});
