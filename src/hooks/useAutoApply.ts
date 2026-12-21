"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApplications } from "@/hooks/useApplications";
import type {
  AgentStep,
  AgentStepStatus,
  AgentToolId,
  AgentTraceEntry,
} from "@/lib/agent/types";
import {
  AUTO_APPLY_EXTENSION_SOURCE,
  AUTO_APPLY_PAGE_SOURCE,
  AUTO_APPLY_TIMEOUT_MS,
  buildAutoApplyRunMessage,
  buildGreeting,
  canAutoApply,
  fileToAutoApplyAttachment,
  parseAutoApplyResult,
  type AutoApplyResumeFile,
  type AutoApplyResult,
  type AutoApplyTask,
} from "@/lib/autoApply";
import { safeApplicationUrl } from "@/lib/applications";
import type { Resume } from "@/lib/types";

export type AutoApplyJob = {
  company: string;
  role: string;
  jd: string;
  applicationId?: string;
};

export type AutoApplyCoverLetter = {
  /** 本次 Agent 生成的求职信是否已就绪。 */
  ready: boolean;
  text: string;
};

type Params = {
  resume: Resume;
  job: AutoApplyJob;
  coverLetter: AutoApplyCoverLetter;
  onStepStatus: (stepId: AgentToolId, status: AgentStepStatus) => void;
  onStepResult: (stepId: AgentToolId, summary: string, detail?: string) => void;
  onTrace: (entry: AgentTraceEntry) => void;
};

