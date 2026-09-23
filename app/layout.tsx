import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "海灣爆報｜葉門、沙烏地與荷姆茲事件地圖",
  description: "在互動地圖追蹤葉門、沙烏地阿拉伯與荷姆茲海峽相關事件，查看日期與來源，並自動更新和翻譯公開新聞。",
  other: {
    "codex-preview": "development",
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant">
      <body className="antialiased">{children}</body>
    </html>
  );
}
