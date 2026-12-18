import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "주문검수",
  description: "카카오톡 상담 대화에서 빠진 주문 내용을 찾아 줍니다",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
