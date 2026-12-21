import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PAGE_NUMBERS_KEY,
  TEMPLATE_KEY,
  tabFromHash,
  usePageNumbers,
  useStoredTemplate,
  useTransientNotice,
  useWorkspaceTab,
} from "../useWorkspacePreferences";

function dispatchStorage(key: string, newValue: string | null) {
  window.dispatchEvent(new StorageEvent("storage", { key, newValue }));
}

describe("tabFromHash", () => {
  it("按 hash 前缀识别标签页，默认编辑页", () => {
    expect(tabFromHash("#jobs")).toBe("jobs");
    expect(tabFromHash("#jobs?capture=abc")).toBe("jobs");
    expect(tabFromHash("#agent")).toBe("agent");
    expect(tabFromHash("")).toBe("edit");
    expect(tabFromHash("#other")).toBe("edit");
  });
});

describe("useWorkspaceTab", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("初始值来自 hash，切换时写回 URL，并响应外部 hashchange", () => {
    window.history.replaceState(null, "", "/#jobs");
    const { result } = renderHook(() => useWorkspaceTab());
    expect(result.current[0]).toBe("jobs");

    act(() => result.current[1]("agent"));
    expect(window.location.hash).toBe("#agent");
    expect(result.current[0]).toBe("agent");

    act(() => {
      window.history.replaceState(null, "", "/#jobs");
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    expect(result.current[0]).toBe("jobs");
  });
});

describe("useStoredTemplate", () => {
  beforeEach(() => {
    localStorage.clear();
    window.localStorage.removeItem(TEMPLATE_KEY);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it("读取、保存模板，并在未修改时跟随其他标签页切换", () => {
    const { result, rerender } = renderHook(
      ({ dirty }) => useStoredTemplate(dirty),
      { initialProps: { dirty: false } },
    );
    expect(result.current[0]).toBe("modern");

    act(() => result.current[1]("classic"));
    expect(localStorage.getItem(TEMPLATE_KEY)).toBe("classic");

    act(() => dispatchStorage(TEMPLATE_KEY, "card"));
    expect(result.current[0]).toBe("card");

    // 有未保存修改时不跟随，避免预览突然换版
    rerender({ dirty: true });
    act(() => dispatchStorage(TEMPLATE_KEY, "minimal"));
    expect(result.current[0]).toBe("card");

    // 非法值忽略
    rerender({ dirty: false });
    act(() => dispatchStorage(TEMPLATE_KEY, "unknown"));
    expect(result.current[0]).toBe("card");
  });

  it("存储里已有合法模板时作为初始值", () => {
    localStorage.setItem(TEMPLATE_KEY, "academic");
    const { result } = renderHook(() => useStoredTemplate(false));
    expect(result.current[0]).toBe("academic");
  });
});

describe("usePageNumbers", () => {
  beforeEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.pageNumbers;
  });

  it("默认开启，关闭后写入 dataset 与 localStorage", () => {
    const { result } = renderHook(() => usePageNumbers());
    expect(result.current[0]).toBe(true);
    expect(document.documentElement.dataset.pageNumbers).toBe("on");

    act(() => result.current[1](false));
    expect(document.documentElement.dataset.pageNumbers).toBe("off");
    expect(localStorage.getItem(PAGE_NUMBERS_KEY)).toBe("off");
  });

  it("读取已保存的关闭状态", () => {
    localStorage.setItem(PAGE_NUMBERS_KEY, "off");
    const { result } = renderHook(() => usePageNumbers());
    expect(result.current[0]).toBe(false);
  });
});

describe("useTransientNotice", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("提示在超时后自动消失", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useTransientNotice(1000));
    expect(result.current[0]).toBeNull();

    act(() => result.current[1]({ type: "ok", message: "已保存" }));
    expect(result.current[0]).toEqual({ type: "ok", message: "已保存" });

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current[0]).toBeNull();
  });
});
