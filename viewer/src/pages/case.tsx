/** 一个案子的页面：顶上选案子、选第几场；下面三栏并排，对话、情节、设定，各滚各的。每一块旁边的“提示词”点开这一步发给模型的和它交回的。 */
import { Check, ChevronDown } from "lucide-react"
import { useCallback, useMemo, useRef, useState } from "react"

import { Notice, Page, Problem } from "@/components/page"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useCase } from "@/lib/api"
import type { Route } from "@/lib/route"
import { DialogueColumn, type Reading } from "@/pages/dialogue"
import { PromptSheet, type Opened } from "@/pages/prompt"
import { SettingColumn } from "@/pages/setting"
import { StoryColumn } from "@/pages/story"
import { STEP_LABELS, type CaseStatus } from "@api"
import { cn } from "cn"

/** 列表里一个案子后面的一小句：几场，或者做到哪了 */
function progress(c: CaseStatus) {
  if (c.state === "done") return `${c.sessions.length} 场`
  if (c.state === "bad-notes") return "案例说明读不懂"
  if (c.state === "no-notes") return "没有案例说明"
  return c.done ? `做到 ${c.done}/${c.total}` : "还没生成"
}

/** 下一次调用的名字（setting、story-第2场）写成人话 */
function nextText(next: string) {
  const [step, where] = next.split("-")
  const label = STEP_LABELS[step] ?? step
  return where ? `${where}的${label}` : label
}

/** 窄屏上三栏放不下，一次只看一栏 */
const PANES = ["对话", "情节", "设定"] as const
type Pane = (typeof PANES)[number]

export function CasePage({
  cases,
  name,
  sid,
  go,
}: {
  cases: CaseStatus[]
  name: string | undefined
  sid: number | undefined
  go: (route: Route) => void
}) {
  const { data, error } = useCase(name)
  const [opened, setOpened] = useState<Opened | null>(null)
  const [pane, setPane] = useState<Pane>("对话")
  const [reading, setReading] = useState<Reading>({ active: null, visible: [] })
  const turnsBox = useRef<HTMLDivElement>(null)

  const people = useMemo(
    () => new Map((data?.people ?? []).map((p) => [p.id, p])),
    [data]
  )
  const session = data?.sessions.find((s) => s.id === sid) ?? data?.sessions[0]

  // 量出来的和上一次一样就不换，免得滚一下三栏都重画
  const onReading = useCallback((next: Reading) => {
    setReading((was) =>
      was.active === next.active && was.visible.join() === next.visible.join()
        ? was
        : next
    )
  }, [])

  /** 对话那一栏滚到某一段的开头 */
  const jump = (segment: number) => {
    setPane("对话")
    turnsBox.current
      ?.querySelector<HTMLElement>(`[data-segment="${segment}"]`)
      ?.scrollIntoView({ block: "start", behavior: "smooth" })
  }

  const status = data?.status
  const shown = (which: Pane) => (pane === which ? "flex" : "hidden lg:flex")

  return (
    <Page
      header={
        <>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="outline"
                  size="sm"
                  className="w-64 justify-between font-normal"
                />
              }
            >
              <span className="truncate">{name ?? "选一个案子"}</span>
              <ChevronDown className="text-muted-foreground" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-80">
              {cases.map((c) => (
                <DropdownMenuItem
                  key={c.case}
                  onClick={() => go({ name: c.case })}
                >
                  <Check
                    className={c.case === name ? "text-primary" : "invisible"}
                  />
                  <span className="truncate">{c.case}</span>
                  <span
                    className={cn(
                      "ml-auto shrink-0 text-xs tabular-nums",
                      c.state.endsWith("notes")
                        ? "text-destructive"
                        : "text-muted-foreground"
                    )}
                  >
                    {progress(c)}
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          {data && data.sessions.length > 0 && session && (
            <Tabs
              value={String(session.id)}
              onValueChange={(v) => go({ name, sid: Number(v) })}
            >
              <TabsList>
                {data.sessions.map((s) => (
                  <TabsTrigger key={s.id} value={String(s.id)} className="px-3">
                    第 {s.id} 场
                    <span className="text-xs font-normal text-muted-foreground">
                      {s.type}
                    </span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          )}
          {status?.state === "running" && status.done > 0 && (
            <p className="text-xs text-muted-foreground tabular-nums">
              还在生成，做到 {status.done}/{status.total} 步
              {status.next && `，下一步是${nextText(status.next)}`}
              ，页面跟着更新
            </p>
          )}
          {/* 窄屏上选看哪一栏 */}
          {session && (
            <Tabs
              value={pane}
              onValueChange={(v) => setPane(v as Pane)}
              className="lg:hidden"
            >
              <TabsList>
                {PANES.map((p) => (
                  <TabsTrigger key={p} value={p} className="px-3">
                    {p}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          )}
        </>
      }
    >
      {error ? (
        <Problem error={error} />
      ) : !name ? (
        <Notice>这个目录下面还没有案子。</Notice>
      ) : !data ? (
        <Notice>读取中……</Notice>
      ) : (
        <>
          {status?.error && (
            <p className="border-b bg-destructive/5 px-4 py-2 text-sm text-destructive">
              案例说明读不懂：{status.error}
            </p>
          )}
          {session ? (
            <div className="grid min-h-0 flex-1 grid-cols-1 bg-canvas lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,0.9fr)]">
              <DialogueColumn
                // 换了一场，对话从头看
                key={session.id}
                session={session}
                people={people}
                reading={reading}
                onReading={onReading}
                scroller={turnsBox}
                onJump={jump}
                onOpen={setOpened}
                className={shown("对话")}
              />
              <StoryColumn
                key={`story-${session.id}`}
                session={session}
                reading={reading}
                onJump={jump}
                onOpen={setOpened}
                className={shown("情节")}
              />
              <SettingColumn
                data={data}
                session={session}
                onOpen={setOpened}
                className={shown("设定")}
              />
            </div>
          ) : (
            // 只有案例说明、还没有设定：没有场，只看得到设定那一栏
            <div className="grid min-h-0 flex-1 grid-cols-1 bg-canvas lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1.9fr)]">
              <div className="hidden border-r lg:block">
                <Notice>
                  这个案子只有案例说明，还没有设定和对话。在仓库根目录运行{" "}
                  <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">
                    npm run gen -- run {status?.folder}
                  </code>{" "}
                  生成。
                </Notice>
              </div>
              <SettingColumn
                data={data}
                session={undefined}
                onOpen={setOpened}
              />
            </div>
          )}
        </>
      )}
      <PromptSheet
        opened={opened}
        people={people}
        onClose={() => setOpened(null)}
      />
    </Page>
  )
}
