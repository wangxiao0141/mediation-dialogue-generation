/** 输出结构（JSON Schema）排成一行一个字段的清单。几种写法选一种的（anyOf）一种一块，标上第几种。 */
import type { SchemaNode } from "@api"
import { cn } from "cn"

/** 结构对这个字段的硬限制，一项一个小标签：类型、只能取哪些值、条数、字数、格式、可不可以不填。
 * 字符串是最常见的类型，不标；格式的正则不直接显示，鼠标停在“有格式限制”上能看到。 */
function limitsOf(field: SchemaNode, required: boolean) {
  const limits: { text: string; title?: string }[] = []
  const of = field.type === "array" ? field.items : undefined
  if (field.enum) limits.push({ text: `只能是 ${field.enum.join("、")}` })
  else if (field.type === "array")
    limits.push({
      text:
        of?.type === "object" || !of?.type
          ? "列表"
          : `${of.type === "string" ? "文字" : of.type}列表`,
    })
  else if (field.type && field.type !== "string")
    limits.push({ text: field.type === "integer" ? "整数" : field.type })
  if (field.anyOf) limits.push({ text: `${field.anyOf.length} 种写法选一种` })
  if (of?.anyOf) limits.push({ text: `每项 ${of.anyOf.length} 种写法选一种` })
  const { minItems: min, maxItems: max } = field
  if (min !== undefined && max !== undefined)
    limits.push({ text: min === max ? `${min} 项` : `${min} 到 ${max} 项` })
  else if (min !== undefined) limits.push({ text: `至少 ${min} 项` })
  else if (max !== undefined) limits.push({ text: `最多 ${max} 项` })
  if (field.maxLength) limits.push({ text: `最多 ${field.maxLength} 字` })
  const pattern = field.pattern ?? of?.pattern
  if (pattern) limits.push({ text: "有格式限制", title: pattern })
  if (!required) limits.push({ text: "可以不填" })
  return limits
}

/** 输出结构的字段：一行一个，先是名字和说明，后面跟硬限制的小标签；嵌在里面的往右缩。每一步都是这一个排法。 */
export function SchemaFields({ node }: { node: SchemaNode }) {
  const inner = node.type === "array" ? (node.items ?? {}) : node
  if (inner.anyOf) return <Alternatives options={inner.anyOf} />
  const fields = Object.entries(inner.properties ?? {})
  if (fields.length === 0) return null
  return (
    <ul className="flex flex-col gap-2">
      {fields.map(([name, field]) => (
        <li key={name} className="flex flex-col gap-2">
          <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm leading-relaxed">
            <span className="font-mono font-medium">{name}</span>
            {field.description && <span>{field.description}</span>}
            {limitsOf(field, inner.required?.includes(name) ?? false).map(
              (limit) => (
                <span
                  key={limit.text}
                  title={limit.title}
                  className={cn(
                    "rounded bg-muted px-1 py-0.5 text-[11px] leading-none text-muted-foreground",
                    limit.title && "cursor-help underline decoration-dotted"
                  )}
                >
                  {limit.text}
                </span>
              )
            )}
          </span>
          <div className="border-l-2 pl-3 empty:hidden">
            <SchemaFields node={field} />
          </div>
        </li>
      ))}
    </ul>
  )
}

/** 几种写法选一种：一种一块，标上第几种，下面是这种写法的字段 */
function Alternatives({ options }: { options: SchemaNode[] }) {
  return (
    <ol className="flex flex-col gap-2">
      {options.map((option, i) => (
        <li key={i} className="flex flex-col gap-1.5">
          <span className="text-xs text-muted-foreground">
            第 {i + 1} 种写法
            {option.description && `：${option.description}`}
          </span>
          <div className="border-l-2 border-dashed pl-3 empty:hidden">
            <SchemaFields node={option} />
          </div>
        </li>
      ))}
    </ol>
  )
}