function todayStamp(): string {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

/**
 * 自动投递的状态机：检测浏览器扩展、管理简历附件、确认面板、执行 / 取消等待，
 * 并把结果与轨迹写回 Agent 步骤与投递记录（autoApplyLog）。
 */
export function useAutoApply({
  resume,
  job,
  coverLetter,
  onStepStatus,
  onStepResult,
  onTrace,
}: Params) {
  const { applications, update: updateApplications } = useApplications();
  const [extension, setExtension] = useState<"checking" | "ready" | "missing">(
    "checking",
  );
  const [extensionVersion, setExtensionVersion] = useState("");
  const [attachment, setAttachment] = useState<AutoApplyResumeFile | null>(null);
  const [attachmentError, setAttachmentError] = useState("");
  const [attachmentBusy, setAttachmentBusy] = useState(false);
  const [autoApplyRunning, setAutoApplyRunning] = useState(false);
  const [applyConfirm, setApplyConfirm] = useState(false);
  const [applyAutoSubmit, setApplyAutoSubmit] = useState(false);
  const pendingApplyRef = useRef(
    new Map<string, (result: AutoApplyResult) => void>(),
  );
  /** 正在等待扩展结果时的取消函数；用户可停止等待，但不会强行中止岗位页里已开始的点击。 */
  const applyCancelRef = useRef<(() => void) | null>(null);

  const autoApplyApplication = useMemo(
    () =>
      job.applicationId
        ? applications.find((item) => item.id === job.applicationId)
        : undefined,
    [applications, job.applicationId],
  );
  const autoApplyUrl = autoApplyApplication
    ? safeApplicationUrl(autoApplyApplication.applyUrl)
    : "";

  // 检测扩展并接收它在岗位页执行后的结果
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
      const resolve = pendingApplyRef.current.get(result.taskId);
      if (resolve) {
        pendingApplyRef.current.delete(result.taskId);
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

  const onPickAttachment = useCallback(async (file: File | null) => {
    setAttachmentError("");
    if (!file) {
      setAttachment(null);
      return;
    }
    setAttachmentBusy(true);
    const picked = await fileToAutoApplyAttachment(file);
    setAttachmentBusy(false);
    if (picked.ok) setAttachment(picked.file);
    else {
      setAttachment(null);
      setAttachmentError(picked.error);
    }
  }, []);

  /** 用当前简历直接生成 Word 附件，省去用户先手动导出再选择的步骤。 */
  const generateResumeAttachment = useCallback(async () => {
    setAttachmentError("");
    setAttachmentBusy(true);
    try {
      const { buildResumeDocx, safeFileName } = await import(
        "@/lib/export/docx"
      );
      const blob = await buildResumeDocx(resume);
      const baseName = safeFileName(
        [
          resume.basic.name.trim() || "我的简历",
          resume.basic.headline.trim() || resume.intent.targetRole.trim(),
        ]
          .filter(Boolean)
          .join("-"),
        "我的简历",
      );
      const file = new File([blob], `${baseName}.docx`, {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });
      const picked = await fileToAutoApplyAttachment(file);
      if (picked.ok) {
        setAttachment(picked.file);
      } else {
        setAttachment(null);
        setAttachmentError(picked.error);
      }
    } catch {
      setAttachment(null);
      setAttachmentError("生成简历附件失败，请稍后重试或手动选择文件");
    } finally {
      setAttachmentBusy(false);
    }
  }, [resume]);

  const fail = useCallback(
    (step: AgentStep, summary: string, detail = "") => {
      onStepStatus(step.id, "failed");
      onStepResult(step.id, summary, detail);
      onTrace({
        id: step.id,
        title: step.title,
        status: "failed",
        summary,
        durationMs: 0,
      });
    },
    [onStepResult, onStepStatus, onTrace],
  );

  /**
   * 用户点「执行投递」：先校验投递记录与扩展，再展开确认面板（默认只填表、不自动提交）。
   */
  const requestAutoApply = useCallback(
    (step: AgentStep) => {
      if (autoApplyRunning) return;
      if (!autoApplyApplication) {
        fail(
          step,
          "没有找到对应的投递记录",
          "从职位推荐或 AI 工作台重新启动 Agent 再试。",
        );
        return;
      }
      const allowed = canAutoApply(autoApplyApplication);
      if (!allowed.ok) {
        fail(
          step,
          allowed.reason,
          allowed.reason.includes("岗位链接")
            ? "先在职位推荐 → 投递看板 →「编辑」里补上「岗位链接 / 投递页」，再回到 Agent 重试。"
            : "在职位推荐 → 投递看板里把这条记录的状态改回「想投」后再试。",
        );
        return;
      }
      if (extension !== "ready") {
        fail(
          step,
          "未检测到自动投递扩展",
          "在 chrome://extensions 打开开发者模式，加载项目的 extension/ 目录并刷新本页后重试。",
        );
        return;
      }
      setApplyAutoSubmit(false);
      setApplyConfirm(true);
    },
    [autoApplyApplication, autoApplyRunning, extension, fail],
  );

  const executeAutoApply = useCallback(
    async (step: AgentStep) => {
      if (autoApplyRunning) return;
      const application = autoApplyApplication;
      const url = application ? safeApplicationUrl(application.applyUrl) : "";
      if (!application || !url || extension !== "ready") {
        setApplyConfirm(false);
        return;
      }
      const autoSubmit = applyAutoSubmit;
      setApplyConfirm(false);
      setAutoApplyRunning(true);
      const startedAt = performance.now();
      onStepStatus(step.id, "running");
      const taskId = `agent-${application.id}-${Date.now()}`;
      const greeting =
        (coverLetter.ready ? coverLetter.text : "") ||
        buildGreeting(application, resume);
      const task: AutoApplyTask = {
        taskId,
        url,
        company: job.company,
        role: job.role,
        greeting,
        autoSubmit,
        resumeFile: attachment ? { ...attachment } : null,
      };

      const result = await new Promise<AutoApplyResult>((resolve) => {
        let settled = false;
        let timer = 0;
        const finish = (value: AutoApplyResult) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          pendingApplyRef.current.delete(taskId);
          applyCancelRef.current = null;
          resolve(value);
        };
        timer = window.setTimeout(() => {
          finish({
            taskId,
            status: "failed",
            message: "等待扩展响应超时，请检查打开的岗位标签页",
            filled: [],
            trace: [],
            url: "",
          });
        }, AUTO_APPLY_TIMEOUT_MS);
        pendingApplyRef.current.set(taskId, finish);
        applyCancelRef.current = () =>
          finish({
            taskId,
            status: "failed",
            message: "已取消等待扩展响应；扩展可能仍在岗位页执行，请到页面确认投递状态",
            filled: [],
            trace: [],
            url: "",
          });
        window.postMessage(buildAutoApplyRunMessage(task), window.location.origin);
      });
      setAutoApplyRunning(false);
      applyCancelRef.current = null;

      const durationMs = Math.round(performance.now() - startedAt);
      const detail = [
        result.message,
        result.filled.length > 0 ? `已填：${result.filled.join("、")}` : "",
        result.trace.length > 0 ? `执行轨迹：${result.trace.join(" → ")}` : "",
      ]
        .filter(Boolean)
        .join("\n");

      if (result.status === "submitted") {
        onStepStatus(step.id, "done");
        const summary = result.message || "已投递成功";
        onStepResult(step.id, summary, detail);
        onTrace({
          id: step.id,
          title: step.title,
          status: "done",
          summary,
          durationMs,
        });
        updateApplications((current) =>
          current.map((item) =>
            item.id === application.id
              ? {
                  ...item,
                  status: "applied",
                  appliedAt: item.appliedAt || todayStamp(),
                  autoApplyLog: detail,
                  updatedAt: Date.now(),
                }
              : item,
          ),
        );
        return;
      }

      // 未勾选自动提交时扩展会填完表后停下来，这不算失败，而是等用户在岗位页确认。
      const cancelled = result.message.startsWith("已取消等待");
      const waitingManual =
        !autoSubmit &&
        result.status === "needs_user" &&
        result.message.includes("未勾选自动提交");
      const finalStatus: AgentStepStatus =
        cancelled || waitingManual ? "skipped" : "failed";
      const summary =
        result.message ||
        (waitingManual ? "已填写表单，等待你在岗位页确认提交" : "自动投递需要你处理");
      onStepStatus(step.id, finalStatus);
      onStepResult(step.id, summary, detail);
      onTrace({
        id: step.id,
        title: step.title,
        status: finalStatus,
        summary,
        durationMs,
      });
      // 即使未提交成功（如暂停在验证码 / 必填项），也把已填字段与轨迹留在投递记录里便于核对；
      // 用户主动取消等待时不覆盖上一次记录。
      if (!cancelled) {
        updateApplications((current) =>
          current.map((item) =>
            item.id === application.id
              ? { ...item, autoApplyLog: detail, updatedAt: Date.now() }
              : item,
          ),
        );
      }
    },
    [
      applyAutoSubmit,
      attachment,
      autoApplyApplication,
      autoApplyRunning,
      coverLetter.ready,
      coverLetter.text,
      extension,
      job.company,
      job.role,
      onStepResult,
      onStepStatus,
      onTrace,
      resume,
      updateApplications,
    ],
  );

  const cancelWait = useCallback(() => {
    applyCancelRef.current?.();
  }, []);

  return {
    extension,
    extensionVersion,
    attachment,
    attachmentError,
    attachmentBusy,
    autoApplyRunning,
    applyConfirm,
    setApplyConfirm,
    applyAutoSubmit,
    setApplyAutoSubmit,
    autoApplyUrl,
    requestAutoApply,
    executeAutoApply,
    cancelWait,
    onPickAttachment,
    generateResumeAttachment,
  };
}
