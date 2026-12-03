/** 看一步的提示词：每一块内容旁边的“提示词”按钮，和点了以后从右边拉出来的那一页（这一步发给模型的和它交回的）。 */
import { FileText } from "lucide-react"
import { useState } from "react"

import { Notice, Problem } from "@/components/page"
import { Tag } from "@/components/tag"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { useRecord } from "@/lib/api"
import { dayTime } from "@/lib/time"
import { RecordPanel } from "@/pages/record"
import { shortId, type PersonView, type Run } from "@api"

/** 点开看的是哪一步：叫什么，和这一步跑过的几次（新的在前） */
export interface Opened {
  title: string
  runs: Run[]
}

/** “提示词”按钮。这一步没有调用记录（人写的、还没跑）就不出 */
export function PromptButton({
  runs,
  onOpen,
}: {
  runs: Run[]
  onOpen: (runs: Run[]) => void
}) {
  if (runs.length === 0) return null
  return (
    <Button
      variant="ghost"
      size="xs"
      className="text-muted-foreground"
      onClick={(event) => {
        // 按钮可能放在能点的标题里（收起来的一块），点它不算点标题
        event.preventDefault()
        event.stopPropagation()
        onOpen(runs)
      }}
    >
      <FileText data-icon="inline-start" />
      提示词
    </Button>
  )
}

export function PromptSheet({
  opened,
  people,
  onClose,
}: {
  opened: Opened | null
  /** 这个案子出场的人：交回的结果里写的是编号，显示成名字 */
  people: Map<number, PersonView>
  onClose: () => void
}) {
  return (
    <Sheet open={opened !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        className="w-[min(94vw,1500px)]! max-w-none! gap-0"
      >
        {opened && (
          <Runs key={opened.runs[0]?.id} opened={opened} people={people} />
        )}
      </SheetContent>
    </Sheet>
  )
}

/** 这一步跑过的几次里看哪一次：默认是现在的结果用的那一次 */
function Runs({
  opened,
  people,
}: {
  opened: Opened
  people: Map<number, PersonView>
}) {
  const [id, setId] = useState(
    () => (opened.runs.find((r) => r.current) ?? opened.runs[0]).id
  )
  const run = opened.runs.find((r) => r.id === id) ?? opened.runs[0]
  const { data, error } = useRecord(run.id)
  return (
    <>
      <SheetHeader className="border-b">
        <SheetTitle className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {opened.title}
          {opened.runs.length > 1 && (
            <select
              aria-label="看哪一次"
              value={run.id}
              onChange={(event) => setId(event.target.value)}
              className="rounded-md border bg-background px-1.5 py-0.5 text-xs font-normal"
            >
              {opened.runs.map((r) => (
                <option key={r.id} value={r.id}>
                  {dayTime(r.time, true)}
                  {r.current ? "　现在的结果" : ""}
                </option>
              ))}
            </select>
          )}
          {!run.current && (
            <Tag
              outline
              className="font-normal"
              // 结果后来重跑过，或者它前面的步骤重做过
            >
              这一次的结果已经不用了
            </Tag>
          )}
          {run.prompt_changed && (
            <Tag outline className="font-normal">
              提示词后来改过
            </Tag>
          )}
          <span className="font-mono text-xs font-normal text-muted-foreground">
            调用记录 {shortId(run.id)}
          </span>
        </SheetTitle>
      </SheetHeader>
      <div className="flex min-h-0 flex-1 bg-canvas">
        {error ? (
          <Problem error={error} />
        ) : data ? (
          <RecordPanel key={data.id} record={data} people={people} />
        ) : (
          <Notice>读取中……</Notice>
        )}
      </div>
    </>
  )
}
