import { redirect } from "next/navigation";
import { Suspense } from "react";
import { isLoggedIn } from "@/lib/auth";
import { samples } from "@/lib/samples";
import { Garden } from "./components/garden";
import { ReviewScreen } from "./components/review-screen";

async function ReviewGate() {
  if (!(await isLoggedIn())) redirect("/login");
  return <ReviewScreen samples={samples} />;
}

export default function Home() {
  return (
    <>
      <Garden />
      <Suspense fallback={<p className="p-6 text-center text-soft">잠시만 기다려 주세요.</p>}>
        <ReviewGate />
      </Suspense>
    </>
  );
}
