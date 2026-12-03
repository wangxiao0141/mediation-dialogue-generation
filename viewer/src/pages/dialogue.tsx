/** 对话那一栏：一场的每一句话，按写的时候分的段排着，段头写着这一段写的是哪几个回合、能点开这一段的提示词；
 * 右边贴一条刻度条，一个回合一根，停上去看这个回合讲什么，点一下滚到写它的那一段。 */
import { useEffect, useMemo, type RefObject } from "react"

import { Column } from "@/components/column"
import {
  ConversationMap,
  type ConversationMapEntry,
} from "@/components/conversation-map"
import { Notice } from "@/components/page"
import { TurnBubble } from "@/components/turn"
import { clockText } from "@/lib/time"
import { PromptButton, type Opened } from "@/pages/prompt"
import type { PersonView, SegmentView, SessionView } from "@api"

/** 对话滚到哪了：最上面那一段是 active，屏幕上看得到的几段是 visible（都是段的编号）。没分段时是空的 */
export interface Reading {
  active: number | null
  visible: number[]
}

/** 这一场的对话知不知道哪几句是哪一段写的 */
export const segmented = (session: SessionView) =>
  session.segments.length > 0 && session.segments.every((seg) => seg.turns)

/** 一个回合是哪一段写的 */
const segmentOf = (session: SessionView, round: number) =>
  session.segments.find(
    (seg) => round >= seg.rounds[0] && round <= seg.rounds[1]
  )

export const roundsText = ([from, to]: [number, number]) =>
  from === to ? `回合 ${from}` : `回合 ${from}–${to}`

export function DialogueColumn({
  session,
  people,
  reading,
  onReading,
  scroller,
  onJump,
  onOpen,
  className,
}: {
  session: SessionView
  people: Map<number, PersonView>
  reading: Reading
  onReading: (reading: Reading) => void
  /** 这一栏滚动的那一层，跳到某一段时别的栏也要用 */
  scroller: RefObject<HTMLDivElement | null>
  /** 滚到某一段 */
  onJump: (segment: number) => void
  onOpen: (opened: Opened) => void
  className?: string
}) {
  const known = segmented(session)
  const blocks: { seg: SegmentView | null; from: number; to: number }[] = known
    ? session.segments.map((seg) => ({
        seg,
        from: seg.turns![0],
        to: seg.turns![1],
      }))
    : [{ seg: null, from: 1, to: session.turns.length }]

  // 滚的时候量一下：看得到哪几段，最上面是哪一段
  useEffect(() => {
    const box = scroller.current
    if (!box || !known) return
    let frame = 0
    const measure = () => {
      const view = box.getBoundingClientRect()
      const line = view.top + 72
      const visible: number[] = []
      let active: number | null = null
      for (const el of box.querySelectorAll<HTMLElement>("[data-segment]")) {
        const r = el.getBoundingClientRect()
        if (r.bottom < view.top || r.top > view.bottom) continue
        const n = Number(el.dataset.segment)
        visible.push(n)
        if (active === null || r.top <= line) active = n
      }
      onReading({ active, visible })
    }
    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }
    measure()
    box.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      box.removeEventListener("scroll", onScroll)
      cancelAnimationFrame(frame)
    }
    // 换了一场、对话多了几句，段的位置就变了
  }, [scroller, known, session.id, session.turns.length, onReading])

  /** 刻度条：这一场的全部回合，一个回合一根，按段分组 */
  const entries = useMemo(
    (): ConversationMapEntry[] =>
      session.story.map((text, i) => {
        const seg = segmentOf(session, i + 1)
        return {
          id: String(i + 1),
          title: text,
          meta: `回合 ${i + 1}${seg ? ` · 第 ${seg.n} 段写的` : ""}`,
          group: seg ? String(seg.n) : undefined,
        }
      }),
    [session]
  )
  const roundIds = (segments: number[]) =>
    session.segments
      .filter((seg) => segments.includes(seg.n))
      .flatMap((seg) =>
        Array.from({ length: seg.rounds[1] - seg.rounds[0] + 1 }, (_, i) =>
          String(seg.rounds[0] + i)
        )
      )
  const active = session.segments.find((seg) => seg.n === reading.active)

  /** 点一根刻度：滚到写这个回合的那一段；不知道是哪一段写的，就照回合的先后估一个位置 */
  const showRound = (id: string) => {
    const round = Number(id)
    const seg = segmentOf(session, round)
    if (known && seg) return onJump(seg.n)
    const turn =
      Math.floor(((round - 1) / session.story.length) * session.turns.length) +
      1
    scroller.current
      ?.querySelector<HTMLElement>(`[data-turn="${turn}"]`)
      ?.scrollIntoView({ block: "start", behavior: "smooth" })
  }

  const minutes = session.turns.length
    ? Math.round(session.turns[session.turns.length - 1].end / 60)
    : 0

  return (
    <Column
      title="对话"
      note={
        session.turns.length > 0 &&
        `${session.turns.length} 句 · 按语速算约 ${minutes} 分钟`
      }
      scroller={scroller}
      className={className}
      // 右边的刻度条看得出滚到哪了、点一下能跳，这一栏自己的滚动条就不要了
      bodyClassName="pr-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      side={
        entries.length > 0 &&
        session.turns.length > 0 && (
          <ConversationMap
            entries={entries}
            activeId={active && String(active.rounds[0])}
            visibleIds={roundIds(reading.visible)}
            onSelect={showRound}
            className="shrink-0 py-3 pr-2"
          />
        )
      }
    >
      {session.turns.length === 0 ? (
        <Notice>这一场还没写对话。</Notice>
      ) : (
        blocks.map(({ seg, from, to }) => (
          <div
            key={seg?.n ?? 0}
            data-segment={seg?.n}
            className="flex flex-col gap-2 not-first:mt-3"
          >
            {seg && (
              // 段头：往下滚时贴在栏顶，一直看得到现在读的是哪一段。这一栏有 12 像素的内边距，贴顶要往上顶回去
              <div className="sticky -top-3 z-10 -mx-3 flex h-8 items-center gap-2 bg-canvas px-3 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">
                  第 {seg.n} 段
                </span>
                <span className="tabular-nums">{roundsText(seg.rounds)}</span>
                <span className="h-px flex-1 bg-border" />
                <PromptButton
                  runs={seg.runs}
                  onOpen={(runs) =>
                    onOpen({
                      title: `对话 · 第 ${session.id} 场第 ${seg.n} 段`,
                      runs,
                    })
                  }
                />
              </div>
            )}
            {session.turns.slice(from - 1, to).map((turn, i) => {
              const who = people.get(turn.speaker)
              return (
                <TurnBubble
                  key={from + i}
                  n={from + i}
                  name={who?.name ?? String(turn.speaker)}
                  role={who?.role ?? ""}
                  host={who?.host ?? false}
                  text={turn.text}
                  meta={clockText(turn.start)}
                />
              )
            })}
          </div>
        ))
      )}
    </Column>
  )
}
