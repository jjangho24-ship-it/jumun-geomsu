import type { Metadata } from "next";
import { Garden } from "../components/garden";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "로그인 | 주문검수" };

export default function LoginPage() {
  return (
    <>
      <Garden />
      <main className="mx-auto w-full max-w-md px-4 pt-3 pb-12">
        <LoginForm />
      </main>
    </>
  );
}
