/** `text` with its `{name}` placeholders taken from `values`. */
export function fill(text: string, values: Record<string, string | number>) {
  return text.replace(/\{(\w+)\}/g, (hole, key: string) => String(values[key] ?? hole))
}
