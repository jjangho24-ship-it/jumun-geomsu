"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { startSession } from "@/lib/auth";
import { LoginLimit } from "@/lib/login-limit";
import { isCorrectLogin, readLoginConfig } from "@/lib/session";

export type LoginState = { error: string; id: string };

const limit = new LoginLimit();

const text = (value: FormDataEntryValue | null) => (typeof value === "string" ? value : "");

export async function login(_previous: LoginState, form: FormData): Promise<LoginState> {
  const id = text(form.get("id")).trim();
  const config = readLoginConfig(process.env);
  if (!config) return { error: "로그인 설정이 아직 안 되어 있어요. 관리자에게 알려 주세요.", id };

  const visitor = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  // 확인하기 전에 먼저 세어, 한꺼번에 여러 번 보내도 한도를 넘지 못하게 한다
  if (!limit.tryOnce(visitor)) {
    return { error: "여러 번 틀려서 잠시 잠겼어요. 15분 뒤에 다시 해 주세요.", id };
  }

  if (!isCorrectLogin(id, text(form.get("password")), config)) {
    // 비밀번호를 빠르게 여러 번 넣어 보는 일을 늦춘다
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return { error: "아이디나 비밀번호가 맞지 않아요.", id };
  }

  limit.reset(visitor);
  await startSession(config);
  redirect("/");
}
