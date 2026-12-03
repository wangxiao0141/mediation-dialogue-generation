/** 页面读数据的唯一入口。形状在 forward/api.ts（这里写成 `@api`），和本地服务共用一份。数据来自本地服务（`npm run gen -- serve`）。 */
import { type ReactNode } from "react"
import useSWR, { SWRConfig, useSWRConfig } from "swr"

import type { CaseStatus, CaseView, RecordView } from "@api"

async function getJson<T>(url: string): Promise<T> {
  let data: unknown
  let ok: boolean
  try {
    const response = await fetch(url)
    ok = response.ok
    data = await response.json()
  } catch {
    throw new Error("连不上本地服务")
  }
  if (!ok) throw new Error((data as { error?: string }).error ?? "出错了")
  return data as T
}

/** 包在页面最外面：不在切回窗口时重读，出错了不自动重试；要重读就点“刷新”，案子的列表和还在生成的案子自己隔几秒重读 */
export function DataProvider({ children }: { children: ReactNode }) {
  return (
    <SWRConfig value={{ revalidateOnFocus: false, shouldRetryOnError: false }}>
      {children}
    </SWRConfig>
  )
}

/** 隔几毫秒重读一次还在生成的东西 */
const REFRESH = 5000

/** 全部案子做到哪了 */
export function useCases() {
  return useSWR<CaseStatus[], Error>(["cases"], () => getJson("/api/cases"), {
    refreshInterval: REFRESH,
  })
}

/** 一个案子的全部内容。名字还不知道时不读；还在生成的隔几秒重读 */
export function useCase(name: string | undefined) {
  return useSWR<CaseView, Error>(
    name ? ["case", name] : null,
    () => getJson(`/api/cases/${encodeURIComponent(name!)}`),
    {
      refreshInterval: (data) =>
        data?.status.state === "running" ? REFRESH : 0,
    }
  )
}

/** 一条调用记录。id 还不知道时不读 */
export function useRecord(id: string | null) {
  return useSWR<RecordView, Error>(id ? ["record", id] : null, () =>
    getJson(`/api/records/${encodeURIComponent(id!)}`)
  )
}

/** 把页面上正在用的数据全部重读一遍（“刷新”按钮） */
export function useReload() {
  const { mutate } = useSWRConfig()
  return () => void mutate(() => true)
}
