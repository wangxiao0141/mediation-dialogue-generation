/** 情节那一栏：这一场的前情、梗概，和照梗概展开的回合。回合照写对话时分的段排，对话滚到哪一段，哪一段就标出来；点一段，对话滚过去。 */
import { useEffect, useRef } from "react"

import { Column } from "@/components/column"
import { Fold } from "@/components/fold"
import { Notice } from "@/components/page"
import { roundsText, segmented, type Reading } from "@/pages/dialogue"
import { PromptButton, type Opened } from "@/pages/prompt"
import type { SessionView } from "@api"
import { cn } from "cn"

export function StoryColumn({
  session,
  reading,
  onJump,
  onOpen,
  className,
}: {
  session: SessionView
  reading: Reading
  onJump: (segment: number) => void
  onOpen: (opened: Opened) => void
  className?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const known = segmented(session)
  // 没分段（还没写对话、对不上是哪一段写的）就整场的回合排成一块
  const groups = session.segments.length
    ? session.segments.map((seg) => ({ n: seg.n, rounds: seg.rounds }))
    : [{ n: 0, rounds: [1, session.story.length] as [number, number] }]

  // 对话滚到另一段了：这一栏把那一段滚到看得见的地方
  useEffect(() => {
    if (reading.active === null) return
    box.current
      ?.querySelector<HTMLElement>(`[data-rounds="${reading.active}"]`)
      ?.scrollIntoView({ block: "nearest", behavior: "smooth" })
  }, [reading.active])

  return (
    <Column
      title="情节"
      note={
        session.story.length > 0 &&
        `${session.story.length} 个回合 · 定的是谈 ${session.minutes} 分钟`
      }
      action={
        <PromptButton
          runs={session.story_runs}
          onOpen={(runs) =>
            onOpen({ title: `情节 · 第 ${session.id} 场`, runs })
          }
        />
      }
      scroller={box}
      className={className}
    >
      {session.background && (
        <Fold card open title="前情">
          <p className="text-sm leading-relaxed">{session.background}</p>
        </Fold>
      )}
      {session.outline && (
        <Fold card open title="梗概">
          <p className="text-sm leading-relaxed">{session.outline}</p>
        </Fold>
      )}
      {session.story.length === 0 ? (
        <Notice>这一场还没写情节。</Notice>
      ) : (
        groups.map((group) => {
          const active = known && reading.active === group.n
          const rounds = session.story.slice(
            group.rounds[0] - 1,
            group.rounds[1]
          )
          return (
            <button
              key={group.n}
              type="button"
              data-rounds={group.n}
              disabled={!known}
              onClick={() => onJump(group.n)}
              title={known ? "对话滚到这一段" : undefined}
              className={cn(
                "shrink-0 rounded-xl border bg-card px-4 py-3 text-left transition-colors",
                known && "cursor-pointer hover:border-foreground/30",
                active && "border-primary ring-1 ring-primary"
              )}
            >
              {group.n > 0 && (
                <div className="mb-1.5 flex items-baseline gap-2 text-xs text-muted-foreground">
                  <span
                    className={cn(
                      "font-medium",
                      active ? "text-primary" : "text-foreground"
                    )}
                  >
                    第 {group.n} 段
                  </span>
                  <span className="tabular-nums">
                    {roundsText(group.rounds)}
                  </span>
                </div>
              )}
              <ol className="flex flex-col gap-1.5">
                {rounds.map((text, i) => (
                  <li
                    key={i}
                    className="grid grid-cols-[1.5rem_minmax(0,1fr)] text-sm leading-relaxed"
                  >
                    <span className="font-mono text-xs leading-[1.6rem] text-muted-foreground tabular-nums">
                      {group.rounds[0] + i}
                    </span>
                    <span>{text}</span>
                  </li>
                ))}
              </ol>
            </button>
          )
        })
      )}
    </Column>
  )
}
