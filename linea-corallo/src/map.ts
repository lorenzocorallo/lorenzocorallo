import { LANES, type LaneId } from "../config.ts"
import type { Metrics, Stop } from "./metrics.ts"
import { document, escape, intro, measure, n, text, thousands, wrap, type Format, type TextStyle, type Theme } from "./svg.ts"
import { Track, type Slide } from "./track.ts"

const STOPS = 26
const CORAL = 16
const LANE = 8
const GAP = 2
const laneOffset = (index: number) => CORAL / 2 + GAP + LANE / 2 + index * (LANE + GAP)
const WIDEST = laneOffset(LANES.length - 1) + LANE / 2

const NAME: TextStyle = { size: 12.5, bold: true, anchor: "middle" }
const COUNT: TextStyle = { size: 11, muted: true, anchor: "middle" }
const NAME_LEADING = 14

const nameOf = (stop: Stop) => stop.repo.split("/")[1]
const plural = (count: number, word: string) => `${thousands(count)} ${word}${count === 1 ? "" : "s"}`

/** The repositories with most commits, plus the very first one: every line needs its terminus. */
export function chooseStops(stops: Stop[]): Stop[] {
  const chosen = new Set([...stops.slice(1)].sort((a, b) => b.commits - a.commits).slice(0, STOPS - 1))
  return stops.filter((stop, index) => index === 0 || chosen.has(stop))
}

type Lane = { id: LaneId; first: number; last: number }

/** Lanes run from their first to their last stop. Whoever is running packs next to the coral line, in order. */
function layLanes(stops: Stop[]): { lanes: Lane[]; offsetAt: (id: LaneId, stop: number) => number; count: (stop: number) => number } {
  const lanes = LANES.map(({ id }) => ({
    id,
    first: stops.findIndex((stop) => stop.lanes.includes(id)),
    last: stops.findLastIndex((stop) => stop.lanes.includes(id)),
  })).filter(({ first }) => first >= 0)
  const running = (stop: number) => lanes.filter(({ first, last }) => first <= stop && stop <= last)
  return {
    lanes,
    offsetAt: (id, stop) => laneOffset(running(stop).findIndex((lane) => lane.id === id)),
    count: (stop) => running(stop).length,
  }
}

type Placed = { position: number; stop: Stop }

/** `reach` is how far a lane runs past its first and last stop. */
function drawLine(track: Track, placed: Placed[], reach: number): string {
  const end = track.length
  const stops = placed.map(({ stop }) => stop)
  const { lanes, offsetAt } = layLanes(stops)
  const first = placed[0].position - 16
  const last = placed.at(-1)!.position

  const lanePaths = lanes.map(({ id, first, last }) => {
    const slides: Slide[] = []
    for (let stop = first; stop <= last; stop++) slides.push({ at: placed[stop].position - reach, offset: offsetAt(id, stop) })
    return `<path d="${track.path(placed[first].position - reach, placed[last].position + reach, slides)}" stroke="var(--${id})" stroke-width="${LANE}"/>`
  }).join("")

  const markers = placed.map(({ position, stop }, index) => {
    const dots = stop.lanes.map((id) => {
      const { x, y } = track.point(position, offsetAt(id, index))
      return `<circle cx="${n(x)}" cy="${n(y)}" r="3.1"/>`
    }).join("")
    const { x, y } = track.point(position)
    return `<circle cx="${n(x)}" cy="${n(y)}" r="5.6" stroke-width="2.4"/>${dots}`
  }).join("")

  const route = track.path(first, last, [{ at: 0, offset: 0 }])
  const beyond = track.path(last + 14, end, [{ at: 0, offset: 0 }])
  const latest = placed.reduce((a, b) => (Date.parse(b.stop.last) > Date.parse(a.stop.last) ? b : a))
  const { x, y } = track.point(latest.position)
  const progress = (latest.position - first) / (last - first)
  const before = track.point(latest.position - 1)
  const angle = (Math.atan2(y - before.y, x - before.x) * 180) / Math.PI

  return `<mask id="reveal" maskUnits="userSpaceOnUse" x="-50" y="-50" width="2000" height="4000"><path class="draw" d="${route}" pathLength="1000" fill="none" stroke="#fff" stroke-width="${2 * WIDEST + 14}" stroke-linecap="square"/></mask>
<path d="${beyond}" fill="none" stroke="var(--coral)" stroke-width="${CORAL}" stroke-dasharray="7 6" opacity=".55"/>
<g mask="url(#reveal)"><g fill="none" stroke-linecap="round">${lanePaths}<path d="${route}" stroke="var(--coral)" stroke-width="${CORAL}"/></g><g fill="#fff" stroke="var(--marker)" stroke-width="1.6">${markers}</g></g>
<g class="train" style="--route:path('${route}');--stop:${n(progress * 100)}%" transform="translate(${n(x)} ${n(y)}) rotate(${n(angle)})">${train()}</g>`
}

