import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

const SITE_NAME = "简历工坊";
const SITE_TITLE = "简历工坊 · 本地 AI 简历制作与岗位匹配";
const SITE_DESCRIPTION =
  "在浏览器里写简历：8 套 A4 模板、JD 匹配与缺失技能提示、AI 改写与事实核对，支持 Word / PDF / ATS 导出；数据只保存在本机，无需登录。";

export const metadata: Metadata = {
  metadataBase: SITE_URL,
  applicationName: SITE_NAME,
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  keywords: [
    "简历制作",
    "简历模板",
    "PDF 简历",
    "求职",
    "JD 匹配",
    "招聘网站搜索",
    "AI 写简历",
  ],
  category: "productivity",
  other: {
    // 任意平台部署后都可用它确认线上版本：npm run build 会读取提交号
    // （或 BUILD_SHA），本地无 git 时为 dev。
    "build-sha":
      process.env.NEXT_PUBLIC_BUILD_SHA?.trim() ||
      process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ||
      "dev",
  },
  alternates: {
    canonical: "/",
  },
  formatDetection: {
    telephone: false,
    email: false,
    address: false,
  },
  openGraph: {
    type: "website",
    locale: "zh_CN",
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
};

export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#15803d",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
