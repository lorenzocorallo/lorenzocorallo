import { readFileSync } from "node:fs"
import { join } from "node:path"
import type { LaneId } from "../config.ts"

const fonts = join(import.meta.dirname, "..", "fonts")
const widths: Record<string, Record<string, number>> = JSON.parse(readFileSync(join(fonts, "widths.json"), "utf8"))
const fontFace = ([500, 700] as const).map((weight) => {
  const file = readFileSync(join(fonts, `archivo-${weight}.woff2`)).toString("base64")
  return `@font-face{font-family:A;font-weight:${weight};src:url(data:font/woff2;base64,${file}) format("woff2")}`
}).join("")

type Palette = Record<"paper" | "ink" | "muted" | "faint" | "night" | "coral" | "marker" | LaneId, string>

/** Coral first; then Milan's own M3, M2, M4, M5 and M1, tuned for each GitHub background. */
const LIGHT: Palette = {
  paper: "#ffffff", ink: "#1f2328", muted: "#59636e", faint: "#d8dee4", night: "#f3f5f7", marker: "#1f2328",
  coral: "#ff6b57", js: "#f2b200", py: "#2f8f46", ts: "#1f4fbf", go: "#9b7fd1", infra: "#c8102e",
}
const DARK: Palette = {
  paper: "#0d1117", ink: "#f0f6fc", muted: "#9198a1", faint: "#30363d", night: "#161b22", marker: "#0d1117",
  coral: "#ff7a66", js: "#f2b705", py: "#3fa35a", ts: "#3d74e8", go: "#a78bdb", infra: "#d91e3c",
}

export type Theme = "light" | "dark" | "auto"
export type Format = { width: number; phone: boolean }
export const DESKTOP: Format = { width: 846, phone: false }
export const PHONE: Format = { width: 350, phone: true }

const variables = (palette: Palette) => Object.entries(palette).map(([name, value]) => `--${name}:${value}`).join(";")

function themeCss(theme: Theme): string {
  if (theme === "light") return `:root{${variables(LIGHT)}}`
  if (theme === "dark") return `:root{${variables(DARK)}}`
  return `:root{${variables(LIGHT)}}@media (prefers-color-scheme:dark){:root{${variables(DARK)}}}`
}

export const n = (value: number) => String(Math.round(value * 100) / 100)
export const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

export function document(options: { width: number; height: number; theme: Theme; title: string; css?: string; body: string }): string {
  const { width, height, theme, title, css = "", body } = options
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(width)}" height="${n(height)}" viewBox="0 0 ${n(width)} ${n(height)}" role="img">
<title>${escape(title)}</title>
<style>${fontFace}${themeCss(theme)}text{font-family:A,"Helvetica Neue",Helvetica,Arial,sans-serif;font-weight:500;text-rendering:geometricPrecision}.b{font-weight:700}.i{fill:var(--ink)}.m{fill:var(--muted)}${css}</style>
${body}
</svg>
`
}

export type TextStyle = { size: number; bold?: boolean; muted?: boolean; anchor?: "start" | "middle" | "end" }

export function measure(text: string, { size, bold }: TextStyle): number {
  const table = widths[bold ? 700 : 500]
  return [...text].reduce((sum, char) => sum + (table[char] ?? 0.55), 0) * size
}

export function text(x: number, y: number, content: string, style: TextStyle): string {
  const { size, bold, muted, anchor = "start" } = style
  const classes = `${bold ? "b " : ""}${muted ? "m" : "i"}`
  const tracking = size >= 22 ? ` letter-spacing="-.015em"` : ""
  return `<text x="${n(x)}" y="${n(y)}" class="${classes}" font-size="${size}"${anchor === "start" ? "" : ` text-anchor="${anchor}"`}${tracking}>${escape(content)}</text>`
}

/** Browsers that round glyph widths, or fall back to another font, need some slack. */
const SLACK = 0.97

/** Greedy wrapping. `pieces` keep their own trailing separator, so repository names can break after a hyphen. */
export function wrap(pieces: string[], width: number, style: TextStyle): string[] {
  const lines: string[] = []
  for (const piece of pieces) {
    const longer = (lines.at(-1) ?? "") + piece
    if (lines.length > 0 && measure(longer.trimEnd(), style) <= width * SLACK) lines[lines.length - 1] = longer
    else lines.push(piece)
  }
  return lines.map((line) => line.trimEnd())
}

export type Block = { svg: string; bottom: number }

/** The heading and the sentence that open each section. `y` is the top of the block. */
export function intro(x: number, y: number, width: number, heading: string, sentence: string, headingSize = 25): Block {
  const words = (content: string) => content.split(/(?<= )/)
  const headingStyle: TextStyle = { size: headingSize, bold: true }
  const bodyStyle: TextStyle = { size: 14, muted: true }
  const headingLeading = headingSize * 1.14
  let baseline = y + headingSize * 0.78
  let svg = ""
  for (const line of wrap(words(heading), width, headingStyle)) {
    svg += text(x, baseline, line, headingStyle)
    baseline += headingLeading
  }
  baseline = heading ? baseline + 26 - headingLeading : y + 14
  for (const line of wrap(words(sentence), width, bodyStyle)) {
    svg += text(x, baseline, line, bodyStyle)
    baseline += 20
  }
  return { svg, bottom: baseline - 20 + 5 }
}

export const thousands = (value: number) => value.toLocaleString("en-US")
export const percent = (share: number) => `${Math.round(share * 100)}%`
