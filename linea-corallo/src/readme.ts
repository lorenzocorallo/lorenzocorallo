import { LOGIN, ORG, TIME_ZONE } from "../config.ts"
import { describeHours } from "./hours.ts"
import { describeMap } from "./map.ts"
import type { Metrics } from "./metrics.ts"
import { describePulls } from "./pulls.ts"
import { describeShare } from "./share.ts"

/**
 * GitHub rewrites `media` on every <source> that mentions prefers-color-scheme when a reader has forced a theme,
 * and drops any other condition in it. So the phone source must not mention it (that file follows the colour scheme
 * by itself) and must come first.
 */
function picture(name: string, alt: string, href: string): string {
  const file = (variant: string) => `./linea-corallo/out/${name}-${variant}.svg`
  return `<p><a href="${href}"><picture>`
    + `<source media="(max-width: 640px)" srcset="${file("phone")}">`
    + `<source media="(prefers-color-scheme: dark)" srcset="${file("dark")}">`
    + `<img src="${file("light")}" width="100%" alt="${alt}">`
    + `</picture></a></p>`
}

export function writeReadme(metrics: Metrics): string {
  const today = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: TIME_ZONE }).format(new Date())
  return `<!-- Written by linea-corallo/main.ts. Edit that instead: changes made here are overwritten twice a day. -->

${picture("map", describeMap(metrics), `https://github.com/${LOGIN}?tab=repositories`)}

<br>

${picture("share", describeShare(metrics), `https://github.com/${ORG}`)}

<br>

${picture("hours", describeHours(metrics), `https://github.com/${LOGIN}/${LOGIN}/tree/main/linea-corallo#readme`)}

<br>

${picture("pulls", describePulls(metrics), `https://github.com/pulls?q=is%3Apr+author%3A${LOGIN}+is%3Amerged+is%3Apublic`)}

<br>

<sub>Drawn from public git history, line by line, twice a day. Last run: ${today}. <a href="./linea-corallo">How it works</a></sub>
`
}
