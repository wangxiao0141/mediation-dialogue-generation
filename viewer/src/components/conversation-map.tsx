/** 一条竖的刻度条：一条记录一根刻度，从上往下排，每一根一样长；屏幕上看得到的几根深一些，
 * “现在”的那根是强调色；鼠标停上去弹出预览，点一下跳过去，上下方向键换一根。换组的地方隔一小段、写上组名（试跑页拿它分场）。
 * 骨架来自 assistant-ui 的 Conversation Map（只靠参数的那一版，https://r.assistant-ui.com/elements-conversation-map.json）：
 * 一根刻度一个按钮、共用一张预览卡片、方向键换焦点；样子照这个页面重画了，也不用它依赖的 surfaces（tw-shimmer）。 */
import { PreviewCard } from "@base-ui/react/preview-card"
import {
  Fragment,
  useCallback,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent,
} from "react"

import { cn } from "cn"

export interface ConversationMapEntry {
  id: string
  /** 预览里的正文 */
  title: string
  /** 预览里正文上面的一小行：谁、在哪 */
  meta?: string
  /** 分组：和前一根不一样时，前面隔一小段、写上它 */
  group?: string
}

const TICK = '[data-slot="conversation-map-tick"]'
const clamp = (n: number, low: number, high: number) =>
  Math.min(high, Math.max(low, n))

export function ConversationMap({
  entries,
  activeId,
  visibleIds,
  onSelect,
  edge = "right",
  className,
  onKeyDown,
  ...props
}: Omit<ComponentProps<"nav">, "children" | "onSelect"> & {
  entries: readonly ConversationMapEntry[]
  activeId?: string | undefined
  visibleIds?: readonly string[] | undefined
  onSelect?: ((id: string) => void) | undefined
  /** 刻度条贴在哪一边：刻度靠着这一边，预览卡片往另一边弹 */
  edge?: "left" | "right"
}) {
  const railRef = useRef<HTMLElement>(null)
  const [handle] = useState(() =>
    PreviewCard.createHandle<ConversationMapEntry>()
  )
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null)

  const inView = new Set(visibleIds)
  const activeIndex = entries.findIndex((entry) => entry.id === activeId)
  const tabbableIndex = clamp(
    focusedIndex ?? Math.max(0, activeIndex),
    0,
    Math.max(0, entries.length - 1)
  )

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      onKeyDown?.(event)
      if (event.defaultPrevented) return
      const ticks = railRef.current?.querySelectorAll<HTMLElement>(TICK)
      if (!ticks?.length) return
      const current = Array.prototype.indexOf.call(ticks, event.target)
      if (current === -1) return
      const next = {
        ArrowUp: current - 1,
        ArrowDown: current + 1,
        Home: 0,
        End: ticks.length - 1,
      }[event.key]
      if (next === undefined) return
      event.preventDefault()
      ticks[clamp(next, 0, ticks.length - 1)]?.focus()
    },
    [onKeyDown]
  )

  return (
    <nav
      data-slot="conversation-map"
      ref={railRef}
      aria-label="刻度条"
      onKeyDown={handleKeyDown}
      className={cn(
        "flex h-full w-7 flex-col overflow-hidden",
        edge === "right" && "items-stretch",
        className
      )}
      {...props}
    >
      {entries.map((entry, index) => {
        const current = index === activeIndex
        const onScreen = inView.has(entry.id)
        const groupStart =
          entry.group !== undefined && entry.group !== entries[index - 1]?.group
        return (
          <Fragment key={entry.id}>
            {groupStart && (
              <span
                aria-hidden
                className={cn(
                  "flex h-3 shrink-0 items-center gap-1 text-[9px] leading-none text-subtle tabular-nums",
                  edge === "right" && "flex-row-reverse",
                  index > 0 && "mt-2"
                )}
              >
                {entry.group}
                <span className="h-px flex-1 bg-foreground/10" />
              </span>
            )}
            <PreviewCard.Trigger
              handle={handle}
              payload={entry}
              delay={100}
              closeDelay={60}
              render={<button type="button" />}
              data-slot="conversation-map-tick"
              aria-label={entry.title}
              aria-current={current ? "true" : undefined}
              tabIndex={index === tabbableIndex ? 0 : -1}
              onFocus={() => setFocusedIndex(index)}
              onClick={onSelect ? () => onSelect(entry.id) : undefined}
              // 刻度少时一根 7 像素高、从上往下排，多了就按份挤
              className={cn(
                "group flex max-h-[7px] min-h-[3px] flex-1 items-center outline-none",
                edge === "right" && "justify-end"
              )}
            >
              <span
                className={cn(
                  // 每一根一样长，只靠深浅和颜色分
                  "h-0.5 w-3.5 rounded-full transition-[background-color] duration-150 ease-out motion-reduce:transition-none",
                  "group-hover:bg-foreground group-focus-visible:bg-foreground",
                  current
                    ? "bg-primary"
                    : onScreen
                      ? "bg-foreground/55"
                      : "bg-foreground/20"
                )}
              />
            </PreviewCard.Trigger>
          </Fragment>
        )
      })}

      <PreviewCard.Root handle={handle}>
        {({ payload }: { payload: ConversationMapEntry | undefined }) => (
          <PreviewCard.Portal>
            <PreviewCard.Positioner
              side={edge === "right" ? "left" : "right"}
              sideOffset={8}
              // 卡片要盖在贴顶的栏头上面
              className="isolate z-50"
            >
              <PreviewCard.Popup
                className={cn(
                  "z-50 w-72 origin-(--transform-origin) rounded-lg bg-popover px-3 py-2.5 text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-none",
                  "transition-[opacity,scale] duration-150 ease-out motion-reduce:transition-none",
                  "data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0",
                  "data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0"
                )}
              >
                {payload?.meta && (
                  <p className="mb-1 text-[11px] leading-4 text-muted-foreground tabular-nums">
                    {payload.meta}
                  </p>
                )}
                <p className="line-clamp-4 text-[13px] leading-relaxed">
                  {payload?.title}
                </p>
              </PreviewCard.Popup>
            </PreviewCard.Positioner>
          </PreviewCard.Portal>
        )}
      </PreviewCard.Root>
    </nav>
  )
}
