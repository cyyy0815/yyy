import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { useConfirm, usePrompt } from "../ConfirmDialog";

function ConfirmHarness() {
  const { confirm, confirmDialog } = useConfirm();
  return (
    <div>
      <button
        type="button"
        onClick={async () => {
          const ok = await confirm({
            title: "删除记录",
            message: "确定删除吗？",
            confirmLabel: "删除",
            danger: true,
          });
          document.getElementById("result")!.textContent = String(ok);
        }}
      >
        询问
      </button>
      <output id="result" />
      {confirmDialog}
    </div>
  );
}

function PromptHarness() {
  const { prompt, promptDialog } = usePrompt();
  return (
    <div>
      <button
        type="button"
        onClick={async () => {
          const value = await prompt({
            title: "重命名简历",
            label: "简历名称",
            defaultValue: "原名称",
            confirmLabel: "重命名",
          });
          document.getElementById("prompt-result")!.textContent =
            value === null ? "null" : value;
        }}
      >
        输入
      </button>
      <output id="prompt-result" />
      {promptDialog}
    </div>
  );
}

describe("useConfirm", () => {
  it("确认返回 true 并关闭弹窗", async () => {
    const user = userEvent.setup();
    render(<ConfirmHarness />);

    await user.click(screen.getByRole("button", { name: "询问" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("删除记录");
    expect(dialog).toHaveTextContent("确定删除吗？");

    await user.click(screen.getByRole("button", { name: "删除" }));
    await waitFor(() =>
      expect(document.getElementById("result")?.textContent).toBe("true"),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("取消与 Escape 都返回 false", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<ConfirmHarness />);

    await user.click(screen.getByRole("button", { name: "询问" }));
    await user.click(await screen.findByRole("button", { name: "取消" }));
    await waitFor(() =>
      expect(document.getElementById("result")?.textContent).toBe("false"),
    );

    await user.click(screen.getByRole("button", { name: "询问" }));
    await screen.findByRole("dialog");
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(document.getElementById("result")?.textContent).toBe("false"),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    unmount();
  });
});

describe("usePrompt", () => {
  it("预填默认值，提交返回输入内容", async () => {
    const user = userEvent.setup();
    render(<PromptHarness />);

    await user.click(screen.getByRole("button", { name: "输入" }));
    const input = await screen.findByLabelText(/简历名称/);
    expect(input).toHaveValue("原名称");

    await user.clear(input);
    await user.type(input, "新简历");
    await user.click(screen.getByRole("button", { name: "重命名" }));

    await waitFor(() =>
      expect(document.getElementById("prompt-result")?.textContent).toBe(
        "新简历",
      ),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("取消返回 null", async () => {
    const user = userEvent.setup();
    render(<PromptHarness />);

    await user.click(screen.getByRole("button", { name: "输入" }));
    await screen.findByRole("dialog");
    await user.click(screen.getByRole("button", { name: "取消" }));

    await waitFor(() =>
      expect(document.getElementById("prompt-result")?.textContent).toBe(
        "null",
      ),
    );
  });
});
