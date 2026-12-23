import { METRO_CLOSED } from "../config.ts"
import type { Metrics } from "./metrics.ts"
import { document, escape, intro, n, percent, text, type Format, type Theme } from "./svg.ts"

const DAY = 24 * 60
const BIN = 10
const BINS = DAY / BIN
const MAX_HEIGHT = { desktop: 300, phone: 200 }

const heading = ({ closedShare }: Metrics) => `${percent(closedShare)} of my commits leave after the last metro`
const time = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`
const window = `${time(METRO_CLOSED.from)} and ${time(METRO_CLOSED.to)}`

/** A service day: it opens with the first train and ends with the hours when nothing runs. */
export function drawHours(metrics: Metrics, format: Format, theme: Theme): string {
  const { width, phone } = format
  const pitch = width / BINS
  const bins = Array.from({ length: BINS }, () => 0)
  for (const minute of metrics.minutes) bins[Math.floor(((minute - METRO_CLOSED.to + DAY) % DAY) / BIN)]++

  // One dot is one commit for as long as the tallest column fits.
  const limit = Math.floor((phone ? MAX_HEIGHT.phone : MAX_HEIGHT.desktop) / pitch)
  const perDot = Math.max(1, Math.ceil(Math.max(...bins) / limit))
  const stacks = bins.map((count) => Math.ceil(count / perDot))

  const sentence =
    `Milan’s metro is closed between ${window}. ${perDot === 1 ? "Each dot is a commit" : `Each dot is ${perDot} commits`}, `
    + `placed at the time of day I made it.`
  const textWidth = phone ? width : 290
  const block = intro(0, 4, textWidth, heading(metrics), sentence)

  // The morning is quiet, so on a wide page the text can sit right above it.
  const under = stacks.slice(0, Math.ceil((textWidth + 16) / pitch))
  const tallest = Math.max(...stacks) * pitch
  const base = phone
    ? block.bottom + 46 + tallest
    : Math.max(block.bottom + 20 + Math.max(...under) * pitch, 34 + tallest)

  const position = (minute: number) => (((minute - METRO_CLOSED.to + DAY) % DAY) / BIN) * pitch
  const closedX = position(METRO_CLOSED.from)
  const dots = (from: number, to: number) => {
    let path = ""
    for (let bin = from; bin < to; bin++) {
      for (let dot = 0; dot < stacks[bin]; dot++) path += `M${n((bin + 0.5) * pitch)} ${n(base - (dot + 0.5) * pitch)}h0`
    }
    return path
  }
  const closedBin = Math.round(closedX / pitch)
  const top = base - tallest - 30

  const ticks = [6, 9, 12, 15, 18, 21].map((hour) => ({ x: position(hour * 60), label: phone ? String(hour) : time(hour * 60) }))
    .filter(({ x }) => x > (phone ? 0 : 12))
  const axis = ticks.map(({ x, label }) =>
    `<path d="M${n(x)} ${n(base + 4)}v5" stroke="var(--muted)"/>` + text(x, base + 23, label, { size: 12, muted: true, anchor: "middle" })).join("")

  const body = `<path d="M${n(closedX)} ${n(top)}H${n(width)}V${n(base + 4)}H${n(closedX)}z" fill="var(--night)"/>`
    + text((closedX + width) / 2, top + 18, phone ? "Closed" : "Metro closed", { size: 12.5, bold: true, anchor: "middle" })
    + `<g fill="none" stroke-width="${n(pitch * 0.8)}" stroke-linecap="round"><path d="${dots(0, closedBin)}" stroke="var(--muted)" opacity=".6"/><path d="${dots(closedBin, BINS)}" stroke="var(--coral)"/></g>`
    + `<path d="M0 ${n(base + 4)}H${n(width)}" stroke="var(--faint)"/>${axis}`
    + text(closedX, base + 23, time(METRO_CLOSED.from), { size: 12, bold: true, anchor: "middle" })
    + text(width, base + 23, time(METRO_CLOSED.to), { size: 12, bold: true, anchor: "end" })
    + block.svg
  return document({ width, height: base + 30, theme, title: heading(metrics), body })
}

export const describeHours = (metrics: Metrics) => escape(`${heading(metrics)}, between ${window}.`)
