/**
 * 按 JSON Schema 查结构（ajv）。查出来的问题会带进给模型的重做消息，所以写上是哪个字段、现在的值是什么。
 */
import { Ajv2020 } from "ajv/dist/2020.js";

const ajv = new Ajv2020({ strict: false, allErrors: true });

export function schemaErrors(data: unknown, schema: object, what: string): string[] {
  const validate = ajv.compile(schema);
  if (validate(data)) return [];
  return (validate.errors ?? []).map((e) => {
    const value = e.instancePath.split("/").slice(1).reduce((x: any, k) => x?.[k.replaceAll("~1", "/").replaceAll("~0", "~")], data);
    const shown = value === undefined ? "" : `（现在是 ${JSON.stringify(value).slice(0, 120)}）`;
    const allowed = e.keyword === "enum" ? `：${(e.params as any).allowedValues.map((x: unknown) => JSON.stringify(x)).join("、")}` : "";
    return `${what} 结构错误 ${e.instancePath || "/"}：${e.message}${allowed}${shown}`;
  });
}
