"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { FactCheckPanel } from "@/components/ui/FactCheckPanel";
import { requestPlan } from "@/lib/agent/client";
import { buildPlan } from "@/lib/agent/plan";
import { LOCAL_TOOLS, TOOL_SPECS } from "@/lib/agent/tools";
import type {
  AgentContext,
  AgentStep,
  AgentStepStatus,
  AgentToolId,
  AgentTraceEntry,
  PlanRequest,
  PlanSource,
  PlannedStep,
} from "@/lib/agent/types";
import { streamGenerate } from "@/lib/ai/client";
import { checkGeneratedText, type FactWarning } from "@/lib/ai/factCheck";
import type { AiStatus } from "@/lib/ai/types";
import { analyzeJd } from "@/lib/jdMatch";
import { analyzeResume, buildResumeText } from "@/lib/matching";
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
import { useApplications } from "@/hooks/useApplications";
import type { Resume } from "@/lib/types";

type Props = {
  resume: Resume;
  onChange: Dispatch<SetStateAction<Resume>>;
  job: { company: string; role: string; jd: string; applicationId?: string };
  /** 从 AI 工作台启动时，计划就绪后自动跑完本地步骤（AI 步骤仍需逐条确认）。 */
  autoStart?: boolean;
  onClose: () => void;
};

const STATUS_LABEL: Record<AgentStepStatus, string> = {
  pending: "待执行",
  running: "执行中…",
  done: "已完成",
  skipped: "已跳过",
  failed: "失败",
};

const STATUS_TONE: Record<AgentStepStatus, string> = {
  pending: "text-zinc-500",
  running: "text-green-600",
  done: "text-emerald-600",
  skipped: "text-amber-600",
  failed: "text-red-600",
};

const SOURCE_LABEL: Record<PlanSource | "pending", string> = {
  model: "模型规划",
  local: "本地兜底",
  pending: "正在规划…",
};

function toAgentSteps(planned: PlannedStep[]): AgentStep[] {
  return planned.map((item) => ({
    id: item.tool,
    title: TOOL_SPECS[item.tool].title,
    rationale: item.rationale || TOOL_SPECS[item.tool].description,
    requiresAi: TOOL_SPECS[item.tool].requiresAi,
    needsConfirm: TOOL_SPECS[item.tool].needsConfirm,
  }));
}

