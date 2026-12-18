import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { SESSION_SECONDS, createSession, isValidSession, readLoginConfig } from "./session";
import type { LoginConfig } from "./session";

const COOKIE_NAME = "session";

/** 로그인했는지 확인한다. 화면뿐 아니라 검수 API에서도 다시 확인한다. */
export async function isLoggedIn(): Promise<boolean> {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  // 로그인 시간은 미리 만들어 두지 않고 요청이 올 때마다 확인한다
  await io();
  const config = readLoginConfig(process.env);
  return config !== null && isValidSession(token, config);
}

export async function startSession(config: LoginConfig): Promise<void> {
  (await cookies()).set(COOKIE_NAME, createSession(config), {
    httpOnly: true,
    // 내 컴퓨터에서 개발할 때는 https가 아니므로 배포한 앱에서만 켠다
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_SECONDS,
    path: "/",
  });
}
