"use client";

import { useEffect } from "react";
import "./globals.css";

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-[#f8fafc] text-zinc-900">
        <main className="flex min-h-screen items-center justify-center px-4 py-16">
          <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-8 text-center shadow-[0_1px_2px_rgba(2,6,23,0.04)]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-red-50 text-[20px] text-red-600">
              !
            </div>
            <h1 className="mt-4 text-[22px] font-semibold tracking-[-0.01em] text-zinc-900">
              应用遇到严重错误
            </h1>
            <p className="mx-auto mt-2 max-w-sm text-[13px] leading-6 text-zinc-500">
              简历数据仍保存在本机浏览器里，没有被清除。请刷新页面重试；如果问题持续，请用浏览器开发者工具确认存储状态后再导出备份。
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => retry()}
                className="rounded-md bg-green-700 px-4 py-2 text-[12.5px] font-medium text-white transition-colors hover:bg-green-800"
              >
                重试
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-[12.5px] font-medium text-zinc-700 transition-colors hover:bg-zinc-50"
              >
                刷新页面
              </button>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
