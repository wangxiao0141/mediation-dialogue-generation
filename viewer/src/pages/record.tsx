/** 一条调用记录的输入和输出：左边是发给模型的（系统提示词、用户消息、输出结构），右边是模型交回的。 */
import { useState } from "react"

import { Code } from "@/components/code"
import { Count, Fold } from "@/components/fold"
import { SourceText } from "@/components/source-text"
import { Tag } from "@/components/tag"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Output } from "@/pages/output"
import { SchemaFields } from "@/pages/schema"
import type { PersonView, RecordView } from "@api"

type Input = "system" | "user" | "schema"

/** 用户消息里一个小节超过这么多字，默认收着 */
const LONG = 400

/**
 * 系统提示词：开头到第一个小标题是这一步的要求，一张卡片直接看；后面的小节一节一块，
 * 填进来的场景说明和示例（标题带“几种场次”“示例”的）默认收着，别的开着。
 */
function SystemPrompt({ text }: { text: string }) {
  const parts = text.split(/^(#{2,3} .+)$/m)
  const sections: { title: string; body: string }[] = []
  for (let i = 1; i + 1 < parts.length; i += 2)
    sections.push({
      title: parts[i].replace(/^#+ /, ""),
      body: parts[i + 1].trim(),
    })
  return (
    <div className="flex flex-col gap-2">
      <div className="rounded-xl border bg-card px-5 py-4">
        <SourceText text={parts[0].trim()} />
      </div>
      {sections.map((section, i) => (
        <Fold
          key={i}
          card
          open={!/示例|几种场次/.test(section.title)}
          title={section.title}
          count={section.body.length}
        >
          <SourceText text={section.body} />
        </Fold>
      ))}
    </div>
  )
}

export function RecordPanel({
  record,
  people,
}: {
  record: RecordView
  people: Map<number, PersonView>
}) {
  const [input, setInput] = useState<Input>("system")
  const [format, setFormat] = useState<"readable" | "json">("readable")

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:overflow-hidden">
      <section className="flex min-w-0 flex-col gap-1 border-b p-4 lg:overflow-y-auto lg:border-r lg:border-b-0">
        <Tabs
          value={input}
          onValueChange={(v) => setInput(v as Input)}
          // 往下翻的时候页签留在顶上，随时能换
          className="sticky -top-4 z-10 -mx-4 -mt-4 bg-canvas px-4 pt-4 pb-2"
        >
          <TabsList>
            <TabsTrigger value="system" className="gap-1 px-2">
              系统提示词
              <Count n={record.system.length} />
            </TabsTrigger>
            <TabsTrigger value="user" className="gap-1 px-2">
              用户消息
              <Count
                n={record.user.reduce(
                  (sum, x) => sum + x.title.length + x.body.length,
                  0
                )}
              />
            </TabsTrigger>
            <TabsTrigger value="schema" className="px-2">
              输出结构
            </TabsTrigger>
          </TabsList>
        </Tabs>
        {input === "system" ? (
          <SystemPrompt text={record.system} />
        ) : input === "user" ? (
          <div className="flex flex-col gap-2">
            {record.user.map((section, i) => (
              <Fold
                key={i}
                card
                open={section.body.length <= LONG}
                title={section.title || "用户消息"}
                count={section.body.length}
              >
                <SourceText text={section.body} />
              </Fold>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border bg-card px-5 py-4">
            {record.schema ? (
              <div className="flex flex-col gap-2">
                <p className="text-xs text-muted-foreground">
                  模型的输出受这份结构约束。字段后面的说明也会发给模型。
                </p>
                <SchemaFields node={record.schema} />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                这条记录没有存输出结构。
              </p>
            )}
          </div>
        )}
      </section>

      <section className="flex min-w-0 flex-col gap-4 p-4 lg:overflow-y-auto">
        <div className="flex items-center justify-between gap-3">
          <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
            模型交回的
            {record.model && <Tag>{record.model}</Tag>}
            {record.effort && <Tag>思考等级 {record.effort}</Tag>}
            <span className="text-xs font-normal text-muted-foreground tabular-nums">
              {record.seconds != null && `${record.seconds} 秒`}
              {record.output_tokens != null &&
                ` · ${record.output_tokens} token`}
              {record.thinking_tokens
                ? `（其中思考 ${record.thinking_tokens}）`
                : ""}
              {record.cost != null && ` · ${record.cost.toFixed(4)} 美元`}
            </span>
          </h3>
          <Tabs
            value={format}
            onValueChange={(v) => setFormat(v as "readable" | "json")}
          >
            <TabsList>
              <TabsTrigger value="readable" className="px-3">
                排好的
              </TabsTrigger>
              <TabsTrigger value="json" className="px-3">
                JSON
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        {record.thinking_text && (
          <Fold card title="模型的思考" count={record.thinking_text.length}>
            <p className="text-sm leading-relaxed whitespace-pre-wrap">
              {record.thinking_text}
            </p>
          </Fold>
        )}
        {record.output == null ? (
          <p className="text-sm text-muted-foreground">这一次没有交回结果。</p>
        ) : format === "readable" ? (
          <Output output={record.output} people={people} />
        ) : (
          <Code>
            {typeof record.output === "string"
              ? record.output
              : JSON.stringify(record.output, null, 1)}
          </Code>
        )}
      </section>
    </div>
  )
}
