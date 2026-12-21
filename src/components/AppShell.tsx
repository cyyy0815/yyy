"use client";

import dynamic from "next/dynamic";
import { useDeferredValue, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppFirstScreen } from "@/components/AppFirstScreen";
import { ExportMenu } from "@/components/ExportMenu";
import { ResumeDocumentsBar } from "@/components/resume/ResumeDocumentsBar";
import { ResumeForm } from "@/components/resume/ResumeForm";
import { ResumePreview } from "@/components/resume/ResumePreview";
import { FontPicker } from "@/components/resume/FontPicker";
import { LanguagePicker } from "@/components/resume/LanguagePicker";
import { ThemePicker } from "@/components/resume/ThemePicker";
import { Button } from "@/components/ui/Button";
import { OfflineBanner } from "@/components/OfflineBanner";
import { CorruptDataBanner } from "@/components/CorruptDataBanner";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import { JobCaptureDialog } from "@/components/jobs/JobCaptureDialog";
import { useResume } from "@/hooks/useResume";
import { useResumeDocuments } from "@/hooks/useResumeDocuments";
import {
  getBackupReminderSnapshot,
  refreshBackupReminder,
  subscribeBackupReminder,
} from "@/lib/backupReminder";
import {
  downloadResumeArchive,
  downloadSingleResume,
  MAX_IMPORT_BYTES,
  parseImportFile,
  recordExport,
  snoozeBackupReminder,
} from "@/lib/storage";
import {
  APPLICATIONS_EVENT,
  readApplications,
  saveApplications,
} from "@/lib/applications";
import {
  createDemoApplications,
  createDemoResume,
  DEMO_JOBS,
  DEMO_TITLE,
} from "@/lib/demoScenario";
import { saveJd } from "@/lib/jdStorage";
import {
  installJobBridge,
  subscribeJobBridge,
} from "@/lib/jobBridge";
import { mergeCapturedJobs, capturedJobKey, type CapturedJob } from "@/lib/capturedJobs";
import { clearCaptureHash, readCaptureHash } from "@/lib/captureHash";
import { resolveSectionLayout } from "@/lib/layout";
import {
  isTemplateId,
  type Resume,
  type ResumeSectionKey,
  type TemplateId,
} from "@/lib/types";

const TEMPLATES: { id: TemplateId; label: string }[] = [
  { id: "modern", label: "现代" },
  { id: "classic", label: "经典" },
  { id: "compact", label: "紧凑" },
  { id: "sidebar", label: "侧栏" },
  { id: "timeline", label: "时间轴" },
  { id: "minimal", label: "极简" },
  { id: "academic", label: "学术" },
  { id: "card", label: "卡片" },
];

const TEMPLATE_KEY = "resume-workshop:template";
const PAGE_NUMBERS_KEY = "resume-workshop:page-numbers";

function readShowPageNumbers(): boolean {
  try {
    return window.localStorage.getItem(PAGE_NUMBERS_KEY) !== "off";
  } catch {
    return true;
  }
}

type Tab = "edit" | "jobs" | "agent";

/**
 * 两个非默认标签页按需加载：首屏只下载「编辑简历」需要的代码，
 * 点「职位推荐」或「AI 工作台」时才取对应 chunk。
 */
const TabFallback = () => (
  <div className="space-y-3" aria-busy="true">
    <div className="h-16 rounded-xl bg-zinc-100 motion-safe:animate-pulse" />
    <div className="h-40 rounded-xl bg-zinc-100 motion-safe:animate-pulse" />
  </div>
);

const JobsPanel = dynamic(
  () => import("@/components/jobs/JobsPanel").then((mod) => mod.JobsPanel),
  { ssr: false, loading: TabFallback },
);

/** 两个导出弹窗只在打开时才加载，不进首屏包。 */
const AtsExportDialog = dynamic(
  () =>
    import("@/components/resume/AtsExportDialog").then(
      (mod) => mod.AtsExportDialog,
    ),
  { ssr: false },
);

const OnePageFitDialog = dynamic(
  () =>
    import("@/components/resume/OnePageFitDialog").then(
      (mod) => mod.OnePageFitDialog,
    ),
  { ssr: false },
);

const AgentWorkbench = dynamic(
  () =>
    import("@/components/jobs/AgentWorkbench").then((mod) => mod.AgentWorkbench),
  { ssr: false, loading: TabFallback },
);
type MobilePane = "form" | "preview";
type Notice = { type: "ok" | "error"; message: string } | null;

const subscribeToHydration = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

function readTemplate(): TemplateId {
  try {
    const saved = window.localStorage.getItem(TEMPLATE_KEY);
    if (isTemplateId(saved)) return saved;
  } catch {
    // ignore
  }
  return "modern";
}

function formatClock(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(timestamp);
  } catch {
    return new Date(timestamp).toTimeString().slice(0, 5);
  }
}

