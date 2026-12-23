import type { Metrics } from "./metrics.ts"
import { document, escape, intro, n, percent, text, thousands, type Format, type Theme } from "./svg.ts"

function duration(seconds: number): string {
  const units: [number, string][] = [[86400, "day"], [3600, "hour"], [60, "minute"]]
  for (const [size, unit] of units) {
    if (seconds >= size * (unit === "day" ? 1.5 : 1)) {
      const count = Math.round(seconds / size)
      return `${count} ${unit}${count === 1 ? "" : "s"}`
    }
  }
  return "1 minute"
}

const half = ({ pulls }: Metrics) => duration(pulls.quartiles.find(({ share }) => share === 0.5)!.seconds)
const heading = (metrics: Metrics) => `Half of my pull requests are merged within ${half(metrics)}`

/** The coral line again, thinning out at each stop as pull requests get off. Time runs on a log scale. */
export function drawPulls(metrics: Metrics, format: Format, theme: Theme): string {
  const { width, phone } = format
  const { opened, merged, quartiles } = metrics.pulls
  const sentence = `Of the ${thousands(opened)} I opened in public, ${thousands(merged)} were merged. `
    + `The line thins out as each one reaches its stop.`
  const block = intro(0, 4, phone ? width : 236, heading(metrics), sentence)

  const x0 = phone ? 4 : 290
  const x1 = width - (phone ? 24 : 44)
  const thickness = phone ? 26 : 34
  const y = phone ? block.bottom + 74 : Math.max(76, block.bottom / 2)

  // From 30 seconds to the last stop, evenly on a log scale but never closer than the labels need.
  const start = 30
  const scale = (seconds: number) => Math.log(Math.max(seconds, start) / start) / Math.log(quartiles.at(-1)!.seconds / start)
  const gap = phone ? 74 : 104
  const stops = quartiles.map((quartile) => ({ ...quartile, x: x0 + 20 + scale(quartile.seconds) * (x1 - x0 - 20) }))
  for (let i = stops.length - 2; i >= 0; i--) stops[i].x = Math.min(stops[i].x, stops[i + 1].x - gap)
  for (let i = 0; i < stops.length; i++) stops[i].x = Math.max(stops[i].x, x0 + 34 + i * gap)

  const round = thickness / 2
  let left = x0 + round
  let onBoard = 1
  let line = `M${n(left)} ${n(y - round)}a${round} ${round} 0 0 0 0 ${thickness}h1v${-thickness}z`
  for (const stop of stops) {
    const size = thickness * onBoard
    line += `M${n(left)} ${n(y + size / 2)}H${n(stop.x)}V${n(y - size / 2)}H${n(left)}z`
    left = stop.x
    onBoard = 1 - stop.share
  }
  line += `M${n(left)} ${n(y + (thickness * onBoard) / 2)}H${n(width)}V${n(y - (thickness * onBoard) / 2)}H${n(left)}z`

  const markers = stops.map((stop) => {
    const [count, unit] = duration(stop.seconds).split(" ")
    const label = phone ? `${count} ${unit.replace(/minutes?/, "min")}` : `${count} ${unit}`
    return `<circle cx="${n(stop.x)}" cy="${n(y)}" r="6.5" fill="#fff" stroke="var(--marker)" stroke-width="2.4"/>`
      + text(stop.x, y - thickness / 2 - 14, label, { size: phone ? 14 : 16, bold: true, anchor: "middle" })
      + text(stop.x, y + thickness / 2 + 22, `${percent(stop.share)}${phone ? "" : " merged"}`, { size: 12.5, muted: true, anchor: "middle" })
  }).join("")

  const height = Math.max(block.bottom, y + thickness / 2 + 30)
  return document({ width, height, theme, title: heading(metrics), body: `${block.svg}<path d="${line}" fill="var(--coral)"/>${markers}` })
}

export const describePulls = (metrics: Metrics) => escape(
  `${heading(metrics)}. ${metrics.pulls.quartiles.map(({ share, seconds }) => `${percent(share)} within ${duration(seconds)}`).join(", ")}. `
  + `${thousands(metrics.pulls.merged)} merged out of ${thousands(metrics.pulls.opened)} opened.`)
