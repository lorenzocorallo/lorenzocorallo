import type { Metrics } from "./metrics.ts"
import { document, escape, intro, n, percent, text, thousands, type Format, type Theme } from "./svg.ts"

const ROWS = 12
const BAR = 12

/** Rounding must not turn 99.7% into a clean sweep. */
const share = ({ mine, total }: { mine: number; total: number }) =>
  mine === total ? "100%" : `${Math.min(99, Math.round((mine / total) * 100))}%`

const shown = (metrics: Metrics) =>
  metrics.org.repos.slice(0, ROWS).sort((a, b) => b.mine / b.total - a.mine / a.total || b.mine - a.mine)

const heading = ({ org }: Metrics) => `I wrote ${percent(org.mine / org.total)} of PoliNetwork’s code`

export function drawShare(metrics: Metrics, format: Format, theme: Theme): string {
  const { width, phone } = format
  const { org } = metrics
  const sentence =
    `PoliNetwork is the student association I build software for at Politecnico di Milano. Its active public repositories hold ` +
    `${thousands(org.total)} lines today, and git blame puts my name on ${thousands(org.mine)}. ` +
    `These are the ${ROWS} where I wrote the most.`
  const rows = shown(metrics)
  const block = intro(0, 4, phone ? width : 236, heading(metrics), sentence)

  const x = phone ? 0 : 290
  const names = phone ? 0 : 144
  const values = 44
  const step = phone ? 40 : 26
  const top = phone ? block.bottom + 30 : 14
  const barX = x + names
  const barWidth = width - barX - values

  const bars = rows.map((repo, index) => {
    const y = top + index * step + (phone ? 16 : 0)
    const mine = Math.max(BAR, (repo.mine / repo.total) * barWidth)
    const line = (from: number, to: number, color: string) =>
      `<path d="M${n(from + BAR / 2)} ${n(y)}H${n(to - BAR / 2)}" stroke="var(--${color})" stroke-width="${BAR}" stroke-linecap="round"/>`
    const name = phone
      ? text(x, y - 13, repo.name, { size: 13.5, bold: true })
      : text(x, y + 4.5, repo.name, { size: 13.5, bold: true })
    return `${name}${line(barX, barX + barWidth, "faint")}${line(barX, barX + mine, "coral")}`
      + text(width, y + 4.5, share(repo), { size: 13.5, anchor: "end" })
  }).join("")

  const height = Math.max(block.bottom, top + (rows.length - 1) * step + (phone ? 16 : 0) + BAR) + 4
  return document({ width, height, theme, title: heading(metrics), body: block.svg + bars })
}

export const describeShare = (metrics: Metrics) => escape(
  `${heading(metrics)}: ${thousands(metrics.org.mine)} of ${thousands(metrics.org.total)} lines in its public repositories. `
  + `${shown(metrics).map((repo) => `${repo.name} ${share(repo)}`).join(", ")}.`)