function hasResumeContent(resume: Resume): boolean {
  return Boolean(
    resume.basic.name ||
      resume.basic.headline ||
      resume.basic.email ||
      resume.basic.phone ||
      resume.basic.summary ||
      resume.intent.targetRole ||
      resume.experiences.length ||
      resume.projects.length ||
      resume.educations.length ||
      resume.customSections.length ||
      resume.skills.length,
  );
}

/** 只在客户端挂载后渲染工作区，避免 SSR 与 localStorage 数据不一致。 */
export function AppShell() {
  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    getClientSnapshot,
    getServerSnapshot,
  );
  // 水合完成后让首屏覆盖层淡出，避免从静态首屏瞬间「跳」进编辑器。
  const [splashVisible, setSplashVisible] = useState(true);
  // 书签采集到的岗位先放内存，用户在预览弹窗里确认后才写入待投清单。
  const [capturedJobs, setCapturedJobs] = useState<CapturedJob[]>(() =>
    typeof window === "undefined" ? [] : readCaptureHash(window.location.hash),
  );

  // 消费掉 hash 里的采集数据，刷新时不再重复弹预览。
  useEffect(() => {
    if (!hydrated) return;
    if (capturedJobs.length > 0) clearCaptureHash();
  }, [hydrated, capturedJobs.length]);

  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => setSplashVisible(false), 260);
    return () => window.clearTimeout(timer);
  }, [hydrated]);

  if (!hydrated) {
    return <AppFirstScreen />;
  }

  return (
    <>
      <ResumeWorkspace
        capturedJobs={capturedJobs}
        onCapturedJobs={(jobs) =>
          setCapturedJobs((current) => mergeCapturedJobs(current, jobs))
        }
        onCapturedHandled={() => setCapturedJobs([])}
      />
      {splashVisible ? (
        <div
          aria-hidden="true"
          data-splash="true"
          className="print-hide pointer-events-none fixed inset-0 z-[80] overflow-hidden bg-[#f8fafc] motion-safe:animate-[splash-out_240ms_ease-out_forwards] motion-reduce:hidden"
        >
          <AppFirstScreen />
        </div>
      ) : null}
    </>
  );
}

