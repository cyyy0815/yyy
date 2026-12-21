import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "简历工坊 · 本地 AI 简历制作与岗位匹配",
    short_name: "简历工坊",
    description:
      "在浏览器里写简历：8 套 A4 模板、JD 匹配与缺失技能提示、AI 改写与事实核对，支持 Word / PDF / ATS 导出；数据只保存在本机，无需登录。",
    start_url: "/",
    scope: "/",
    id: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f8fafc",
    theme_color: "#15803d",
    lang: "zh-CN",
    categories: ["productivity", "business"],
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
