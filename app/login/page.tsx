import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "로그인 | 주문검수" };

export default function LoginPage() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-12 sm:py-20">
      <h1 className="text-2xl font-bold text-leaf">주문검수</h1>
      <LoginForm />
    </main>
  );
}