function train(): string {
  const windows = [-12.5, -5, 2.5].map((x) => `<rect x="${x}" y="-3" width="5" height="6" rx="1" fill="var(--marker)"/>`).join("")
  return `<rect x="-18" y="-7" width="36" height="14" rx="5" fill="#fff" stroke="var(--marker)" stroke-width="2"/>${windows}<path d="M11-3h1.500a3 3 0 0 1 0 6h-1.500z" fill="var(--coral)"/>`
}

/** One moment of motion: the line is drawn from the first commit to today, then a train rides to the latest one. */
const MOTION = `
@media (prefers-reduced-motion:no-preference){
.draw{stroke-dasharray:1000;animation:draw 2.6s cubic-bezier(.45,0,.2,1) both}
@supports (offset-path:path("M0 0H1")){.train{transform:none;offset-path:var(--route);offset-distance:var(--stop);offset-rotate:auto;animation:ride 3.2s .5s cubic-bezier(.45,0,.15,1) both}}
}
@keyframes draw{from{stroke-dashoffset:1000}to{stroke-dashoffset:0}}
@keyframes ride{from{offset-distance:0%}to{offset-distance:var(--stop)}}`

function legend(x: number, y: number, width: number, lanes: LaneId[]): { svg: string; bottom: number } {
  const style: TextStyle = { size: 12.5 }
  const items = [
    ...LANES.filter(({ id }) => lanes.includes(id)).map(({ id, name }) => ({
      name,
      mark: `<path d="M4 0H22" stroke="var(--${id})" stroke-width="${LANE}" stroke-linecap="round"/><circle cx="13" r="3.1" fill="#fff" stroke="var(--marker)" stroke-width="1.6"/>`,
      size: 32,
    })),
    { name: "my latest commit", mark: `<g transform="translate(18 0) scale(.9)">${train()}</g>`, size: 41 },
  ]
  let svg = ""
  let [left, line] = [x, y]
  for (const { name, mark, size } of items) {
    const itemWidth = size + measure(name, style)
    if (left > x && left + itemWidth > x + width) [left, line] = [x, line + 24]
    svg += `<g transform="translate(${n(left)} ${n(line)})">${mark}${text(size, 4.5, name, style)}</g>`
    left += itemWidth + 20
  }
  return { svg, bottom: line + 8 }
}

const TITLE = "Linea Corallo"