function ResumeWorkspace({
  capturedJobs,
  onCapturedJobs,
  onCapturedHandled,
}: {
  capturedJobs: CapturedJob[];
  onCapturedJobs: (jobs: CapturedJob[]) => void;
  onCapturedHandled: () => void;
}) {
  const {
    resume,
    updateResume,
    isSample,
    saveState,
    lastSavedAt,
    hasConflict,
    isDirty,
    keepLocalVersion,
    clearAll,
    loadSample,
    replaceResume,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useResume();

  const [tab, setTab] = useState<Tab>(() =>
    window.location.hash.startsWith("#agent")
      ? "agent"
      : window.location.hash.startsWith("#jobs")
        ? "jobs"
        : "edit",
  );
  const [template, setTemplate] = useState<TemplateId>(readTemplate);
  const [mobilePane, setMobilePane] = useState<MobilePane>("form");
  const [showPageNumbers, setShowPageNumbers] =
    useState(readShowPageNumbers);
  const [notice, setNotice] = useState<Notice>(null);
  const [resumeVersion, setResumeVersion] = useState(0);
  const [atsOpen, setAtsOpen] = useState(false);
  const [fitOpen, setFitOpen] = useState(false);
  const [aiOpenRequest, setAiOpenRequest] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [previewPages, setPreviewPages] = useState(1);
  // 输入优先：预览用延迟值，连续打字时不再同步重算整棵模板；
  // 表单与保存仍读最新 resume。
  const previewResume = useDeferredValue(resume);
  const backupDue = useSyncExternalStore(
    subscribeBackupReminder,
    getBackupReminderSnapshot,
    () => false,
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importModeRef = useRef<"replace" | "merge">("replace");
  const documents = useResumeDocuments({
    resume,
    template,
    isSample,
    hasUnsavedChanges: isDirty,
    replaceResume,
    setTemplate,
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(TEMPLATE_KEY, template);
    } catch {
      // ignore
    }
  }, [template]);

  // 另一个标签页切换文档会连带切换模板；本页没有未保存修改时跟随，避免预览突然换版。
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== TEMPLATE_KEY || isDirty) return;
      if (isTemplateId(event.newValue)) setTemplate(event.newValue);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [isDirty]);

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
    const onHashChange = () => {
      const hash = window.location.hash;
      setTab(hash === "#agent" ? "agent" : hash === "#jobs" ? "jobs" : "edit");
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // 书签重新打开应用时可能只改 hash（不刷新页面），这里增量接收。
  const capturedJobsHandlerRef = useRef(onCapturedJobs);
  useEffect(() => {
    capturedJobsHandlerRef.current = onCapturedJobs;
  }, [onCapturedJobs]);

  useEffect(() => {
    const onHashChange = () => {
      const jobs = readCaptureHash(window.location.hash);
      if (jobs.length === 0) return;
      capturedJobsHandlerRef.current(jobs);
      setTab("jobs");
      clearCaptureHash();
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // 旧版扩展的单条 JD：切到职位推荐页，由待投清单接收。
  useEffect(() => {
    const uninstall = installJobBridge();
    const unsubscribe = subscribeJobBridge(() => setTab("jobs"));
    return () => {
      unsubscribe();
      uninstall();
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // 撤销 / 重做快捷键：输入框内保留浏览器原生的文本撤销，避免两套历史互相打架。
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.isContentEditable ||
          target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (key === "y") {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo]);

  const showBackupReminder =
    backupDue && !isSample && hasResumeContent(resume);

  /** 待投清单「按 JD 优化简历」：JD 已写入当前 JD，切到编辑页并打开 AI 写作弹窗。 */
  const handleOpenAiWriter = () => {
    setTab("edit");
    setAiOpenRequest((value) => value + 1);
  };

  const handleAddSkill = (skill: string) => {    const value = skill.trim();
    if (!value) return;
    const exists = resume.skills.some(
      (item) => item.trim().toLowerCase() === value.toLowerCase(),
    );
    if (exists) {
      setNotice({ type: "ok", message: `技能「${value}」已在简历中` });
      return;
    }
    updateResume((prev) => ({
      ...prev,
      skills: [...prev.skills, value],
    }));
    setNotice({ type: "ok", message: `已添加技能「${value}」` });
  };

  const handleExport = () => {
    const snapshot = documents.collectAll();
    downloadResumeArchive(
      snapshot.documents,
      snapshot.activeId,
      documents.currentTitle,
      readApplications(),
    );
    recordExport();
    refreshBackupReminder();
  };

  /** 只导出当前简历，方便单独分享；不计入整库备份提醒。 */
  const handleExportSingle = () => {
    downloadSingleResume({
      id: documents.activeId,
      title: documents.currentTitle,
      template,
      resume,
    });
    setNotice({ type: "ok", message: "已导出当前简历" });
  };

  /** Word 导出：中文主字段，单列结构，便于 ATS 与人工阅读。 */
  const handleExportWord = async () => {
    setExporting(true);
    try {
      const { buildResumeDocx, downloadBlob, safeFileName } = await import(
        "@/lib/export/docx"
      );
      const blob = await buildResumeDocx(resume);
      downloadBlob(blob, `${safeFileName(documents.currentTitle, "简历")}.docx`);
      setNotice({ type: "ok", message: "已导出 Word（中文版）" });
    } catch {
      setNotice({ type: "error", message: "Word 导出失败，请重试" });
    } finally {
      setExporting(false);
    }
  };

  /** PDF（图片版）：直接截预览那张纸，所见即所得。 */
  const handleExportPdf = async () => {
    const paper = document.querySelector<HTMLElement>(".resume-paper");
    if (!paper) {
      setNotice({
        type: "error",
        message: "没找到预览：先切到「预览」再导出 PDF",
      });
      return;
    }
    setExporting(true);
    try {
      const [{ exportElementToPdf }, { safeFileName }] = await Promise.all([
        import("@/lib/export/pdf"),
        import("@/lib/export/docx"),
      ]);
      await exportElementToPdf(
        paper,
        `${safeFileName(documents.currentTitle, "简历")}.pdf`,
      );
      setNotice({ type: "ok", message: "已导出 PDF（图片版）" });
    } catch {
      setNotice({ type: "error", message: "PDF 导出失败，可改用「打印 / PDF」" });
    } finally {
      setExporting(false);
    }
  };

  const handleSnoozeBackup = () => {
    snoozeBackupReminder();
    refreshBackupReminder();
  };

  const handleImport = async (file: File) => {
    const mode = importModeRef.current;
    importModeRef.current = "replace";
    if (file.size > MAX_IMPORT_BYTES) {
      setNotice({
        type: "error",
        message: "文件过大（超过 5 MB），请检查是否选错了文件",
      });
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      setNotice({ type: "error", message: "无法读取该文件，请重试" });
      return;
    }
    const result = parseImportFile(text);
    if (!result.ok) {
      setNotice({ type: "error", message: result.error });
      return;
    }
    if (result.kind === "library") {
      if (mode === "merge") {
        if (!documents.mergeLibrary(result.documents)) {
          setNotice({
            type: "error",
            message: "合并失败：浏览器存储不可用或空间已满",
          });
          return;
        }
        const applicationsSaved = saveApplications([
          ...readApplications(),
          ...(result.applications ?? []),
        ]);
        const mergedApplications = result.applications?.length ?? 0;
        setNotice({
          type: applicationsSaved ? "ok" : "error",
          message: applicationsSaved
            ? `已合并 ${result.documents.length} 份简历与 ${mergedApplications} 条投递记录`
            : `已合并 ${result.documents.length} 份简历，但投递记录保存失败`,
        });
        return;
      }
      const applicationCount = result.applications?.length;
      if (
        !window.confirm(
          `导入会替换当前全部简历（共 ${result.documents.length} 份）${
            applicationCount === undefined
              ? "，备份不含投递记录，现有看板会保留"
              : `与 ${applicationCount} 条投递记录`
          }，建议先导出 JSON 备份。确定继续吗？`,
        )
      ) {
        setNotice({ type: "ok", message: "已取消导入" });
        return;
      }
      if (!documents.importLibrary(result.documents, result.activeId)) {
        setNotice({
          type: "error",
          message: "导入失败：浏览器存储不可用或空间已满",
        });
        return;
      }
      // 旧版备份没有 applications 字段：此时保留现有看板，不当成「导出时为空」清空。
      const applicationsSaved =
        result.applications === undefined ||
        saveApplications(result.applications);
      setResumeVersion((value) => value + 1);
      setNotice({
        type: applicationsSaved ? "ok" : "error",
        message:
          result.applications === undefined
            ? `已导入 ${result.documents.length} 份简历；备份不含投递记录，已保留现有看板`
            : applicationsSaved
              ? `已导入 ${result.documents.length} 份简历与 ${result.applications.length} 条投递记录`
              : `已导入 ${result.documents.length} 份简历，但投递记录保存失败`,
      });
      return;
    }
    if (mode === "merge") {
      // 追加但不切换当前文档：导入是「加一份」，不该把正在写的那份切走。
      const title = documents.appendDocument(
        result.resume,
        result.title || "导入简历",
        result.template ?? template,
      );
      if (!title) {
        setNotice({
          type: "error",
          message: "导入失败：浏览器存储不可用或空间已满",
        });
        return;
      }
      setNotice({
        type: "ok",
        message: `已追加简历「${title}」，当前简历未切换`,
      });
      return;
    }
    if (
      !isSample &&
      hasResumeContent(resume) &&
      !window.confirm(
        "导入会覆盖当前简历，建议先导出 JSON 备份。确定继续导入吗？",
      )
    ) {
      setNotice({ type: "ok", message: "已取消导入" });
      return;
    }
    replaceResume(result.resume);
    if (result.template) setTemplate(result.template);
    setResumeVersion((value) => value + 1);
    setNotice({ type: "ok", message: "简历已导入" });
  };

  const handleAccent = (accent: string) => {
    updateResume((prev) => ({ ...prev, theme: { accent } }));
  };

  const handleFont = (font: Resume["font"]) => {
    updateResume((prev) => ({ ...prev, font }));
  };

  const handleLanguage = (language: Resume["language"]) => {
    updateResume((prev) => ({ ...prev, language }));
  };

  const handleFitHiddenChange = (hidden: ResumeSectionKey[]) => {
    updateResume((prev) => ({
      ...prev,
      layout: { ...resolveSectionLayout(prev), hidden },
    }));
  };

  const handleConflictReload = () => {
    if (
      !window.confirm(
        "重新载入会丢弃本页尚未保存的修改，并显示另一个标签页的最新版本。确定吗？",
      )
    ) {
      return;
    }
    window.location.reload();
  };

  const handleConflictKeepLocal = () => {
    if (
      !window.confirm(
        "将用本页内容覆盖另一个标签页的修改，确定吗？",
      )
    ) {
      return;
    }
    if (keepLocalVersion()) {
      setNotice({ type: "ok", message: "已保存本页版本" });
      return;
    }
    setNotice({
      type: "error",
      message: "保存失败：浏览器存储不可用或空间已满",
    });
  };

  const handleSwitchDocument = (id: string) => {
    if (documents.switchTo(id)) {
      setResumeVersion((value) => value + 1);
      return;
    }
    setNotice({
      type: "error",
      message: "切换失败：浏览器存储不可用或空间已满",
    });
  };

  const handleCreateDocument = () => {
    if (documents.createBlank()) {
      setResumeVersion((value) => value + 1);
      setNotice({ type: "ok", message: "已新建空白简历" });
      return;
    }
    setNotice({
      type: "error",
      message: "新建失败：浏览器存储不可用或空间已满",
    });
  };

  /** AI 整份生成采用：新建一份简历并切换过去，当前简历作为快照保留。 */
  const handleCreateGeneratedResume = (
    generated: Resume,
    baseTitle: string,
  ): boolean => {
    const title = documents.createFromResume(generated, baseTitle);
    if (!title) {
      setNotice({
        type: "error",
        message: "保存生成结果失败：浏览器存储不可用或空间已满",
      });
      return false;
    }
    setResumeVersion((value) => value + 1);
    setNotice({
      type: "ok",
      message: `已生成新简历「${title}」，内容已写入左侧表单`,
    });
    return true;
  };

  const handleDuplicateDocument = () => {
    if (documents.duplicateCurrent()) {
      setResumeVersion((value) => value + 1);
      setNotice({ type: "ok", message: "已复制当前简历" });
      return;
    }
    setNotice({
      type: "error",
      message: "复制失败：浏览器存储不可用或空间已满",
    });
  };

  const handleRenameDocument = () => {
    const title = window.prompt("重命名简历", documents.currentTitle);
    if (title === null) return;
    if (!title.trim()) {
      setNotice({ type: "error", message: "简历名称不能为空" });
      return;
    }
    if (documents.renameActive(title)) {
      setNotice({ type: "ok", message: "简历已重命名" });
      return;
    }
    setNotice({
      type: "error",
      message: "重命名失败：浏览器存储不可用或空间已满",
    });
  };

  const handleDeleteDocument = () => {
    if (!documents.canDelete) return;
    if (
      !window.confirm(
        `确定删除当前简历「${documents.currentTitle}」吗？此操作不可撤销，建议先导出 JSON 备份。`,
      )
    ) {
      return;
    }
    if (documents.deleteActive()) {
      setResumeVersion((value) => value + 1);
      setNotice({ type: "ok", message: "已删除当前简历" });
      return;
    }
    setNotice({
      type: "error",
      message: "删除失败：浏览器存储不可用或空间已满",
    });
  };

  const handlePrint = () => {
    setTab("edit");
    setMobilePane("preview");

    const previousTitle = document.title;
    const name = resume.basic.name.trim();
    const headline = resume.basic.headline.trim();
    const rawTitle =
      name && headline
        ? `${name}-${headline}`
        : name || headline || "我的简历";
    const printTitle =
      rawTitle
        .replace(/[\\/:*?"<>|]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 80) || "我的简历";

    let restored = false;
    const restoreTitle = () => {
      if (restored) return;
      restored = true;
      document.title = previousTitle;
      window.removeEventListener("afterprint", restoreTitle);
    };

    // Chrome 用 document.title 作为「另存为 PDF」的默认文件名
    document.title = printTitle;
    window.addEventListener("afterprint", restoreTitle);

    window.setTimeout(() => {
      window.print();
      // 取消打印或浏览器不触发 afterprint 时兜底恢复
      window.setTimeout(restoreTitle, 1000);
    }, 100);
  };

  const handleClear = () => {
    if (
      window.confirm(
        "确定清空当前简历吗？清空后仍可用撤销恢复，建议先导出 JSON 备份。",
      )
    ) {
      clearAll();
      setResumeVersion((value) => value + 1);
      setNotice({ type: "ok", message: "已清空，可以开始写新简历" });
    }
  };

  const handleLoadDemo = (options?: { stay?: boolean }) => {
    if (
      !window.confirm(
        "载入演示场景会用「小林」的简历和 6 个目标岗位替换当前简历与待投清单，确定继续吗？",
      )
    ) {
      return;
    }
    replaceResume(createDemoResume());
    saveApplications(createDemoApplications());
    // 同一标签页内让投递面板立刻重新读取
    window.dispatchEvent(new Event(APPLICATIONS_EVENT));
    saveJd(DEMO_JOBS[0].jd);
    setResumeVersion((value) => value + 1);
    if (!options?.stay) {
      setTab("jobs");
      // 待投清单在职位推荐页首屏下方，切页后滚过去，否则看起来像「没有演示数据」
      window.setTimeout(() => {
        document
          .querySelector('[data-qa="job-queue"]')
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 400);
    }
    setNotice({
      type: "ok",
      message: `已载入演示场景：${DEMO_TITLE} + 6 个目标岗位`,
    });
  };

  const handleLoadSample = () => {
    if (
      !isSample &&
      hasResumeContent(resume) &&
      !window.confirm(
        "载入示例会覆盖当前简历，建议先导出 JSON 备份。确定继续吗？",
      )
    ) {
      return;
    }
    loadSample();
    setResumeVersion((value) => value + 1);
    setNotice({ type: "ok", message: "已载入示例简历" });
  };

  return (
    <div className="flex min-h-screen flex-col">
      <ServiceWorkerRegister />
      <a
        href="#main-content"
        className="print-hide fixed left-4 top-4 z-[70] -translate-y-24 rounded-lg bg-white px-4 py-2 text-[13px] font-medium text-zinc-900 shadow-lg transition focus:translate-y-0"
      >
        跳到主要内容
      </a>
      <header className="print-hide sticky top-0 z-30 border-b border-zinc-200 bg-[#f8fafc]/80 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-[1500px] items-center justify-between gap-2 px-3 sm:gap-3 sm:px-4 lg:px-6">
          <button
            type="button"
            onClick={() => setTab("edit")}
            aria-label="简历工坊 · 回到编辑"
            className="flex shrink-0 items-center gap-2.5 text-left"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-green-600 text-[15px] font-semibold text-white shadow-sm">
              简
            </span>
            <span className="hidden leading-tight sm:block">
              <span className="block text-[14px] font-semibold tracking-tight text-zinc-900">
                简历工坊
              </span>
              <span className="block text-[9.5px] tracking-[0.16em] text-zinc-500">
                RESUME WORKSHOP
              </span>
            </span>
          </button>

          <nav
            className="flex shrink-0 items-center rounded-lg bg-zinc-100 p-1"
            aria-label="主功能"
          >
            <button
              type="button"
              onClick={() => setTab("edit")}
              aria-current={tab === "edit" ? "page" : undefined}
              className={`inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-md px-2.5 text-[12px] font-medium transition-colors sm:min-h-0 sm:px-3.5 sm:py-1.5 sm:text-[12.5px] ${
                tab === "edit"
                  ? "bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-200/70"
                  : "text-zinc-500 hover:text-zinc-900"
              }`}
            >
              <svg
                viewBox="0 0 16 16"
                className="mr-1.5 hidden h-3.5 w-3.5 sm:block"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M11.6 2.4a1.2 1.2 0 0 1 1.7 1.7L6 11.4l-2.6.7.7-2.6 7.5-7.1Z"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinejoin="round"
                />
                <path d="M3 13.6h10" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
              <span className="sm:hidden">编辑</span>
              <span className="hidden sm:inline">编辑简历</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("jobs")}
              aria-current={tab === "jobs" ? "page" : undefined}
              className={`inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-md px-2.5 text-[12px] font-medium transition-colors sm:min-h-0 sm:px-3.5 sm:py-1.5 sm:text-[12.5px] ${
                tab === "jobs"
                  ? "bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-200/70"
                  : "text-zinc-500 hover:text-zinc-900"
              }`}
            >
              <svg
                viewBox="0 0 16 16"
                className="mr-1.5 hidden h-3.5 w-3.5 sm:block"
                fill="none"
                aria-hidden="true"
              >
                <circle cx="7.3" cy="7.3" r="4.3" stroke="currentColor" strokeWidth="1.3" />
                <path d="m10.5 10.5 3 3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
              <span className="sm:hidden">推荐</span>
              <span className="hidden sm:inline">职位推荐</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("agent")}
              aria-current={tab === "agent" ? "page" : undefined}
              data-qa="tab-agent"
              className={`inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-md px-2.5 text-[12px] font-medium transition-colors sm:min-h-0 sm:px-3.5 sm:py-1.5 sm:text-[12.5px] ${
                tab === "agent"
                  ? "bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-200/70"
                  : "text-zinc-500 hover:text-zinc-900"
              }`}
            >
              <svg
                viewBox="0 0 16 16"
                className="mr-1.5 hidden h-3.5 w-3.5 sm:block"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M8 1.8c.4 2.9 1.8 4.3 4.7 4.7-2.9.4-4.3 1.8-4.7 4.7-.4-2.9-1.8-4.3-4.7-4.7C6.2 6.1 7.6 4.7 8 1.8Z" />
                <path d="M12.4 10.2c.2 1.5.9 2.2 2.4 2.4-1.5.2-2.2.9-2.4 2.4-.2-1.5-.9-2.2-2.4-2.4 1.5-.2 2.2-.9 2.4-2.4Z" opacity=".7" />
              </svg>
              <span className="sm:hidden">AI</span>
              <span className="hidden sm:inline">AI 工作台</span>
            </button>
          </nav>

          <div className="flex shrink-0 items-center gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void handleImport(file);
                event.target.value = "";
              }}
            />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                importModeRef.current = "replace";
                fileInputRef.current?.click();
              }}
              aria-label="导入 JSON 简历"
            >
              导入
            </Button>
            <ExportMenu
              onJsonArchive={handleExport}
              onJsonSingle={handleExportSingle}
              onWord={handleExportWord}
              onPdf={handleExportPdf}
              onAts={() => setAtsOpen(true)}
              busy={exporting}
            />
            <Button variant="primary" size="sm" onClick={handlePrint}>
              打印
              <span className="hidden sm:inline"> / PDF</span>
            </Button>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="print-root mx-auto w-full max-w-[1500px] flex-1 scroll-mt-20 px-4 py-6 outline-none lg:px-6"
      >
        <OfflineBanner />
        <CorruptDataBanner />
        {tab === "edit" ? (
          <>
            <h1 className="sr-only">简历编辑工作台</h1>
            <div
              role="group"
              aria-label="编辑与预览切换"
              className="print-hide mb-4 flex rounded-lg bg-zinc-100 p-1 lg:hidden"
            >
              <button
                type="button"
                onClick={() => setMobilePane("form")}
                aria-pressed={mobilePane === "form"}
                aria-controls="resume-form-pane"
                className={`flex-1 rounded-md py-2 text-[12.5px] font-medium transition-colors ${
                  mobilePane === "form"
                    ? "bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-200/70"
                    : "text-zinc-500"
                }`}
              >
                编辑
              </button>
              <button
                type="button"
                onClick={() => setMobilePane("preview")}
                aria-pressed={mobilePane === "preview"}
                aria-controls="resume-preview-pane"
                className={`flex-1 rounded-md py-2 text-[12.5px] font-medium transition-colors ${
                  mobilePane === "preview"
                    ? "bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-200/70"
                    : "text-zinc-500"
                }`}
              >
                预览
              </button>
            </div>

            <ResumeDocumentsBar
              documents={documents.documents}
              activeId={documents.activeId}
              canDelete={documents.canDelete}
              onSwitch={handleSwitchDocument}
              onCreate={handleCreateDocument}
              onDuplicate={handleDuplicateDocument}
              onRename={handleRenameDocument}
              onDelete={handleDeleteDocument}
              onExportCurrent={handleExportSingle}
              onMergeImport={() => {
                importModeRef.current = "merge";
                fileInputRef.current?.click();
              }}
            />

            {isSample ? (
              <div className="print-hide mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
                <p className="flex items-start gap-2.5 text-[12.5px] leading-5 text-amber-900">
                  <span
                    aria-hidden="true"
                    className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-100 text-[11px] font-semibold text-amber-800"
                  >
                    i
                  </span>
                  <span>
                    当前展示的是示例简历，直接在左侧修改，就会变成你自己的内容。
                  </span>
                </p>
                <Button variant="outline" size="sm" onClick={handleClear}>
                  清空，开始写我的
                </Button>
              </div>
            ) : null}

            {showBackupReminder ? (
              <div
                data-qa="backup-reminder"
                className="print-hide mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3"
              >
                <p className="text-[12.5px] leading-6 text-sky-900">
                  简历只保存在这台浏览器里，已超过 7 天没有导出备份。建议导出一份
                  JSON 存到网盘或邮箱。
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="primary" size="sm" onClick={handleExport}>
                    导出 JSON
                  </Button>
                  <Button variant="ghost" size="sm" onClick={handleSnoozeBackup}>
                    3 天后再提醒
                  </Button>
                </div>
              </div>
            ) : null}

            {saveState === "error" && !isSample ? (
              <div
                role="alert"
                className="print-hide mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3"
              >
                <p className="text-[12.5px] text-red-900">
                  保存失败：浏览器存储不可用或空间已满。请立即导出 JSON
                  备份，避免内容丢失。
                </p>
                <Button variant="outline" size="sm" onClick={handleExport}>
                  导出 JSON
                </Button>
              </div>
            ) : null}

            {hasConflict ? (
              <div
                role="alert"
                data-qa="storage-conflict"
                className="print-hide mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3"
              >
                <p className="text-[12.5px] leading-6 text-amber-900">
                  另一个标签页修改了这份简历。为避免互相覆盖，本页已暂停保存。
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleConflictReload}
                  >
                    重新载入最新版本
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleConflictKeepLocal}
                  >
                    保留我的版本
                  </Button>
                </div>
              </div>
            ) : null}

            <div className="resume-grid grid gap-6 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
              <div
                id="resume-form-pane"
                className={`print-hide ${
                  mobilePane === "form" ? "block" : "hidden"
                } lg:block`}
              >
                <div
                  data-qa="history-controls"
                  className="mb-3 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-0.5 rounded-lg bg-zinc-100 p-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={undo}
                      disabled={!canUndo}
                      title="撤销 (Ctrl+Z)"
                      aria-label="撤销"
                      className="hover:bg-white/80 disabled:opacity-40"
                    >
                      ↶ 撤销
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={redo}
                      disabled={!canRedo}
                      title="重做 (Ctrl+Shift+Z)"
                      aria-label="重做"
                      className="hover:bg-white/80 disabled:opacity-40"
                    >
                      ↷ 重做
                    </Button>
                  </div>
                  <span className="hidden items-center gap-1.5 text-[11px] text-zinc-500 sm:flex">
                    <kbd className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-sans text-[10px] leading-none text-zinc-600">
                      Ctrl+Z
                    </kbd>
                    撤销
                    <span aria-hidden="true" className="mx-0.5 h-3 w-px bg-zinc-200" />
                    <kbd className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-sans text-[10px] leading-none text-zinc-600">
                      Ctrl+Shift+Z
                    </kbd>
                    重做
                  </span>
                </div>

                <ResumeForm
                  key={resumeVersion}
                  resume={resume}
                  onChange={updateResume}
                  onCreateDocument={handleCreateGeneratedResume}
                  aiOpenRequest={aiOpenRequest}
                  onAiOpenConsumed={() => setAiOpenRequest(0)}
                />
                <p
                  role="status"
                  aria-live="polite"
                  className="mt-4 flex items-center gap-1.5 px-1 text-[11px] text-zinc-500"
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isSample
                        ? "bg-amber-400"
                        : saveState === "conflict"
                          ? "bg-orange-500"
                          : saveState === "saved"
                            ? "bg-emerald-500"
                            : saveState === "error"
                              ? "bg-red-500"
                              : "animate-pulse bg-amber-400"
                    }`}
                  />
                  {isSample
                    ? "示例数据不会保存，编辑后自动转为你自己的简历"
                    : saveState === "conflict"
                      ? "另一个标签页已修改，本页保存已暂停"
                      : saveState === "saved"
                        ? lastSavedAt
                          ? `已自动保存到本机浏览器 · 最后保存于 ${formatClock(lastSavedAt)}`
                          : "已自动保存到本机浏览器"
                        : saveState === "error"
                          ? "保存失败，请导出 JSON 备份"
                          : "保存中…"}
                </p>
              </div>

              <div
                id="resume-preview-pane"
                className={`print:block ${
                  mobilePane === "preview" ? "block" : "hidden"
                } lg:block`}
              >
                <div className="print-hide mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white p-2 shadow-[0_1px_2px_rgba(2,6,23,0.04)]">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span className="hidden text-[11px] text-zinc-500 sm:inline">
                      模板
                    </span>
                    <div
                      role="group"
                      aria-label="简历模板"
                      className="flex min-w-0 max-w-full items-center overflow-x-auto rounded-md bg-zinc-100 p-1"
                    >
                      {TEMPLATES.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setTemplate(item.id)}
                          aria-pressed={template === item.id}
                          className={`shrink-0 rounded-md px-2.5 py-1.5 text-[12px] font-medium transition-colors sm:px-3 ${
                            template === item.id
                              ? "bg-white text-zinc-900 shadow-sm ring-1 ring-zinc-200/70"
                              : "text-zinc-500 hover:text-zinc-900"
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                    <ThemePicker
                      accent={resume.theme.accent}
                      onChange={handleAccent}
                    />
                    <FontPicker font={resume.font} onChange={handleFont} />
                    <LanguagePicker
                      language={resume.language}
                      onChange={handleLanguage}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPageNumbers((value) => !value)}
                      aria-pressed={showPageNumbers}
                      title={
                        showPageNumbers
                          ? "打印时显示页码，点击关闭"
                          : "打印时不显示页码，点击开启"
                      }
                      className={`rounded-md border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors ${
                        showPageNumbers
                          ? "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-400"
                          : "border-zinc-200 bg-transparent text-zinc-500 hover:text-zinc-600"
                      }`}
                    >
                      页码 {showPageNumbers ? "开" : "关"}
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      data-qa="fit-open"
                      onClick={() => setFitOpen(true)}
                      title="查看页数，隐藏可选板块压缩到一页"
                    >
                      一页适配
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      data-qa="ats-export"
                      onClick={() => setAtsOpen(true)}
                      title="导出 ATS 纯文本 / Markdown，并检查 JD 关键词覆盖"
                    >
                      ATS 文本
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleLoadSample}
                    >
                      载入示例
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      data-qa="load-demo"
                      onClick={() => handleLoadDemo()}
                      title="载入「小林」的简历 + 6 个目标岗位，用于演示全链路"
                    >
                      演示场景
                    </Button>
                    <Button variant="ghost" size="sm" onClick={handleClear}>
                      清空
                    </Button>
                  </div>
                </div>

                <div className="resume-scroll rounded-xl border border-zinc-200 bg-zinc-100 p-4 lg:sticky lg:top-[88px] lg:max-h-[calc(100vh-112px)] lg:overflow-auto">
                  <ResumePreview
                    resume={previewResume}
                    template={template}
                    onPageCountChange={setPreviewPages}
                  />
                </div>
              </div>
            </div>
          </>
        ) : tab === "jobs" ? (
          <JobsPanel
            resume={resume}
            resumeTitle={documents.currentTitle}
            onGoEdit={() => setTab("edit")}
            onAddSkill={handleAddSkill}
            onOpenAiWriter={handleOpenAiWriter}
            onCapturedJobs={onCapturedJobs}
            onChange={updateResume}
          />
        ) : (
          <AgentWorkbench
            resume={resume}
            onChange={updateResume}
            onGoJobs={() => setTab("jobs")}
            onLoadDemo={() => handleLoadDemo({ stay: true })}
          />
        )}
      </main>

      <footer className="print-hide mx-auto w-full max-w-[1500px] px-4 pb-8 lg:px-6">
        <div className="flex flex-col gap-1.5 border-t border-zinc-200/70 pt-4 text-[11px] text-zinc-500 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-[12px] font-semibold tracking-tight text-zinc-700">
            简历工坊
            <span className="ml-2 font-sans text-[9.5px] tracking-[0.16em] text-zinc-400">
              RESUME WORKSHOP
            </span>
          </span>
          <span>数据仅保存在本机浏览器 · 导出 JSON 可备份或迁移 · 求职推荐基于本地岗位画像</span>
        </div>
      </footer>

      {capturedJobs.length > 0 ? (
        <JobCaptureDialog
          key={capturedJobs.map((job) => capturedJobKey(job)).join("|")}
          jobs={capturedJobs}
          resume={resume}
          resumeTitle={documents.currentTitle}
          onClose={onCapturedHandled}
          onImported={(count) => {
            setNotice({
              type: "ok",
              message: `已加入待投清单：${count} 个岗位`,
            });
            onCapturedHandled();
          }}
        />
      ) : null}

      {atsOpen ? (
        <AtsExportDialog
          onClose={() => setAtsOpen(false)}
          title={documents.currentTitle}
          resume={resume}
        />
      ) : null}

      {fitOpen ? (
        <OnePageFitDialog
          resume={resume}
          pageCount={previewPages}
          template={template}
          onHiddenChange={handleFitHiddenChange}
          onTemplateChange={setTemplate}
          onClose={() => setFitOpen(false)}
        />
      ) : null}

      {notice ? (
        <div
          role="status"
          className={`print-hide fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full border border-white/10 px-4 py-2 text-[12px] text-white shadow-xl motion-safe:animate-[fade-in_160ms_ease-out] ${
            notice.type === "error" ? "bg-red-600" : "bg-zinc-900"
          }`}
        >
          {notice.message}
        </div>
      ) : null}
    </div>
  );
}
