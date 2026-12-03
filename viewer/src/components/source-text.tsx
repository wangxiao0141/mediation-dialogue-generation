/** 发给模型的文字（系统提示词、用户消息的小节）照原文显示：一行就是一行，编号和缩进都不动，只把“# 标题”那样的行加粗。
 * 不按 markdown 排：编号不连着的清单（陈述 51、53、54）会被重新编成连着的号，和输出里写的编号就对不上了。 */
export function SourceText({ text }: { text: string }) {
  return (
    <div className="text-sm leading-relaxed break-words whitespace-pre-wrap">
      {text.split("\n").map((line, i) => {
        const heading = line.match(/^#{1,6} (.+)$/)
        return heading ? (
          <div key={i} className="mt-3 font-semibold first:mt-0">
            {heading[1]}
          </div>
        ) : (
          <div key={i}>{line || " "}</div>
        )
      })}
    </div>
  )
}
