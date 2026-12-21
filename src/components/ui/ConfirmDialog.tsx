"use client";

import { useCallback, useRef, useState } from "react";
import { Button } from "./Button";
import { Dialog } from "./Dialog";

export type ConfirmOptions = {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
};

/**
 * 统一确认弹窗：替换原生 window.confirm，沿用 Dialog 的焦点陷阱、滚动锁、
 * Escape / 遮罩关闭与关闭后焦点归还。`confirm()` 返回 Promise<boolean>。
 */
export function useConfirm() {
  const [request, setRequest] = useState<ConfirmOptions | null>(null);
  const resolverRef = useRef<((ok: boolean) => void) | null>(null);

  const confirm = useCallback((options: ConfirmOptions) => {
    // 理论上同一时刻只会有一个确认框；旧请求若还在等待，按取消处理。
    resolverRef.current?.(false);
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
      setRequest(options);
    });
  }, []);

  const settle = (ok: boolean) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setRequest(null);
    resolve?.(ok);
  };

  const confirmDialog = request ? (
    <Dialog
      title={request.title}
      size="sm"
      dataQa="confirm-dialog"
      closeDataQa="confirm-close"
      onClose={() => settle(false)}
      footer={
        <div className="flex justify-end gap-2">
          <Button
            variant="ghost"
            size="sm"
            data-qa="confirm-cancel"
            onClick={() => settle(false)}
          >
            {request.cancelLabel ?? "取消"}
          </Button>
          <Button
            variant={request.danger ? "danger" : "primary"}
            size="sm"
            data-qa="confirm-ok"
            onClick={() => settle(true)}
          >
            {request.confirmLabel ?? "确定"}
          </Button>
        </div>
      }
    >
      <p className="whitespace-pre-wrap text-[12.5px] leading-6 text-zinc-600">
        {request.message}
      </p>
    </Dialog>
  ) : null;

  return { confirm, confirmDialog };
}

export type PromptOptions = {
  title: string;
  label?: string;
  defaultValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  maxLength?: number;
};

/**
 * 统一输入弹窗：替换原生 window.prompt，返回用户输入的原始字符串；
 * 取消 / Escape / 点击遮罩返回 null。空值校验由调用方决定。
 */
export function usePrompt() {
  const [request, setRequest] = useState<PromptOptions | null>(null);
  const [value, setValue] = useState("");
  const resolverRef = useRef<((value: string | null) => void) | null>(null);

  const prompt = useCallback((options: PromptOptions) => {
    resolverRef.current?.(null);
    setValue(options.defaultValue ?? "");
    return new Promise<string | null>((resolve) => {
      resolverRef.current = resolve;
      setRequest(options);
    });
  }, []);

  const settle = (result: string | null) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    setRequest(null);
    resolve?.(result);
  };

  const promptDialog = request ? (
    <Dialog
      title={request.title}
      size="sm"
      dataQa="prompt-dialog"
      closeDataQa="prompt-close"
      onClose={() => settle(null)}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          settle(value);
        }}
      >
        <label className="block text-[12px] text-zinc-600">
          {request.label ?? "名称"}
          <input
            autoFocus
            value={value}
            onChange={(event) => setValue(event.target.value)}
            maxLength={request.maxLength ?? 80}
            placeholder={request.placeholder}
            data-qa="prompt-input"
            className="mt-1 w-full rounded-lg border border-zinc-200 px-2.5 py-1.5 text-[13px] text-zinc-900 outline-none focus:border-green-600"
          />
        </label>
        <div className="mt-3 flex justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-qa="prompt-cancel"
            onClick={() => settle(null)}
          >
            取消
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            data-qa="prompt-ok"
          >
            {request.confirmLabel ?? "确定"}
          </Button>
        </div>
      </form>
    </Dialog>
  ) : null;

  return { prompt, promptDialog };
}
