"use client";

import { Button } from "@/components/ui/Button";
import type { useAutoApply } from "@/hooks/useAutoApply";
import type { AgentStep, AgentStepStatus } from "@/lib/agent/types";

type Props = {
  step: AgentStep;
  status: AgentStepStatus;
  /** 本次 Agent 生成的求职信是否已就绪（决定提示文案里写哪份求职信）。 */
  coverLetterReady: boolean;
  autoApply: ReturnType<typeof useAutoApply>;
};

/**
 * 自动投递步骤的界面：扩展连接状态、简历附件选择 / 生成、以及默认只填表的确认面板。
 * 状态与执行逻辑在 useAutoApply 里，这里只负责展示与把用户操作转给 hook。
 */
export function AutoApplyStepContent({
  step,
  status,
  coverLetterReady,
  autoApply,
}: Props) {
  if (status === "done") return null;

  const {
    extension,
    extensionVersion,
    attachment,
    attachmentError,
    attachmentBusy,
    applyConfirm,
    setApplyConfirm,
    applyAutoSubmit,
    setApplyAutoSubmit,
    autoApplyRunning,
    autoApplyUrl,
    onPickAttachment,
    generateResumeAttachment,
    executeAutoApply,
  } = autoApply;

  return (
    <>
      <div className="mt-2 rounded-lg border border-zinc-200 bg-zinc-50/70 px-2.5 py-2 text-[11.5px] leading-5 text-zinc-600">
        <p
          className={extension === "missing" ? "text-amber-700" : ""}
          data-qa="agent-auto-apply-extension"
        >
          {extension === "ready"
            ? `自动投递扩展已连接${
                extensionVersion ? ` v${extensionVersion}` : ""
              }；将使用${
                coverLetterReady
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
                    void onPickAttachment(event.target.files?.[0] ?? null)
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
                {attachmentBusy ? "生成中…" : "用当前简历生成 Word 附件"}
              </Button>
            </div>
            {attachment ? (
              <p className="text-zinc-500">将上传：{attachment.name}</p>
            ) : null}
          </div>
        ) : null}
        {attachmentError ? (
          <p className="mt-1 text-red-600">{attachmentError}</p>
        ) : null}
      </div>

      {applyConfirm ? (
        <div
          className="mt-2 rounded-lg border border-green-200 bg-green-50/60 px-2.5 py-2 text-[11.5px] leading-5 text-zinc-700"
          data-qa="agent-auto-apply-confirm-panel"
        >
          <p className="font-medium text-zinc-900">确认自动投递</p>
          <p className="mt-1">
            将用浏览器扩展打开这条岗位的链接，使用
            {coverLetterReady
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
              onChange={(event) => setApplyAutoSubmit(event.target.checked)}
              data-qa="agent-auto-apply-submit"
              className="mt-0.5 h-3.5 w-3.5 accent-green-700"
            />
            <span>
              填写完成后
              <b className="font-medium text-zinc-900">自动点击提交</b>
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
    </>
  );
}
