/** 设定那一栏：整个案子的东西，不跟着场换。案例说明（源头）、案情（来调解之前的事）、出场的人。 */
import { Column } from "@/components/column"
import { Fold } from "@/components/fold"
import { SourceText } from "@/components/source-text"
import { Tag } from "@/components/tag"
import { ROLE_TONE } from "@/components/turn"
import { PromptButton, type Opened } from "@/pages/prompt"
import type { CaseView, SessionView } from "@api"
import { cn } from "cn"

/** 人物设定的几项，照这个先后排 */
const TRAITS = [
  ["address", "称呼"],
  ["speaking_style", "说话方式"],
  ["wants", "想要"],
] as const

export function SettingColumn({
  data,
  session,
  onOpen,
  className,
}: {
  data: CaseView
  /** 现在看的那一场：不在场的人淡一些 */
  session: SessionView | undefined
  onOpen: (opened: Opened) => void
  className?: string
}) {
  return (
    <Column
      title="设定"
      note={`${data.people.length} 个人${data.timeline ? ` · 案情 ${data.timeline.length} 件事` : ""}`}
      action={
        <PromptButton
          runs={data.setting_runs}
          onOpen={(runs) => onOpen({ title: "设定", runs })}
        />
      }
      className={className}
    >
      <Fold
        card
        open
        title={
          <>
            案例说明
            <span className="ml-auto">
              <PromptButton
                runs={data.notes_runs}
                onOpen={(runs) => onOpen({ title: "案例说明", runs })}
              />
            </span>
          </>
        }
      >
        <SourceText text={data.notes.trim()} />
      </Fold>

      {data.timeline && (
        <Fold card open title="案情">
          <ul className="flex flex-col divide-y">
            {data.timeline.map((line, i) => {
              // 一行一件事，开头是日子
              const m = line.match(/^(\S+) (.*)$/)
              return (
                <li
                  key={i}
                  className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-2 py-1.5 text-sm leading-relaxed first:pt-0 last:pb-0"
                >
                  <span className="text-xs leading-[1.6rem] text-muted-foreground tabular-nums">
                    {m ? m[1] : ""}
                  </span>
                  <span>{m ? m[2] : line}</span>
                </li>
              )
            })}
          </ul>
        </Fold>
      )}

      <Fold card open title="人物">
        <ul className="flex flex-col divide-y">
          {data.people.map((p) => {
            const away = session && !session.present.includes(p.id)
            return (
              <li
                key={p.id}
                className={cn(
                  "flex flex-col gap-1 py-2.5 text-sm first:pt-0 last:pb-0",
                  away && "opacity-50"
                )}
              >
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className={cn("font-medium", ROLE_TONE[p.role])}>
                    {p.name}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {p.role}
                  </span>
                  {away && <Tag outline>这一场不在</Tag>}
                </div>
                <p className="leading-relaxed text-muted-foreground">
                  {p.identity}
                </p>
                {TRAITS.filter(([key]) => p[key]).map(([key, label]) => (
                  <p
                    key={key}
                    className="grid grid-cols-[4rem_minmax(0,1fr)] leading-relaxed"
                  >
                    <span className="text-xs leading-[1.6rem] text-subtle">
                      {label}
                    </span>
                    <span>{p[key]}</span>
                  </p>
                ))}
              </li>
            )
          })}
        </ul>
      </Fold>
    </Column>
  )
}
