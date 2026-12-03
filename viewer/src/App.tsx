/** 页面只有一页：看一个案子（pages/case.tsx）。看哪个案子的第几场记在地址里（lib/route.ts）。 */
import { Page, Problem } from "@/components/page"
import { useCases } from "@/lib/api"
import { useRoute } from "@/lib/route"
import { CasePage } from "@/pages/case"

export function App() {
  const [route, go] = useRoute()
  const cases = useCases()
  // 地址里没写看哪个案子，就看列表里的第一个
  const name = route.name ?? cases.data?.[0]?.case

  if (cases.error)
    return (
      <Page header={null}>
        <Problem error={cases.error} />
      </Page>
    )
  return (
    <CasePage
      key={name ?? ""}
      cases={cases.data ?? []}
      name={name}
      sid={route.sid}
      go={go}
    />
  )
}
