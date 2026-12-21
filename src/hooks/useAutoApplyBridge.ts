"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AUTO_APPLY_EXTENSION_SOURCE,
  AUTO_APPLY_PAGE_SOURCE,
  AUTO_APPLY_TIMEOUT_MS,
  buildAutoApplyRunMessage,
  parseAutoApplyResult,
  type AutoApplyResult,
  type AutoApplyTask,
} from "@/lib/autoApply";

export type ExtensionState = "checking" | "ready" | "missing";

/**
 * 页面 ↔ 浏览器扩展的自动投递桥：
 * 检测扩展（ping / hello）、发送单个任务并等待结果（超时 90 秒，可通过 AbortSignal 取消等待）。
 * useAutoApply（Agent 步骤）与待投清单批量投递共用，保证消息协议只实现一份。
 */
export function useAutoApplyBridge() {
  const [extension, setExtension] = useState<ExtensionState>("checking");
  const [extensionVersion, setExtensionVersion] = useState("");
  const pendingRef = useRef(
    new Map<string, (result: AutoApplyResult) => void>(),
  );

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window) return;
      const data = event.data as
        | { source?: unknown; type?: unknown; payload?: unknown; version?: unknown }
        | null;
      if (!data || data.source !== AUTO_APPLY_EXTENSION_SOURCE) return;
      if (data.type === "hello") {
        setExtension("ready");
        setExtensionVersion(typeof data.version === "string" ? data.version : "");
        return;
      }
      if (data.type !== "auto-apply-result") return;
      const result = parseAutoApplyResult(data.payload);
      if (!result) return;
      const resolve = pendingRef.current.get(result.taskId);
      if (resolve) {
        pendingRef.current.delete(result.taskId);
        resolve(result);
      }
    };
    window.addEventListener("message", onMessage);
    window.postMessage(
      { source: AUTO_APPLY_PAGE_SOURCE, type: "ping" },
      window.location.origin,
    );
    const timer = window.setTimeout(() => {
      setExtension((current) => (current === "checking" ? "missing" : current));
    }, 1200);
    return () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(timer);
    };
  }, []);

  const runTask = useCallback(
    (task: AutoApplyTask, options?: { signal?: AbortSignal }) => {
      return new Promise<AutoApplyResult>((resolve) => {
        let settled = false;
        let timer = 0;
        const signal = options?.signal;

        const finish = (value: AutoApplyResult) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          pendingRef.current.delete(task.taskId);
          signal?.removeEventListener("abort", onAbort);
          resolve(value);
        };

        const onAbort = () =>
          finish({
            taskId: task.taskId,
            status: "failed",
            message:
              "已取消等待扩展响应；扩展可能仍在岗位页执行，请到页面确认投递状态",
            filled: [],
            trace: [],
            url: "",
          });

        if (signal?.aborted) {
          onAbort();
          return;
        }

        timer = window.setTimeout(() => {
          finish({
            taskId: task.taskId,
            status: "failed",
            message: "等待扩展响应超时，请检查打开的岗位标签页",
            filled: [],
            trace: [],
            url: "",
          });
        }, AUTO_APPLY_TIMEOUT_MS);
        signal?.addEventListener("abort", onAbort, { once: true });
        pendingRef.current.set(task.taskId, finish);
        window.postMessage(buildAutoApplyRunMessage(task), window.location.origin);
      });
    },
    [],
  );

  return { extension, extensionVersion, runTask };
}
