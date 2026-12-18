// 로그인 확인과 로그인 표시(세션)를 만드는 규칙. 서버에서만 쓴다.
import { createHmac, timingSafeEqual } from "node:crypto";

export type LoginConfig = { id: string; password: string; secret: string };

/** 하루 일하는 동안 유지되고 다음 날에는 다시 로그인한다 */
export const SESSION_SECONDS = 12 * 60 * 60;

/** 값이 하나라도 없으면 null. 설정이 빠졌을 때 누구나 들어오는 일을 막는다 */
export function readLoginConfig(env: Record<string, string | undefined>): LoginConfig | null {
  const { APP_LOGIN_ID: id, APP_LOGIN_PASSWORD: password, SESSION_SECRET: secret } = env;
  return id && password && secret && secret.length >= 32 ? { id, password, secret } : null;
}

const sign = (text: string, key: string) => createHmac("sha256", key).update(text).digest();

/** 걸린 시간으로 값을 짐작하지 못하게, 길이를 맞춘 뒤 비교한다 */
const isSame = (a: string, b: string, key: string) => timingSafeEqual(sign(a, key), sign(b, key));

export function isCorrectLogin(id: string, password: string, config: LoginConfig): boolean {
  const idMatches = isSame(id, config.id, config.secret);
  const passwordMatches = isSame(password, config.password, config.secret);
  return idMatches && passwordMatches;
}

// 아이디와 비밀번호를 서명에 섞어, 비밀번호를 바꾸면 예전 로그인이 모두 풀리게 한다
const signature = (expiresAt: string, { id, password, secret }: LoginConfig) =>
  sign(JSON.stringify(["session", expiresAt, id, password]), secret).toString("base64url");

export function createSession(config: LoginConfig, now = Date.now()): string {
  const expiresAt = String(now + SESSION_SECONDS * 1000);
  return `${expiresAt}.${signature(expiresAt, config)}`;
}

export function isValidSession(
  token: string | undefined,
  config: LoginConfig,
  now = Date.now(),
): boolean {
  const [expiresAt, given, ...rest] = token?.split(".") ?? [];
  if (!expiresAt || !given || rest.length > 0) return false;
  return isSame(given, signature(expiresAt, config), config.secret) && Number(expiresAt) > now;
}
