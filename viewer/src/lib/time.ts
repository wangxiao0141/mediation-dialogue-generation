/** 时间的几种写法，各页共用 */

const two = (n: number) => String(n).padStart(2, "0")

/** 时钟上的第几秒写成 分:秒 */
export const clockText = (seconds: number) =>
  `${two(Math.floor(seconds / 60))}:${two(Math.floor(seconds % 60))}`

/** 哪一天几点：月-日 时:分，要秒就带上秒。给的是 Date 认得的字符串，或者从 1970 年起的秒数 */
export function dayTime(when: string | number, withSeconds = false) {
  const d = new Date(typeof when === "number" ? when * 1000 : when)
  return (
    `${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}` +
    (withSeconds ? `:${two(d.getSeconds())}` : "")
  )
}

/** 两个时刻（毫秒）是不是同一天 */
const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

/** 离 now（毫秒）多久：一小时内写刚刚、几分钟前；今天更早的写 时:分，昨天写 昨天 时:分，再早写 月-日 时:分。when 是从 1970 年起的秒数 */
export function ago(when: number, now: number) {
  const d = new Date(when * 1000)
  const minutes = Math.floor((now - d.getTime()) / 60000)
  if (minutes < 1) return "刚刚"
  if (minutes < 60) return `${minutes} 分钟前`
  if (sameDay(d, new Date(now))) return `${two(d.getHours())}:${two(d.getMinutes())}`
  const yesterday = new Date(now - 86400000)
  if (sameDay(d, yesterday)) return `昨天 ${two(d.getHours())}:${two(d.getMinutes())}`
  return dayTime(when)
}

/** 按离 now（毫秒）多久分段：最近 30 分钟、今天早些时候、昨天、这一周；再早的是 null。when 是从 1970 年起的秒数 */
export function recency(when: number, now: number) {
  const d = new Date(when * 1000)
  if (now - d.getTime() < 30 * 60000) return "最近 30 分钟"
  if (sameDay(d, new Date(now))) return "今天早些时候"
  if (sameDay(d, new Date(now - 86400000))) return "昨天"
  if (now - d.getTime() < 7 * 86400000) return "这一周"
  return null
}
