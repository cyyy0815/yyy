import { describe, expect, it } from "vitest";
import { buildBookmarklet } from "../bookmarklet";

describe("buildBookmarklet", () => {
  it("生成可直接拖到书签栏的 javascript: 链接", () => {
    const code = buildBookmarklet("https://yyy-sandy.vercel.app/");
    expect(code.startsWith("javascript:")).toBe(true);
    expect(code).toContain('"https://yyy-sandy.vercel.app"');
    expect(code).toContain("clipboard");
    expect(code).toContain("粘贴采集结果");
    expect(code).not.toContain("window.open");
    expect(code).not.toContain("\n");
  });

  it("保留 localhost 协议与端口", () => {
    const code = buildBookmarklet("http://localhost:3000");
    expect(code).toContain('"http://localhost:3000"');
  });

  it("压缩成单行后仍可作为脚本解析（注释不会吞掉后续代码）", () => {
    const code = buildBookmarklet("http://localhost:3000");
    expect(() => new Function(code.replace(/^javascript:/, ""))).not.toThrow();
  });

  it("采集链接时优先取职位详情页而不是公司主页", () => {
    const code = buildBookmarklet("http://localhost:3000");
    expect(code).toContain("detailPaths[host]");
    expect(code).toContain("if (!fallback) fallback = url.href");
  });
});
