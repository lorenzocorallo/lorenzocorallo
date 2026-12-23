import { mkdir, readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { drawHours } from "./src/hours.ts"
import { drawMap } from "./src/map.ts"
import { collect, type Metrics } from "./src/metrics.ts"
import { drawPulls } from "./src/pulls.ts"
import { writeReadme } from "./src/readme.ts"
import { drawShare } from "./src/share.ts"
import { DESKTOP, PHONE } from "./src/svg.ts"

const here = import.meta.dirname
const out = join(here, "out")
const cache = join(here, ".cache")
const metricsFile = join(cache, "metrics.json")
await Promise.all([mkdir(out, { recursive: true }), mkdir(cache, { recursive: true })])

// --cached redraws from the last collected metrics: handy while working on the design.
let metrics: Metrics
if (process.argv.includes("--cached")) {
  metrics = JSON.parse(await readFile(metricsFile, "utf8"))
} else {
  metrics = await collect(join(cache, "repos"), console.log)
  await writeFile(metricsFile, JSON.stringify(metrics, null, 1))
}

for (const [name, draw] of Object.entries({ map: drawMap, share: drawShare, hours: drawHours, pulls: drawPulls })) {
  await writeFile(join(out, `${name}-light.svg`), draw(metrics, DESKTOP, "light"))
  await writeFile(join(out, `${name}-dark.svg`), draw(metrics, DESKTOP, "dark"))
  await writeFile(join(out, `${name}-phone.svg`), draw(metrics, PHONE, "auto"))
}
await writeFile(join(here, "..", "README.md"), writeReadme(metrics))
console.log(`Drew ${metrics.commits} commits`)
