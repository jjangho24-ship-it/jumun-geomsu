import type { Metadata } from "next";
import { Dokdo, Jua } from "next/font/google";
import "./globals.css";

const hand = Jua({ weight: "400", preload: false, variable: "--font-hand" });
const sign = Dokdo({ weight: "400", preload: false, variable: "--font-sign" });

export const metadata: Metadata = {
  title: "주문검수",
  description: "카카오톡 상담 대화에서 빠진 주문 내용을 찾아 줍니다",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`h-full antialiased ${hand.variable} ${sign.variable}`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
