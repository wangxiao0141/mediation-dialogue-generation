/** 现在看的是哪个案子的第几场，记在地址的 # 后面，刷新不丢、复制出去别人打开就是这一处。
 *   #/<案子>           这个案子的第 1 场
 *   #/<案子>/<场次>     这个案子的这一场
 * 什么都没写就是列表里的第一个案子。 */
import { useEffect, useState } from "react"

export interface Route {
  /** 看哪个案子；没写就是列表里的第一个 */
  name?: string
  /** 第几场；没写就是第 1 场 */
  sid?: number
}

export function parseRoute(hash: string): Route {
  const [name, sid] = hash
    .replace(/^#\/?/, "")
    .split("/")
    .map((part) => decodeURIComponent(part) || undefined)
  return { name, sid: Number(sid) || undefined }
}

export function formatRoute(route: Route): string {
  if (!route.name) return "#/"
  const name = `#/${encodeURIComponent(route.name)}`
  return route.sid ? `${name}/${route.sid}` : name
}

/** 现在的地址，和换地址的函数 */
export function useRoute() {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash))
  useEffect(() => {
    const onHash = () => setRoute(parseRoute(window.location.hash))
    window.addEventListener("hashchange", onHash)
    return () => window.removeEventListener("hashchange", onHash)
  }, [])
  const go = (next: Route) => {
    window.history.replaceState(null, "", formatRoute(next))
    setRoute(next)
  }
  return [route, go] as const
}
