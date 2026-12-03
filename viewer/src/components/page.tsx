/** 页面的外壳：顶上一条页头（这一页自己的东西、刷新），下面是内容；和几种一句话的提示。 */
import { RefreshCw } from "lucide-react"
import { type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { useReload } from "@/lib/api"

export function Page({
  header,
  children,
}: {
  /** 页头里这一页自己的东西：选哪个案子、第几场、做到哪了 */
  header: ReactNode
  children: ReactNode
}) {
  const reload = useReload()
  return (
    <main className="flex h-svh w-full min-w-0 flex-1 flex-col bg-background">
      <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-2.5">
        {header}
        <Button
          variant="outline"
          size="sm"
          className="ml-auto"
          onClick={reload}
        >
          <RefreshCw data-icon="inline-start" />
          刷新
        </Button>
      </header>
      {children}
    </main>
  )
}

/** 一句话的提示：读取中、还没有东西 */
export function Notice({ children }: { children: ReactNode }) {
  return <p className="p-6 text-sm text-muted-foreground">{children}</p>
}

/** 数据没读到：出了什么错，和怎么办 */
export function Problem({ error }: { error: Error }) {
  return (
    <div className="p-6 text-sm leading-relaxed">
      <p className="font-medium">{error.message}</p>
      <p className="mt-1 text-muted-foreground">
        数据是本地服务给的。在仓库根目录运行{" "}
        <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">
          npm run gen -- serve
        </code>{" "}
        ，再点刷新。
      </p>
    </div>
  )
}
