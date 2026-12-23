import { n } from "./svg.ts"

type Point = { x: number; y: number }
type Segment =
  | { kind: "straight"; from: Point; dx: number; dy: number; length: number; start: number }
  | { kind: "turn"; from: Point; dx: number; dy: number; radius: number; right: boolean; length: number; start: number }

/** A lane keeps an offset from the coral line; it may slide to another one before a stop. */
export type Slide = { at: number; offset: number }

/**
 * The route of the coral line: straights and quarter turns. Positions are measured along it, offsets to its
 * right in the direction of travel, so lanes stay parallel and their bends concentric.
 */
export class Track {
  private segments: Segment[] = []
  private at: Point
  private dx: number
  private dy: number
  private slideLength: number
  length = 0

  constructor(from: Point, direction: Point, slideLength: number) {
    this.slideLength = slideLength
    this.at = from
    this.dx = direction.x
    this.dy = direction.y
  }

  straight(length: number): this {
    this.segments.push({ kind: "straight", from: this.at, dx: this.dx, dy: this.dy, length, start: this.length })
    this.at = { x: this.at.x + this.dx * length, y: this.at.y + this.dy * length }
    this.length += length
    return this
  }

  turn(radius: number, side: "left" | "right"): this {
    const right = side === "right"
    const length = (Math.PI / 2) * radius
    this.segments.push({ kind: "turn", from: this.at, dx: this.dx, dy: this.dy, radius, right, length, start: this.length })
    const [nx, ny] = right ? [-this.dy, this.dx] : [this.dy, -this.dx]
    this.at = { x: this.at.x + (this.dx + nx) * radius, y: this.at.y + (this.dy + ny) * radius }
    ;[this.dx, this.dy] = [nx, ny]
    this.length += length
    return this
  }

  /** A point on a straight. Stops never sit on a bend. */
  point(position: number, offset = 0): Point {
    const segment = this.segments.find((s) => position <= s.start + s.length + 1e-6)
    if (!segment || segment.kind !== "straight") throw new Error(`Position ${position} is not on a straight`)
    const along = position - segment.start
    return {
      x: segment.from.x + segment.dx * along - segment.dy * offset,
      y: segment.from.y + segment.dy * along + segment.dx * offset,
    }
  }

  /** SVG path of a lane between two positions. */
  path(from: number, to: number, slides: Slide[]): string {
    let offset = slides[0].offset
    const pending = slides.slice(1)
    const start = this.point(from, offset)
    let path = `M${n(start.x)} ${n(start.y)}`
    for (const segment of this.segments) {
      const end = segment.start + segment.length
      if (end <= from || segment.start >= to) continue
      if (segment.kind === "straight") {
        while (pending.length > 0 && pending[0].at <= end) {
          const slide = pending.shift()!
          if (slide.offset === offset) continue
          const [a, b] = [slide.at - this.slideLength, slide.at]
          const points = [this.point(a, offset), this.point((a + b) / 2, offset), this.point((a + b) / 2, slide.offset), this.point(b, slide.offset)]
          path += `L${n(points[0].x)} ${n(points[0].y)}C${points.slice(1).map(({ x, y }) => `${n(x)} ${n(y)}`).join(" ")}`
          offset = slide.offset
        }
        const point = this.point(Math.min(end, to), offset)
        path += `L${n(point.x)} ${n(point.y)}`
      } else {
        const { dx, dy, radius, right } = segment
        const own = right ? radius - offset : radius + offset
        const [nx, ny] = right ? [-dy, dx] : [dy, -dx]
        const center = { x: segment.from.x + nx * radius, y: segment.from.y + ny * radius }
        path += `A${n(own)} ${n(own)} 0 0 ${right ? 1 : 0} ${n(center.x + dx * own)} ${n(center.y + dy * own)}`
      }
    }
    return path
  }
}
