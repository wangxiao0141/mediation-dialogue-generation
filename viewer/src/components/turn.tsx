/** 对话里的一句：头像、第几句、说话人、什么时候说的，下面是那句话的气泡。调解员的气泡铺灰底，当事人的描边。 */
import { type ReactNode } from "react"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Bubble, BubbleContent } from "@/components/ui/bubble"
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageHeader,
} from "@/components/ui/message"
import { cn } from "cn"

/** 角色的叫法对到名字的颜色：当事人两边各一个颜色，调解员不上色 */
export const ROLE_TONE: Record<string, string> = {
  申请人: "text-applicant",
  被申请人: "text-respondent",
}

export function TurnBubble({
  n,
  name,
  role,
  host,
  text,
  meta,
}: {
  /** 这一场里的第几句 */
  n: number
  name: string
  /** 角色的叫法：调解员、申请人、被申请人 */
  role: string
  /** 说话的是主持的人（调解员）：气泡铺灰底 */
  host: boolean
  text: string
  /** 名字后面的一小段：什么时候说的 */
  meta?: ReactNode
}) {
  return (
    <div data-turn={n}>
      <Message>
        <MessageAvatar className="self-start">
          <Avatar size="sm">
            <AvatarFallback className={ROLE_TONE[role]}>
              {name.slice(0, 1)}
            </AvatarFallback>
          </Avatar>
        </MessageAvatar>
        <MessageContent className="gap-1">
          <MessageHeader className="gap-2 px-0">
            <span className="font-mono font-normal tabular-nums">{n}</span>
            <span className={cn(ROLE_TONE[role])}>{name}</span>
            {meta && <span className="font-normal tabular-nums">{meta}</span>}
          </MessageHeader>
          <Bubble variant={host ? "muted" : "outline"} className="max-w-full">
            <BubbleContent>{text}</BubbleContent>
          </Bubble>
        </MessageContent>
      </Message>
    </div>
  )
}
