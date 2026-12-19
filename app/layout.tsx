import type { Metadata } from "next";
import { Gowun_Batang, Song_Myung } from "next/font/google";
import "./globals.css";

const batang = Gowun_Batang({
  weight: ["400", "700"],
  preload: false,
  variable: "--font-batang",
});
const sign = Song_Myung({ weight: "400", preload: false, variable: "--font-sign" });

export const metadata: Metadata = {
  title: "주문검수",
  description: "카카오톡 상담 대화에서 빠진 주문 내용을 찾아 줍니다",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`h-full antialiased ${batang.variable} ${sign.variable}`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
