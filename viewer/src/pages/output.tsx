/** 把模型交回的 JSON 排成人能读的样子：对话排成一句一句的气泡，情节排成编号的回合，别的照字段一项一项排；
 * 人的编号显示成名字。字段名用代码里的英文名，小号等宽。 */
import { type ReactNode } from "react"

import { SourceText } from "@/components/source-text"
import { TurnBubble } from "@/components/turn"
import type { PersonView } from "@api"

type People = Map<number, PersonView>

const isPlain = (v: unknown) => v === null || typeof v !== "object"

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v)
}

/** 字段名：代码里的英文名，小号等宽 */
function FieldName({ children }: { children: ReactNode }) {
  return (
    <span className="font-mono text-[11px] text-muted-foreground">
      {children}
    </span>
  )
}

/** 一串句子排成对话的气泡 */
function Turns({ turns, people }: { turns: unknown[]; people: People }) {
  return (
    <div className="flex flex-col gap-2">
      {turns.map((turn, i) => {
        const t = turn as { speaker?: number; text?: string }
        const who = people.get(Number(t.speaker))
        return (
          <TurnBubble
            key={i}
            n={i + 1}
            name={who?.name ?? String(t.speaker)}
            role={who?.role ?? ""}
            host={who?.host ?? false}
            text={t.text ?? ""}
          />
        )
      })}
    </div>
  )
}

/** 一行一条的文字（情节的回合、案情的每件事）：排成编号的清单 */
function Lines({ text }: { text: string }) {
  return (
    <ol className="flex list-decimal flex-col gap-1.5 pl-6 text-sm leading-relaxed marker:text-xs marker:text-muted-foreground marker:tabular-nums">
      {text
        .split("\n")
        .filter((line) => line.trim())
        .map((line, i) => (
          <li key={i} className="break-words">
            {line}
          </li>
        ))}
    </ol>
  )
}

/** 一个值：照它是什么、是哪个字段的排 */
function Value({
  name,
  value,
  people,
}: {
  name: string
  value: unknown
  people: People
}) {
  const who = (id: unknown) => people.get(Number(id))?.name ?? String(id)
  if (value === null || value === undefined || value === "")
    return <span className="text-sm text-muted-foreground">没写</span>
  if (name === "speaker" || name === "id")
    return <span className="text-sm">{who(value)}</span>
  if (typeof value === "string" && (name === "story" || name === "timeline"))
    return <Lines text={value} />
  if (isPlain(value))
    return (
      <p className="max-w-[46rem] text-sm leading-relaxed break-words whitespace-pre-wrap">
        {String(value)}
      </p>
    )
  if (Array.isArray(value)) {
    if (name === "turns") return <Turns turns={value} people={people} />
    if (name === "present_people")
      return <span className="text-sm">{value.map(who).join("、")}</span>
    if (value.every(isPlain))
      return (
        <ul className="flex max-w-[46rem] list-disc flex-col gap-0.5 pl-5 text-sm leading-relaxed marker:text-muted-foreground/60">
          {value.map((x, i) => (
            <li key={i} className="break-words">
              {String(x)}
            </li>
          ))}
        </ul>
      )
    return (
      <div className="flex flex-col divide-y">
        {value.map((item, i) => (
          <div key={i} className="py-3 first:pt-0 last:pb-0">
            {isRecord(item) ? (
              <Fields value={item} people={people} parent={name} />
            ) : (
              <Value name={name} value={item} people={people} />
            )}
          </div>
        ))}
      </div>
    )
  }
  return <Fields value={value as Record<string, unknown>} people={people} />
}

/** 一个对象的各个字段：一个字段一行，左边字段名，右边它的值 */
function Fields({
  value,
  people,
  parent,
}: {
  value: Record<string, unknown>
  people: People
  /** 这个对象是哪个列表里的一项：设定里人物那一项的 id 是人的编号，显示成名字；别处的 id 照原样 */
  parent?: string
}) {
  return (
    <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-2">
      {Object.entries(value).map(([key, v]) => (
        <div key={key} className="contents">
          <dt className="pt-0.5">
            <FieldName>{key}</FieldName>
          </dt>
          <dd className="min-w-0">
            <Value
              name={key === "id" && parent !== "people" ? "" : key}
              value={v}
              people={people}
            />
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function Output({
  output,
  people,
}: {
  output: unknown
  people: People
}) {
  if (typeof output === "string")
    return (
      <div className="rounded-xl border bg-card px-5 py-4">
        <SourceText text={output} />
      </div>
    )
  if (!isRecord(output))
    return <Value name="" value={output} people={people} />
  const keys = Object.keys(output)
  // 只有一个字段的（对话的句子、情节的回合）不写字段名，直接排
  if (keys.length === 1)
    return (
      <div className="rounded-xl border bg-card px-5 py-4">
        <Value name={keys[0]} value={output[keys[0]]} people={people} />
      </div>
    )
  return (
    <div className="flex flex-col gap-2">
      {keys.map((key) => (
        <section key={key} className="rounded-xl border bg-card px-5 py-4">
          <h4 className="mb-2">
            <FieldName>{key}</FieldName>
          </h4>
          <Value name={key} value={output[key]} people={people} />
        </section>
      ))}
    </div>
  )
}
