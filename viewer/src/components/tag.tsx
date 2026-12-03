import { type ReactNode } from "react"

import { cn } from "cn"

/** 一个小标签。默认铺灰底（模型、编号这种值）；outline 是描边的小字（一行前面标它是哪一类）。 */
export function Tag({
  outline = false,
  mono = false,
  className,
  children,
}: {
  outline?: boolean
  /** 编号、id 用等宽字 */
  mono?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <span
      className={cn(
        "shrink-0",
        outline
          ? "mt-px rounded border px-1 text-[11px] leading-4 text-muted-foreground"
          : "rounded-md bg-muted px-1.5 py-0.5 text-xs font-normal",
        mono && "font-mono",
        className
      )}
    >
      {children}
    </span>
  )
}