function todayStamp(): string {
  const date = new Date();
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

/**
 * 求职 Agent：模型规划 → 工具执行 → 观察回灌 → 按需重新规划。
 *
 * 设计取舍：
 * - 计划由模型生成，但必须过白名单校验；失败 / 超时 / 没 Key 都回退到本地计划，
 *   保证「没有 AI 也能演示」这条底线；
 * - 本地工具不出网，AI 步骤流式生成且必须人工采用；
 * - 每步记录状态、耗时与工具名，观察会回灌给模型用于重新规划。
 */
export function JobAgentPanel({ resume, onChange, job, autoStart = false, onClose }: Props) {
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const [planning, setPlanning] = useState(false);
  const [planSource, setPlanSource] = useState<PlanSource | "pending">("pending");
  const [planNote, setPlanNote] = useState("");
  const [steps, setSteps] = useState<AgentStep[]>([]);
  const [statuses, setStatuses] = useState<Record<string, AgentStepStatus>>({});
  const [results, setResults] = useState<
    Record<string, { summary: string; detail?: string }>
  >({});
  const [trace, setTrace] = useState<AgentTraceEntry[]>([]);
  const [running, setRunning] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [copied, setCopied] = useState(false);
  const [ai, setAi] = useState<{
    stepId: AgentToolId;
    text: string;
    done: boolean;
    error: string | null;
    warnings: FactWarning[];
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const streamRef = useRef("");
  const autoReplannedRef = useRef(false);
  const autoStartedRef = useRef(false);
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
  const pendingApplyRef = useRef(new Map<string, (result: AutoApplyResult) => void>());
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

  const sourceText = useMemo(() => buildResumeText(resume), [resume]);
  const analysis = useMemo(() => analyzeJd(job.jd, resume), [job.jd, resume]);
  const keywords = useMemo(
    () => analysis.matched.slice(0, 10).join("、"),
    [analysis.matched],
  );

  const buildRequest = useCallback(
    (observations: string[], extra: string): PlanRequest => {
      const match = analyzeResume(resume);
      return {
        role: resume.intent.targetRole || resume.basic.headline,
        years: resume.intent.experience,
        skills: resume.skills,
        summary: resume.basic.summary,
        profile: match.profile?.title ?? "",
        jd: job.jd,
        observations,
        instruction: extra,
      };
    },
    [resume, job.jd],
  );

  // 只查一次 AI 是否可用
  useEffect(() => {
    let cancelled = false;
    fetch("/api/ai/status", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data: AiStatus | null) => {
        if (!cancelled) setAiStatus(data ?? { configured: false, model: "" });
      })
      .catch(() => {
        if (!cancelled) setAiStatus({ configured: false, model: "" });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 首次规划：有 Key 先问模型，拿不到就用本地计划
  useEffect(() => {
    if (!aiStatus) return;
    const controller = new AbortController();
    const fallback = (reason: string) => {
      setPlanSource("local");
      setSteps(buildPlan({ resume, jd: job.jd, aiReady: aiStatus.configured }));
      setPlanNote(reason);
    };

    if (!aiStatus.configured) {
      const timer = window.setTimeout(
        () => fallback("未配置 AI Key，使用本地计划"),
        0,
      );
      return () => {
        window.clearTimeout(timer);
        controller.abort();
      };
    }

    const timer = window.setTimeout(() => {
      setPlanning(true);
      void requestPlan(buildRequest([], ""), controller.signal).then((payload) => {
        // 组件卸载导致的中断不是失败，别把「用户关掉了」显示成「模型不可用」
        if (controller.signal.aborted) return;
        setPlanning(false);
        if (payload && payload.steps.length > 0) {
          setPlanSource("model");
          setSteps(toAgentSteps(payload.steps));
          setPlanNote(payload.note);
        } else {
          fallback("模型规划不可用，已回退到本地计划");
        }
      });
    }, 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // 打开弹窗时固定简历与 JD，不随后续编辑重算计划
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiStatus]);

  // 自动投递工具：检测扩展并接收它在岗位页执行后的结果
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

  useEffect(() => () => abortRef.current?.abort(), []);

  const skipStep = useCallback((step: AgentStep, reason = "跳过") => {
    setStatuses((current) => ({ ...current, [step.id]: "skipped" }));
    setTrace((current) => [
      ...current,
      {
        id: step.id,
        title: step.title,
        status: "skipped",
        summary: reason,
        durationMs: 0,
      },
    ]);
  }, []);

  const runLocalStep = useCallback(
    async (step: AgentStep) => {
      if (!(step.id in LOCAL_TOOLS)) return;
      const startedAt = performance.now();
      setStatuses((current) => ({ ...current, [step.id]: "running" }));
      await new Promise((resolve) => setTimeout(resolve, 220));
      const tool = LOCAL_TOOLS[step.id as keyof typeof LOCAL_TOOLS];
      const result = tool({ resume, jd: job.jd } as AgentContext);
      const durationMs = Math.round(performance.now() - startedAt);
      setResults((current) => ({ ...current, [step.id]: result }));
      setStatuses((current) => ({ ...current, [step.id]: "done" }));
      setTrace((current) => [
        ...current,
        {
          id: step.id,
          title: step.title,
          status: "done",
          summary: result.summary,
          durationMs,
        },
      ]);
    },
    [resume, job.jd],
  );

  const startAiStep = useCallback(
    async (step: AgentStep) => {
      if (!aiStatus?.configured) {
        skipStep(step, "未配置 AI Key");
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      streamRef.current = "";
      const startedAt = performance.now();
      const isCover = step.id === "cover_letter";

      setStatuses((current) => ({ ...current, [step.id]: "running" }));
      setAi({ stepId: step.id, text: "", done: false, error: null, warnings: [] });

      await streamGenerate(
        {
          section: isCover ? "cover" : "summary",
          mode: isCover ? "draft" : resume.basic.summary.trim() ? "polish" : "draft",
          role: resume.intent.targetRole || resume.basic.headline,
          years: resume.intent.experience,
          keywords,
          current: isCover ? undefined : resume.basic.summary,
          jd: job.jd,
          tone: "professional",
          language: resume.language,
        },
        controller.signal,
        {
          onDelta: (text) => {
            streamRef.current += text;
            const value = streamRef.current;
            setAi((current) => (current ? { ...current, text: value } : current));
          },
          onDone: () => {
            const text = streamRef.current.trim();
            const warnings = checkGeneratedText(text, sourceText);
            setAi((current) =>
              current ? { ...current, done: true, warnings } : current,
            );
            setStatuses((current) => ({ ...current, [step.id]: "done" }));
            setTrace((current) => [
              ...current,
              {
                id: step.id,
                title: step.title,
                status: "done",
                summary: `生成 ${text.length} 字 · ${warnings.length} 处待核对`,
                durationMs: Math.round(performance.now() - startedAt),
              },
            ]);
          },
          onError: (_code, message) => {
            setAi((current) =>
              current ? { ...current, error: message } : current,
            );
            setStatuses((current) => ({ ...current, [step.id]: "failed" }));
            setTrace((current) => [
              ...current,
              {
                id: step.id,
                title: step.title,
                status: "failed",
                summary: message,
                durationMs: Math.round(performance.now() - startedAt),
              },
            ]);
          },
        },
      );
    },
    [aiStatus, keywords, job.jd, resume, skipStep, sourceText],
  );

  /**
   * 工具：自动投递。
   * 这是一个有副作用的工具，不随「自动执行本地步骤」触发：用户点「执行投递」后先在步骤内展开
   * 确认面板（默认只填写、不自动提交），再次确认后把当前简历档案 / 求职信 / 可选附件交给扩展。
   */
  const markAutoApplyFailed = useCallback(
    (step: AgentStep, summary: string, detail = "") => {
      setStatuses((current) => ({ ...current, [step.id]: "failed" }));
      setResults((current) => ({
        ...current,
        [step.id]: { summary, detail },
      }));
      setTrace((current) => [
        ...current,
        {
          id: step.id,
          title: step.title,
          status: "failed",
          summary,
          durationMs: 0,
        },
      ]);
    },
    [],
  );

  const requestAutoApply = useCallback(
    (step: AgentStep) => {
      if (autoApplyRunning) return;
      if (!autoApplyApplication) {
        markAutoApplyFailed(step, "没有找到对应的投递记录", "从职位推荐或 AI 工作台重新启动 Agent 再试。");
        return;
      }
      const allowed = canAutoApply(autoApplyApplication);
      if (!allowed.ok) {
        markAutoApplyFailed(
          step,
          allowed.reason,
          allowed.reason.includes("岗位链接")
            ? "先在职位推荐 → 投递看板 →「编辑」里补上「岗位链接 / 投递页」，再回到 Agent 重试。"
            : "在职位推荐 → 投递看板里把这条记录的状态改回「想投」后再试。",
        );
        return;
      }
      if (extension !== "ready") {
        markAutoApplyFailed(
          step,
          "未检测到自动投递扩展",
          "在 chrome://extensions 打开开发者模式，加载项目的 extension/ 目录并刷新本页后重试。",
        );
        return;
      }
      setApplyAutoSubmit(false);
      setApplyConfirm(true);
    },
    [autoApplyApplication, autoApplyRunning, extension, markAutoApplyFailed],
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
      setStatuses((current) => ({ ...current, [step.id]: "running" }));
      const taskId = `agent-${application.id}-${Date.now()}`;
      const generatedCover =
        ai && ai.stepId === "cover_letter" && ai.done ? ai.text.trim() : "";
      const greeting = generatedCover || buildGreeting(application, resume);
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
        setStatuses((current) => ({ ...current, [step.id]: "done" }));
        setResults((current) => ({
          ...current,
          [step.id]: { summary: result.message || "已投递成功", detail },
        }));
        setTrace((current) => [
          ...current,
          {
            id: step.id,
            title: step.title,
            status: "done",
            summary: result.message || "已投递成功",
            durationMs,
          },
        ]);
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
      setStatuses((current) => ({ ...current, [step.id]: finalStatus }));
      setResults((current) => ({
        ...current,
        [step.id]: { summary, detail },
      }));
      setTrace((current) => [
        ...current,
        {
          id: step.id,
          title: step.title,
          status: finalStatus,
          summary,
          durationMs,
        },
      ]);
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
      ai,
      applyAutoSubmit,
      attachment,
      autoApplyApplication,
      autoApplyRunning,
      extension,
      job.company,
      job.role,
      resume,
      updateApplications,
    ],
  );

  /** 把观察回灌给模型，重新规划剩余步骤。 */
  const replan = useCallback(
    async (extra = instruction) => {
      if (!aiStatus?.configured) return;
      const observations = trace
        .filter((entry) => entry.status === "done" || entry.status === "failed")
        .map((entry) => `${entry.title}：${entry.summary}`);
      setPlanning(true);
      const payload = await requestPlan(
        buildRequest(observations, extra),
        new AbortController().signal,
      );
      setPlanning(false);
      if (!payload) {
        setPlanNote("重新规划失败，保留当前计划");
        return;
      }
      if (payload.steps.length === 0) {
        setPlanNote(payload.note || "模型判断当前步骤已经足够");
        return;
      }
      setPlanSource("model");
      setSteps(toAgentSteps(payload.steps));
      setPlanNote(payload.note || "已根据执行结果重新规划");
    },
    [aiStatus, buildRequest, instruction, trace],
  );

  const runAll = async () => {
    if (steps.length === 0) return;
    setRunning(true);
    const seen = { ...statuses };
    let executedLocal = false;
    for (const step of steps) {
      if (seen[step.id] === "done" || seen[step.id] === "skipped") continue;
      // 需要模型的步骤、以及有副作用的自动投递，交给用户单独点「执行」
      if (step.requiresAi || step.needsConfirm) break;
      await runLocalStep(step);
      seen[step.id] = "done";
      executedLocal = true;
    }
    setRunning(false);

    // 本地步骤跑完，让模型看一眼观察再决定后续（只自动做一次）
    if (
      executedLocal &&
      planSource === "model" &&
      !autoReplannedRef.current &&
      aiStatus?.configured
    ) {
      autoReplannedRef.current = true;
      await replan("");
    }
  };

  // AI 工作台点「启动」：计划就绪后自动跑本地两步，用户不必再点一次按钮。
  // 只触发一次；AI 步骤仍停在「执行」等人工确认。
  useEffect(() => {
    if (!autoStart || autoStartedRef.current) return;
    if (planning || steps.length === 0) return;
    autoStartedRef.current = true;
    // 放到下一拍再跑：避免在 effect 体内同步 setState，也等 Dialog 先挂载完。
    const timer = window.setTimeout(() => {
      void runAll();
    }, 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, planning, steps]);

  const adoptSummary = () => {
    if (!ai || !ai.done) return;
    const text = ai.text.trim();
    if (!text) return;
    onChange((current) => ({
      ...current,
      basic: { ...current.basic, summary: text },
    }));
    setAi(null);
    setResults((current) => ({
      ...current,
      rewrite_summary: { summary: "已写入个人简介（可在顶栏撤销）", detail: text },
    }));
  };

  const copyCover = async () => {
    if (!ai) return;
    try {
      await navigator.clipboard.writeText(ai.text.trim());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const discardAi = () => {
    abortRef.current?.abort();
    const stepId = ai?.stepId;
    setAi(null);
    if (stepId) {
      setStatuses((current) => ({ ...current, [stepId]: "pending" }));
    }
  };

  const localPending = steps.some(
    (step) =>
      !step.requiresAi &&
      !step.needsConfirm &&
      statuses[step.id] !== "done" &&
      statuses[step.id] !== "skipped",
  );

  return (
    <Dialog
      title={`求职 Agent · ${job.company || "目标岗位"}`}
      description={`为「${job.role || "该岗位"}」准备并投递材料：模型规划步骤，本地工具先跑，AI 步骤逐条确认后采用，自动投递需你再点一次并确认。`}
      size="xl"
      dataQa="agent-dialog"
      closeDataQa="agent-close"
      onClose={() => {
        abortRef.current?.abort();
        onClose();
      }}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11.5px] text-zinc-500" data-qa="agent-summary" aria-live="polite">
            工具调用 {trace.length} 次
            {trace.length > 0
              ? ` · 共 ${trace.reduce((sum, entry) => sum + entry.durationMs, 0)} ms`
              : ""}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              关闭
            </Button>
            <Button
              variant="primary"
              size="sm"
              data-qa="agent-run-all"
              disabled={running || planning || !localPending}
              onClick={runAll}
            >
              {running
                ? "执行中…"
                : localPending
                  ? "自动执行本地步骤"
                  : "本地步骤已完成"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-zinc-50 px-3 py-2 text-[12px] text-zinc-600">
          <span className="font-medium text-zinc-900">
            {job.company || "未填写公司"}
          </span>
          <span>·</span>
          <span>{job.role || "未填写岗位"}</span>
          <span
            className="rounded-full bg-white px-2 py-0.5 text-[11px] text-zinc-500 ring-1 ring-zinc-200"
            data-qa="agent-plan-source"
          >
            {SOURCE_LABEL[planSource]}
          </span>
          <span className="ml-auto rounded-full bg-white px-2 py-0.5 text-[11px] text-zinc-500 ring-1 ring-zinc-200">
            匹配分 {analysis.score} · 覆盖 {analysis.matched.length}/
            {analysis.keywordCount}
          </span>
        </div>

        {planNote ? (
          <p className="text-[11.5px] leading-5 text-zinc-500" data-qa="agent-note">
            {planNote}
          </p>
        ) : null}

        {planning ? (
          <p className="text-[11.5px] text-green-600">正在规划…</p>
        ) : null}

        <ol className="space-y-2">
          {steps.map((step, index) => {
            const status = statuses[step.id] ?? "pending";
            const result = results[step.id];
            const active = ai?.stepId === step.id;
            return (
              <li
                key={step.id}
                className="rounded-xl border border-zinc-200 bg-white px-3 py-2.5"
                data-qa={`agent-step-${step.id}`}
              >
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-green-700 text-[11px] font-medium text-white">
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13px] font-medium text-zinc-900">
                        {step.title}
                      </span>
                      <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10.5px] text-zinc-500">
                        {step.requiresAi
                          ? "AI"
                          : step.needsConfirm
                            ? "需确认"
                            : "本地"}
                      </span>
                      <span
                        className={`text-[11px] ${STATUS_TONE[status]}`}
                        data-qa={`agent-status-${step.id}`}
                        aria-live="polite"
                      >
                        {STATUS_LABEL[status]}
                      </span>
                    </div>
                    <p className="mt-1 text-[11.5px] leading-5 text-zinc-500">
                      {step.rationale}
                    </p>

                    {step.id === "auto_apply" && status !== "done" ? (
                      <div className="mt-2 rounded-lg border border-zinc-200 bg-zinc-50/70 px-2.5 py-2 text-[11.5px] leading-5 text-zinc-600">
                        <p
                          className={
                            extension === "missing" ? "text-amber-700" : ""
                          }
                          data-qa="agent-auto-apply-extension"
                        >
                          {extension === "ready"
                            ? `自动投递扩展已连接${
                                extensionVersion ? ` v${extensionVersion}` : ""
                              }；将使用${
                                ai &&
                                ai.stepId === "cover_letter" &&
                                ai.done &&
                                ai.text.trim()
                                  ? "本次生成的求职信"
                                  : "该岗位的求职信 / 默认打招呼语"
                              }。`
                            : extension === "checking"
                              ? "正在检测自动投递扩展…"
                              : "未检测到自动投递扩展：在 chrome://extensions 加载 extension/ 目录并刷新本页。"}
                        </p>
                        {extension === "ready" ? (
                          <div className="mt-1.5 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <label className="flex flex-wrap items-center gap-2">
                                <span>简历附件（选填，PDF / Word ≤ 4MB）</span>
                                <input
                                  type="file"
                                  accept=".pdf,.doc,.docx"
                                  data-qa="agent-auto-apply-file"
                                  className="text-[11px] text-zinc-500 file:mr-2 file:rounded-md file:border-0 file:bg-zinc-200 file:px-2 file:py-1 file:text-[11px] file:text-zinc-700"
                                  onChange={(event) =>
                                    void onPickAttachment(
                                      event.target.files?.[0] ?? null,
                                    )
                                  }
                                />
                              </label>
                              <Button
                                variant="outline"
                                size="sm"
                                data-qa="agent-auto-apply-generate-file"
                                disabled={attachmentBusy}
                                onClick={() => void generateResumeAttachment()}
                              >
                                {attachmentBusy
                                  ? "生成中…"
                                  : "用当前简历生成 Word 附件"}
                              </Button>
                            </div>
                            {attachment ? (
                              <p className="text-zinc-500">
                                将上传：{attachment.name}
                              </p>
                            ) : null}
                          </div>
                        ) : null}
                        {attachmentError ? (
                          <p className="mt-1 text-red-600">{attachmentError}</p>
                        ) : null}
                      </div>
                    ) : null}

                    {step.id === "auto_apply" &&
                    applyConfirm &&
                    status !== "done" ? (
                      <div
                        className="mt-2 rounded-lg border border-green-200 bg-green-50/60 px-2.5 py-2 text-[11.5px] leading-5 text-zinc-700"
                        data-qa="agent-auto-apply-confirm-panel"
                      >
                        <p className="font-medium text-zinc-900">
                          确认自动投递
                        </p>
                        <p className="mt-1">
                          将用浏览器扩展打开这条岗位的链接，使用
                          {ai &&
                          ai.stepId === "cover_letter" &&
                          ai.done &&
                          ai.text.trim()
                            ? "本次生成的求职信"
                            : "该岗位的求职信 / 默认打招呼语"}
                          填写并把当前简历档案交给页面；遇到登录、验证码或未知必填项会自动暂停。
                        </p>
                        {autoApplyUrl ? (
                          <p className="mt-1 break-all font-mono text-[11px] text-zinc-500">
                            {autoApplyUrl}
                          </p>
                        ) : null}
                        <label className="mt-2 flex items-start gap-2">
                          <input
                            type="checkbox"
                            checked={applyAutoSubmit}
                            onChange={(event) =>
                              setApplyAutoSubmit(event.target.checked)
                            }
                            data-qa="agent-auto-apply-submit"
                            className="mt-0.5 h-3.5 w-3.5 accent-green-700"
                          />
                          <span>
                            填写完成后
                            <b className="font-medium text-zinc-900">
                              自动点击提交
                            </b>
                            （默认不勾选：只填写表单，停在岗位页由你确认后再提交）
                          </span>
                        </label>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <Button
                            variant="primary"
                            size="sm"
                            data-qa="agent-auto-apply-confirm"
                            disabled={autoApplyRunning}
                            onClick={() => void executeAutoApply(step)}
                          >
                            {autoApplyRunning
                              ? "执行中…"
                              : applyAutoSubmit
                                ? "确认并自动提交"
                                : "确认执行（只填表）"}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            data-qa="agent-auto-apply-cancel"
                            disabled={autoApplyRunning}
                            onClick={() => setApplyConfirm(false)}
                          >
                            取消
                          </Button>
                        </div>
                      </div>
                    ) : null}

                    {result ? (
                      <div
                        role="status"
                        className="mt-2 rounded-lg bg-zinc-50 px-2.5 py-2 text-[11.5px] leading-5 text-zinc-600"
                      >
                        <p className="font-medium text-zinc-800">
                          {result.summary}
                        </p>
                        {result.detail ? (
                          <pre className="mt-1 whitespace-pre-wrap font-sans">
                            {result.detail}
                          </pre>
                        ) : null}
                      </div>
                    ) : null}

                    {active && ai ? (
                      <div className="mt-2 space-y-2">
                        <pre
                          className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border border-zinc-200 bg-white px-2.5 py-2 text-[12px] leading-6 text-zinc-800"
                          data-qa="agent-preview"
                        >
                          {ai.text || "等待输出…"}
                        </pre>
                        {ai.done ? (
                          <FactCheckPanel
                            warnings={ai.warnings}
                            sourceLabel="简历素材"
                          />
                        ) : null}
                        {ai.error ? (
                          <p
                            className="text-[11.5px] text-red-600"
                            data-qa="agent-error"
                          >
                            {ai.error}
                          </p>
                        ) : null}
                        <div className="flex flex-wrap gap-2">
                          {step.id === "rewrite_summary" ? (
                            <Button
                              variant="primary"
                              size="sm"
                              data-qa="agent-adopt"
                              disabled={!ai.done || !ai.text.trim()}
                              onClick={adoptSummary}
                            >
                              采用并写入简介
                            </Button>
                          ) : (
                            <Button
                              variant="primary"
                              size="sm"
                              data-qa="agent-copy"
                              disabled={!ai.done || !ai.text.trim()}
                              onClick={copyCover}
                            >
                              {copied ? "已复制" : "复制求职信"}
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={!ai.done}
                            onClick={() => startAiStep(step)}
                          >
                            重新生成
                          </Button>
                          <Button variant="ghost" size="sm" onClick={discardAi}>
                            放弃
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {status !== "done" ? (
                          <Button
                            variant="outline"
                            size="sm"
                            data-qa={`agent-run-${step.id}`}
                            disabled={
                              running ||
                              autoApplyRunning ||
                              (step.requiresAi && !aiStatus?.configured) ||
                              (step.id === "auto_apply" &&
                                (extension !== "ready" || attachmentBusy))
                            }
                            onClick={() => {
                              if (step.id === "auto_apply") {
                                requestAutoApply(step);
                              } else if (step.requiresAi) {
                                void startAiStep(step);
                              } else {
                                void runLocalStep(step);
                              }
                            }}
                          >
                            {status === "running" ||
                            (step.id === "auto_apply" && autoApplyRunning)
                              ? "执行中…"
                              : step.requiresAi && !aiStatus?.configured
                                ? "需配置 Key"
                                : step.id === "auto_apply"
                                  ? status === "failed"
                                    ? "重新投递"
                                    : "执行投递"
                                  : status === "failed"
                                    ? "重试"
                                    : "执行"}
                          </Button>
                        ) : null}
                        {step.id === "auto_apply" && autoApplyRunning ? (
                          <Button
                            variant="outline"
                            size="sm"
                            data-qa="agent-auto-apply-cancel-wait"
                            onClick={() => applyCancelRef.current?.()}
                          >
                            取消等待
                          </Button>
                        ) : null}
                        {status !== "done" && status !== "skipped" ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => skipStep(step)}
                          >
                            跳过
                          </Button>
                        ) : null}
                      </div>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>

        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2">
          <input
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            placeholder="追加要求，例如「重点突出性能优化」"
            data-qa="agent-instruction"
            className="min-w-0 flex-1 rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[12px] outline-none focus:border-zinc-400"
          />
          <Button
            variant="outline"
            size="sm"
            data-qa="agent-replan"
            disabled={planning || !aiStatus?.configured}
            onClick={() => void replan()}
          >
            重新规划
          </Button>
        </div>

        {trace.length > 0 ? (
          <div
            className="rounded-xl border border-zinc-200 bg-white px-3 py-2"
            data-qa="agent-trace"
          >
            <p className="text-[10.5px] font-medium uppercase tracking-wide text-zinc-500">
              工具调用轨迹
            </p>
            <ul className="mt-1 space-y-1">
              {trace.map((entry, index) => (
                <li
                  key={`${entry.id}-${index}`}
                  className="flex flex-wrap items-baseline gap-2 text-[11.5px] text-zinc-600"
                >
                  <span className="font-mono text-[11px] text-zinc-500">
                    {entry.id}
                  </span>
                  <span className={STATUS_TONE[entry.status]}>
                    {STATUS_LABEL[entry.status]}
                  </span>
                  <span className="text-zinc-500">{entry.durationMs} ms</span>
                  <span>{entry.summary}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
