"use client";

import { useActionState } from "react";
import { login } from "./actions";

const inputStyle = "mt-1 block min-h-12 w-full rounded-lg border border-line px-3";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, { error: "", id: "" });

  return (
    <form action={action} className="mt-5 rounded-xl border border-line bg-panel p-5 sm:p-6">
      <label htmlFor="id" className="font-bold">
        아이디
      </label>
      <input
        id="id"
        name="id"
        defaultValue={state.id}
        required
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        className={inputStyle}
      />

      <label htmlFor="password" className="mt-4 block font-bold">
        비밀번호
      </label>
      <input
        id="password"
        name="password"
        type="password"
        required
        autoComplete="current-password"
        className={inputStyle}
      />

      <p role="alert" className="mt-3 font-medium text-warn empty:hidden">
        {pending ? "" : state.error}
      </p>
      <button
        type="submit"
        disabled={pending}
        className="mt-5 min-h-13 w-full cursor-pointer rounded-lg bg-leaf px-5 text-lg font-bold text-white hover:bg-leaf-dark disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? "확인하고 있어요" : "들어가기"}
      </button>
    </form>
  );
}
