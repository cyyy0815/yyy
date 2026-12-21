"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { Button } from "@/components/ui/Button";
import type { Resume } from "@/lib/types";

/**
 * AI 写作的轻入口：卡片始终在首屏，AiWriter（弹窗 + 流式生成 + 事实核对）
 * 第一次点「开始生成」时才下载，避免默认不用的 AI 栈进入首屏 chunk。
 */
const AiWriter = dynamic(
  () => import("@/components/resume/AiWriter").then((mod) => mod.AiWriter),
  { ssr: false },
);

type Props = {
  resume: Resume;
  onChange: Dispatch<SetStateAction<Resume>>;
  onCreateDocument: (resume: Resume, title: string) => boolean;
  /** 外部（待投清单「按 JD 优化简历」）请求打开 */
  aiOpenRequest?: number;
  onAiOpenConsumed?: () => void;
};

export function AiWriterLauncher({
  resume,
  onChange,
  onCreateDocument,
  aiOpenRequest = 0,
  onAiOpenConsumed,
}: Props) {
  const [mounted, setMounted] = useState(false);
  const [openRequest, setOpenRequest] = useState(0);
  const consumedRef = useRef(0);

  const open = () => {
    setMounted(true);
    setOpenRequest((value) => value + 1);
  };

  // 外部请求只消费一次；回调可能是内联函数，不放进依赖。
  // 父组件消费后会把它置回 0，这里同步清空标记，下一次从 0 → 1 仍能重新打开。
  useEffect(() => {
    if (!aiOpenRequest) {
      consumedRef.current = 0;
      return;
    }
    if (consumedRef.current === aiOpenRequest) return;
    consumedRef.current = aiOpenRequest;
    setMounted(true);
    setOpenRequest((value) => value + 1);
    onAiOpenConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiOpenRequest]);

  return (
    <>
      <div className="print-hide relative overflow-hidden rounded-xl border border-zinc-200 bg-white p-4 shadow-[0_1px_2px_rgba(2,6,23,0.04)]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-green-50 blur-2xl"
        />
        <div className="relative flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-green-600 text-white shadow-sm"
          >
            <svg viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="currentColor" aria-hidden="true">
              <path d="M10 2.2c.5 3.6 2.2 5.3 5.8 5.8-3.6.5-5.3 2.2-5.8 5.8-.5-3.6-2.2-5.3-5.8-5.8 3.6-.5 5.3-2.2 5.8-5.8Z" />
              <path d="M15.6 12.4c.25 1.8 1.1 2.65 2.9 2.9-1.8.25-2.65 1.1-2.9 2.9-.25-1.8-1.1-2.65-2.9-2.9 1.8-.25 2.65-1.1 2.9-2.9Z" opacity=".7" />
            </svg>
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[13.5px] font-semibold tracking-tight text-zinc-900">
                AI 帮我写
              </p>
              <span className="rounded-full border border-green-200 bg-green-50 px-2 py-0.5 text-[10px] font-medium text-green-700">
                可选 · DeepSeek
              </span>
            </div>
            <p className="mt-1 text-[12px] leading-5 text-zinc-600">
              生成单板块草稿，或根据一段经历生成整份简历。
            </p>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5 text-[10.5px] text-zinc-500">
                {["单板块草稿", "整份简历", "事实核对"].map((item) => (
                  <span
                    key={item}
                    className="rounded-md bg-zinc-50 px-1.5 py-0.5 ring-1 ring-zinc-200"
                  >
                    {item}
                  </span>
                ))}
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={open}
                className="shrink-0"
              >
                开始生成
                <span aria-hidden="true">→</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      {mounted ? (
        <AiWriter
          resume={resume}
          onChange={onChange}
          onCreateDocument={onCreateDocument}
          openRequest={openRequest}
          hideTrigger
        />
      ) : null}
    </>
  );
}
