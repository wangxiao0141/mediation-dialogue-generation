/** 并排的几栏里的一栏：栏顶是标题、一小行字和这一栏的按钮，下面自己滚。 */
import { type ReactNode, type RefObject } from "react"

import { cn } from "cn"

export function Column({
  title,
  note,
  action,
  scroller,
  className,
  bodyClassName,
  side,
  children,
}: {
  title: string
  note?: ReactNode
  /** 栏头最右边的按钮（看这一栏的提示词） */
  action?: ReactNode
  scroller?: RefObject<HTMLDivElement | null>
  className?: string
  bodyClassName?: string
  /** 贴在滚动区右边、不跟着滚的东西（对话那一栏的刻度条） */
  side?: ReactNode
  children: ReactNode
}) {
  return (
    <section
      className={cn(
        "flex min-h-0 min-w-0 flex-col border-r last:border-r-0",
        className
      )}
    >
      <header className="flex h-10 shrink-0 items-center gap-x-2 border-b bg-background px-4">
        <h2 className="text-sm font-medium">{title}</h2>
        <span className="min-w-0 truncate text-xs text-subtle">{note}</span>
        {action && <span className="ml-auto shrink-0">{action}</span>}
      </header>
      <div className="flex min-h-0 flex-1">
        <div
          ref={scroller}
          className={cn(
            "flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-y-auto p-3",
            bodyClassName
          )}
        >
          {children}
        </div>
        {side}
      </div>
    </section>
  )
}
