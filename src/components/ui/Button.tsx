import type { ComponentProps } from "react";

type Variant = "primary" | "soft" | "outline" | "ghost" | "danger" | "active";
type Size = "sm" | "md";

const variants: Record<Variant, string> = {
  primary:
    "bg-green-700 text-white shadow-[0_1px_2px_rgba(21,128,61,0.28)] hover:bg-green-800 disabled:opacity-50",
  soft: "bg-green-50 text-green-700 ring-1 ring-inset ring-green-600/15 hover:bg-green-100",
  outline:
    "border border-zinc-300 bg-white text-zinc-700 shadow-[0_1px_2px_rgba(2,6,23,0.04)] hover:bg-zinc-50 hover:text-zinc-900",
  ghost: "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900",
  danger: "text-red-600 hover:bg-red-50",
  active:
    "bg-green-50 text-green-700 ring-1 ring-inset ring-green-600/20 hover:bg-green-100",
};

const sizes: Record<Size, string> = {
  // 手机上给手指留出足够的点击高度（≥40px），桌面端保持紧凑的工具栏密度。
  sm: "h-10 min-w-10 px-3 text-[12px] gap-1.5 rounded-md sm:h-8 sm:min-w-0",
  md: "h-11 min-w-11 px-3.5 text-[13px] gap-2 rounded-md sm:h-9 sm:min-w-0",
};

export function Button({
  variant = "outline",
  size = "md",
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center font-medium transition-colors active:scale-[0.98] disabled:pointer-events-none ${variants[variant]} ${sizes[size]} ${className}`}
    />
  );
}
