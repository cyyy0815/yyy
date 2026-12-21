import type { ReactNode } from "react";

export function SectionCard({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-[0_1px_2px_rgba(2,6,23,0.04)] transition-[border-color,box-shadow] duration-200 focus-within:border-zinc-300 focus-within:shadow-[0_10px_28px_-20px_rgba(2,6,23,0.25)]">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-[14px] font-semibold tracking-tight text-zinc-900">
            <span
              aria-hidden="true"
              className="h-3.5 w-[3px] shrink-0 rounded-full bg-green-600"
            />
            {title}
          </h2>
          {description ? (
            <p className="mt-0.5 text-[12px] leading-5 text-zinc-500">{description}</p>
          ) : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
