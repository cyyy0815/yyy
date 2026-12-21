import {
  cloneElement,
  Fragment,
  isValidElement,
  useId,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react";

const inputBase =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-[13px] text-zinc-900 shadow-[0_1px_2px_rgba(2,6,23,0.04)] transition-colors placeholder:text-zinc-400 hover:border-zinc-400 focus:border-green-600 focus:outline-none focus:ring-4 focus:ring-green-600/10 aria-invalid:border-red-500 aria-invalid:focus:ring-red-500/10";

export function Field({
  label,
  hint,
  error,
  children,
  className = "",
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  const errorId = useId();
  // 把错误关联到具体控件；Fragment / 多控件容器不强行注入，避免 React 警告。
  const control =
    error &&
    isValidElement(children) &&
    children.type !== Fragment
      ? cloneElement(children as ReactElement<Record<string, unknown>>, {
          "aria-invalid": true,
          "aria-describedby": errorId,
        })
      : children;

  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-[12px] font-medium text-zinc-700">{label}</span>
        {hint ? <span className="text-[11px] text-zinc-500">{hint}</span> : null}
      </span>
      {control}
      {error ? (
        <span
          id={errorId}
          role="alert"
          className="mt-1 block text-[11px] leading-4 text-red-600"
        >
          {error}
        </span>
      ) : null}
    </label>
  );
}

export function TextInput({ className = "", ...props }: ComponentProps<"input">) {
  return <input {...props} className={`${inputBase} ${className}`} />;
}

export function TextArea({ className = "", ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      {...props}
      className={`${inputBase} min-h-[88px] resize-y leading-relaxed ${className}`}
    />
  );
}

export function Select({ className = "", ...props }: ComponentProps<"select">) {
  return <select {...props} className={`${inputBase} cursor-pointer ${className}`} />;
}