export function drawMap(metrics: Metrics, format: Format, theme: Theme): string {
  const stops = chooseStops(metrics.stops)
  const used = [...new Set(stops.flatMap((stop) => stop.lanes))]
  const sentence =
    "Milan names its metro lines after colours. My surname is Italian for coral, so this one is mine. Every stop is a " +
    "public repository, in the order I got there, with my commits under its name. The stripes are the languages I used."
  const title = `${TITLE}: ${plural(metrics.commits, "public commit")}, drawn as a metro line`
  const { width } = format
  const lanes = layLanes(stops)

  // The first stop of each year says so, with the commits of the whole year.
  const yearAt = (index: number) => {
    const year = stops[index].first.slice(0, 4)
    return index === 0 || stops[index - 1].first.slice(0, 4) !== year ? year : undefined
  }
  const commitsIn = (year: string) => plural(metrics.years[year] ?? 0, "commit")

  if (format.phone) {
    const head = intro(0, 4, width, TITLE, sentence, 40)
    const key = legend(0, head.bottom + 24, width, used)
    const top = key.bottom + 40
    const step = 36
    const x = CORAL / 2 + WIDEST
    const track = new Track({ x, y: top - 16 }, { x: 0, y: 1 }, 16).straight(16 + step * stops.length + 14)
    const placed = stops.map((stop, index) => ({ stop, position: 16 + index * step }))
    const labelX = x + 24
    const labels = placed.map(({ stop, position }, index) => {
      const y = top - 16 + position
      const year = yearAt(index)
      const name = nameOf(stop)
      const count = thousands(stop.commits)
      const nameStyle: TextStyle = { size: 14, bold: true }
      return text(labelX, y + 4.5, name, nameStyle)
        + text(labelX + measure(name, nameStyle) + 7, y + 4.5, count, { size: 12, muted: true })
        + (year ? text(width, y + 4.5, year, { size: 14, bold: true, anchor: "end" }) : "")
    }).join("")
    const height = top - 16 + track.length
    // Travelling down, "right of travel" is the left side: the lanes sit there, the names on the free side.
    return document({ width, height, theme, title, css: MOTION, body: `${head.svg}${key.svg}${drawLine(track, placed, 8)}${labels}` })
  }

  const head = intro(0, 4, 300, TITLE, "", 48)
  const about = intro(330, 0, width - 330, "", sentence)
  const key = legend(0, Math.max(head.bottom, about.bottom) + 30, width, used)

  const rows: Placed[][] = [[], [], []]
  const perRow = [9, 8, 9]
  let next = 0
  perRow.forEach((size, row) => {
    for (let i = 0; i < size && next < stops.length; i++) rows[row].push({ stop: stops[next++], position: 0 })
  })
  const names = stops.map((stop) => wrap(nameOf(stop).split(/(?<=[-._])|(?<=[a-z])(?=[A-Z])/), 80, NAME))
  const rowStart = [0, 9, 17]
  const labelHeight = (row: number) => Math.max(...rows[row].map((_, i) => names[rowStart[row] + i].length)) * NAME_LEADING + 24
  const rowWidth = (row: number) => {
    const most = Math.max(...rows[row].map((_, i) => lanes.count(rowStart[row] + i)))
    return most > 0 ? laneOffset(most - 1) + LANE / 2 : CORAL / 2
  }
  const YEARS = 52

  const wideBend = WIDEST + 14
  const tightBend = 16
  const rightBend = width - 2 - CORAL / 2 - wideBend
  const leftBend = 2 + WIDEST + tightBend
  const left = 36
  const y1 = key.bottom + 22 + labelHeight(0) + CORAL / 2
  const y2 = y1 + Math.max(2 * wideBend, rowWidth(0) + YEARS + labelHeight(1) + rowWidth(1))
  const y3 = y2 + CORAL / 2 + YEARS + labelHeight(2) + CORAL / 2

  const track = new Track({ x: left - 16, y: y1 }, { x: 1, y: 0 }, 24)
    .straight(rightBend - left + 16).turn(wideBend, "right").straight(y2 - y1 - 2 * wideBend).turn(wideBend, "right")
  const secondRow = track.length
  track.straight(rightBend - leftBend).turn(tightBend, "left").straight(y3 - y2 - 2 * tightBend).turn(tightBend, "left")
  const thirdRow = track.length
  track.straight(width - leftBend)

  const spread = (row: number, from: number, to: number) =>
    rows[row].forEach((placed, index) => { placed.position = from + (index * (to - from)) / (perRow[row] - 1) })
  spread(0, 16, 16 + rightBend - left - 34)
  spread(1, secondRow + 40, secondRow + rightBend - leftBend - 40)
  spread(2, thirdRow + 40, thirdRow + width - leftBend - 78)

  const placed = rows.flat()
  const above = [y1 - CORAL / 2, y2 - rowWidth(1), y3 - CORAL / 2]
  const below = [y1 + rowWidth(0), y2 + CORAL / 2, y3 + rowWidth(2)]
  const labels = placed.map(({ stop, position }, index) => {
    const row = index < 9 ? 0 : index < 17 ? 1 : 2
    const { x } = track.point(position)
    const lines = names[index]
    const year = yearAt(index)
    return lines.map((line, i) => text(x, above[row] - 24 - (lines.length - 1 - i) * NAME_LEADING, line, NAME)).join("")
      + text(x, above[row] - 9, thousands(stop.commits), COUNT)
      + (year ? text(x, below[row] + 20, year, { size: 15, bold: true, anchor: "middle" }) + text(x, below[row] + 34, commitsIn(year), COUNT) : "")
  }).join("")

  const height = below[2] + 40
  return document({
    width, height, theme, title, css: MOTION,
    body: `${head.svg}${about.svg}${key.svg}${drawLine(track, placed, 12)}${labels}`,
  })
}

export function describeMap(metrics: Metrics): string {
  const stops = chooseStops(metrics.stops)
  return escape(`Linea Corallo, a metro map of my ${thousands(metrics.commits)} public commits since ${metrics.since.slice(0, 4)}. `
    + `Stops: ${stops.map((stop) => `${nameOf(stop)} (${thousands(stop.commits)})`).join(", ")}.`)
}
