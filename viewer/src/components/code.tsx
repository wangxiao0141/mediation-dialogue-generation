import { cn } from "cn"

/** JSON 这类给程序读的内容 */
export function Code({
  className,
  children,
}: {
  className?: string
  children: string
}) {
  return (
    <pre
      className={cn(
        "rounded-lg bg-muted px-3 py-2.5 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap",
        className
      )}
    >
      {children}
    </pre>
  )
}
