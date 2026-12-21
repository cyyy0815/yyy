"use client";

import { Button } from "@/components/ui/Button";
import type { ResumeDocumentOption } from "@/hooks/useResumeDocuments";

type Props = {
  documents: ResumeDocumentOption[];
  activeId: string;
  canDelete: boolean;
  onSwitch: (id: string) => void;
  onCreate: () => void;
  onDuplicate: () => void;
  onRename: () => void;
  onDelete: () => void;
  onExportCurrent: () => void;
  onMergeImport: () => void;
};

export function ResumeDocumentsBar({
  documents,
  activeId,
  canDelete,
  onSwitch,
  onCreate,
  onDuplicate,
  onRename,
  onDelete,
  onExportCurrent,
  onMergeImport,
}: Props) {
  return (
    <div
      data-resume-documents="true"
      className="print-hide mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 shadow-[0_1px_2px_rgba(2,6,23,0.04)]"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="flex shrink-0 items-center gap-1.5 text-[11px] font-medium tracking-wide text-zinc-500">
          <svg
            viewBox="0 0 16 16"
            className="h-3.5 w-3.5"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M4 1.75h5l3.25 3.25v8.25A.75.75 0 0 1 11.5 14h-7.5a.75.75 0 0 1-.75-.75V2.5A.75.75 0 0 1 4 1.75Z"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <path d="M9 1.9V5h3.1" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
          </svg>
          简历
        </span>
        <select
          aria-label="切换简历"
          value={activeId}
          onChange={(event) => onSwitch(event.target.value)}
          className="h-10 min-w-0 flex-1 cursor-pointer rounded-md border border-zinc-300 bg-white px-2 text-[12px] text-zinc-900 transition-colors hover:border-zinc-400 focus:border-green-600 focus:outline-none focus:ring-4 focus:ring-green-600/10 sm:h-8 sm:max-w-[240px]"
        >
          {documents.map((document) => (
            <option key={document.id} value={document.id}>
              {document.title}
            </option>
          ))}
        </select>
        <span className="hidden shrink-0 text-[11px] text-zinc-500 sm:inline">
          共 {documents.length} 份
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        <Button variant="ghost" size="sm" onClick={onCreate}>
          新建
        </Button>
        <Button variant="ghost" size="sm" onClick={onDuplicate}>
          复制
        </Button>
        <Button variant="ghost" size="sm" onClick={onRename}>
          重命名
        </Button>
        <Button
          variant="ghost"
          size="sm"
          data-qa="export-current"
          onClick={onExportCurrent}
          title="只导出当前这份简历，便于单独分享"
        >
          导出当前
        </Button>
        <span
          aria-hidden="true"
          className="mx-0.5 hidden h-4 w-px bg-zinc-200 sm:inline-block"
        />
        <Button
          variant="ghost"
          size="sm"
          data-qa="merge-import"
          onClick={onMergeImport}
          title="从 JSON 追加简历，不覆盖现有简历"
        >
          合并导入
        </Button>
        <Button
          variant="danger"
          size="sm"
          onClick={onDelete}
          disabled={!canDelete}
          title={canDelete ? "删除当前简历" : "至少保留一份简历"}
          className="disabled:opacity-40"
        >
          删除
        </Button>
      </div>
    </div>
  );
}
