"use client";

import { useEffect, useState } from "react";
import { isTemplateId, type TemplateId } from "@/lib/types";

/**
 * 工作区的本地界面偏好与标签页状态：
 * URL hash 标签页、模板偏好（跨标签页同步）、打印页码开关与短暂的提示条。
 * 从 AppShell 抽出，行为与原实现保持一致。
 */

export const TEMPLATE_KEY = "resume-workshop:template";
export const PAGE_NUMBERS_KEY = "resume-workshop:page-numbers";

export type WorkspaceTab = "edit" | "jobs" | "agent";
export type Notice = { type: "ok" | "error"; message: string } | null;

export function tabFromHash(hash: string): WorkspaceTab {
  if (hash.startsWith("#agent")) return "agent";
  if (hash.startsWith("#jobs")) return "jobs";
  return "edit";
}

/** 标签页与 URL hash（#jobs / #agent）双向同步。 */
export function useWorkspaceTab() {
  const [tab, setTab] = useState<WorkspaceTab>(() =>
    tabFromHash(window.location.hash),
  );

  useEffect(() => {
    const nextHash = tab === "agent" ? "#agent" : tab === "jobs" ? "#jobs" : "";
    const nextUrl = `${window.location.pathname}${window.location.search}${nextHash}`;
    try {
      window.history.replaceState(null, "", nextUrl);
    } catch {
      // ignore
    }
  }, [tab]);

  useEffect(() => {
    const onHashChange = () => setTab(tabFromHash(window.location.hash));
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  return [tab, setTab] as const;
}

export function readStoredTemplate(): TemplateId {
  try {
    const saved = window.localStorage.getItem(TEMPLATE_KEY);
    if (isTemplateId(saved)) return saved;
  } catch {
    // ignore
  }
  return "modern";
}

/**
 * 模板选择写入 localStorage。另一个标签页切换文档会连带切换模板：
 * 本页没有未保存修改时跟随，避免预览突然换版。
 */
export function useStoredTemplate(isDirty: boolean) {
  const [template, setTemplate] = useState<TemplateId>(readStoredTemplate);

  useEffect(() => {
    try {
      window.localStorage.setItem(TEMPLATE_KEY, template);
    } catch {
      // ignore
    }
  }, [template]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== TEMPLATE_KEY || isDirty) return;
      if (isTemplateId(event.newValue)) setTemplate(event.newValue);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [isDirty]);

  return [template, setTemplate] as const;
}

function readShowPageNumbers(): boolean {
  try {
    return window.localStorage.getItem(PAGE_NUMBERS_KEY) !== "off";
  } catch {
    return true;
  }
}

/** 打印页码开关：同步到 <html data-page-numbers> 与 localStorage。 */
export function usePageNumbers() {
  const [showPageNumbers, setShowPageNumbers] =
    useState(readShowPageNumbers);

  useEffect(() => {
    document.documentElement.dataset.pageNumbers = showPageNumbers
      ? "on"
      : "off";
    try {
      window.localStorage.setItem(
        PAGE_NUMBERS_KEY,
        showPageNumbers ? "on" : "off",
      );
    } catch {
      // ignore
    }
  }, [showPageNumbers]);

  return [showPageNumbers, setShowPageNumbers] as const;
}

/** 顶部提示条：显示一段时间后自动消失。 */
export function useTransientNotice(timeoutMs = 2800) {
  const [notice, setNotice] = useState<Notice>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), timeoutMs);
    return () => window.clearTimeout(timer);
  }, [notice, timeoutMs]);

  return [notice, setNotice] as const;
}
