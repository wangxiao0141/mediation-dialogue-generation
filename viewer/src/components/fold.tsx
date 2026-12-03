/** 点标题能收起来的一块。plain 是一小行标题；card 是一张卡片，标题后面可以带字数。 */
import { ChevronRight } from "lucide-react"
import { type ReactNode } from "react"

import { cn } from "cn"

export function Fold({
  title,
  count,
  open = false,
  card = false,
  className,
  children,
}: {
  title: ReactNode
  /** 这一块有多少字 */
  count?: number
  open?: boolean
  card?: boolean
  /** 里面那一层的排法 */
  className?: string
  children: ReactNode
}) {
  return (
    <details
      open={open}
      className={cn("group/fold shrink-0", card && "rounded-xl border bg-card")}
    >
      <summary
        className={cn(
          "flex cursor-pointer list-none items-center select-none [&::-webkit-details-marker]:hidden",
          card
            ? "gap-2 px-4 py-2.5 text-sm font-semibold"
            : "gap-1 py-1 text-xs text-muted-foreground hover:text-foreground"
        )}
      >
        <ChevronRight
          className={cn(
            "text-muted-foreground transition-transform group-open/fold:rotate-90",
            card ? "size-4" : "size-3.5"
          )}
        />
        {title}
        {count !== undefined && <Count n={count} />}
      </summary>
      <div className={cn(card ? "border-t px-5 py-3" : "pt-1", className)}>
        {children}
      </div>
    </details>
  )
}

/** 字数：发给模型的这一块有多少字 */
export function Count({ n }: { n: number }) {
  return (
    <span className="text-[11px] font-normal text-muted-foreground tabular-nums">
      {n}字
    </span>
  )
}
