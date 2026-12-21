"use client";

import dynamic from "next/dynamic";
import { memo, useEffect, type ComponentType } from "react";
import { localizedResume } from "@/lib/language";
import type { Resume, TemplateId } from "@/lib/types";

/**
 * 八套模板按需加载：首屏只下载当前模板所在的分包，浏览器空闲时再预取其余模板。
 * 切换模板命中已预取的分包时无需等待；ResumePreview 通过观察外框高度变化重新计算页数。
 */
const loadTemplate = {
  modern: () => import("./template-parts/modern"),
  classic: () => import("./template-parts/classic"),
  compact: () => import("./template-parts/compact"),
  sidebar: () => import("./template-parts/sidebar"),
  timeline: () => import("./template-parts/timeline"),
  minimal: () => import("./template-parts/minimal"),
  academic: () => import("./template-parts/academic"),
  card: () => import("./template-parts/card"),
} as const;

type TemplateProps = { resume: Resume };

const TEMPLATES: Record<TemplateId, ComponentType<TemplateProps>> = {
  modern: dynamic(() => loadTemplate.modern().then((m) => m.ModernTemplate), {
    ssr: false,
  }),
  classic: dynamic(() => loadTemplate.classic().then((m) => m.ClassicTemplate), {
    ssr: false,
  }),
  compact: dynamic(() => loadTemplate.compact().then((m) => m.CompactTemplate), {
    ssr: false,
  }),
  sidebar: dynamic(() => loadTemplate.sidebar().then((m) => m.SidebarTemplate), {
    ssr: false,
  }),
  timeline: dynamic(
    () => loadTemplate.timeline().then((m) => m.TimelineTemplate),
    { ssr: false },
  ),
  minimal: dynamic(() => loadTemplate.minimal().then((m) => m.MinimalTemplate), {
    ssr: false,
  }),
  academic: dynamic(
    () => loadTemplate.academic().then((m) => m.AcademicTemplate),
    { ssr: false },
  ),
  card: dynamic(() => loadTemplate.card().then((m) => m.CardTemplate), {
    ssr: false,
  }),
};

let preloaded = false;

function preloadTemplates() {
  if (preloaded) return;
  preloaded = true;
  for (const load of Object.values(loadTemplate)) {
    // 预取失败不影响当前模板；真正切换时会再次 import 并重试。
    void load().catch(() => {});
  }
}

type IdleWindow = Window & {
  requestIdleCallback?: (
    callback: () => void,
    options?: { timeout: number },
  ) => number;
  cancelIdleCallback?: (handle: number) => void;
};

function ResumePaperView({
  resume,
  template,
}: {
  resume: Resume;
  template: TemplateId;
}) {
  useEffect(() => {
    const win = window as IdleWindow;
    if (typeof win.requestIdleCallback === "function") {
      const handle = win.requestIdleCallback(preloadTemplates, { timeout: 2000 });
      return () => win.cancelIdleCallback?.(handle);
    }
    const timer = window.setTimeout(preloadTemplates, 300);
    return () => window.clearTimeout(timer);
  }, []);

  // 预览 / 打印只消费英文合并后的视图，原始中文数据保持不变。
  const view = localizedResume(resume);
  const Template = TEMPLATES[template] ?? TEMPLATES.modern;
  return <Template resume={view} />;
}

/**
 * 外层状态（提示条、弹窗、移动端分栏）变化与简历无关。简历对象始终是
 * 函数式不可变更新，浅比较足够。
 */
export const ResumePaper = memo(ResumePaperView);
