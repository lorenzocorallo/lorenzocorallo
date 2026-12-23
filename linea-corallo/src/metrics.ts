import { HIDDEN_STOPS, LANE_THRESHOLD, LANES, METRO_CLOSED, ORG, TIME_ZONE, type LaneId } from "../config.ts"
import { findPulls, findRepos } from "./github.ts"
import { checkout, livingCode, myCommits, pool, type Commit } from "./git.ts"

export type Stop = {
  repo: string
  commits: number
  first: string
  last: string
  lanes: LaneId[]
}

export type Metrics = {
  commits: number
  since: string
  /** Every stop, in the order I got there. */
  stops: Stop[]
  years: Record<string, number>
  /** Minute of the local day of every commit. */
  minutes: number[]
  closedShare: number
  org: { mine: number; total: number; repos: { name: string; mine: number; total: number }[] }
  pulls: { opened: number; merged: number; quartiles: { share: number; seconds: number }[] }
}

const clock = new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
const minuteOfDay = (date: string) => {
  const [hours, minutes] = clock.format(new Date(date)).split(":").map(Number)
  return hours * 60 + minutes
}

const byTime = (a: string, b: string) => Date.parse(a) - Date.parse(b)

export async function collect(cache: string, log: (message: string) => void): Promise<Metrics> {
  const [repos, pulls] = [await findRepos(), await findPulls()]
  log(`${repos.length} public repositories, ${pulls.length} public pull requests`)

  const history = new Map<string, Commit[]>()
  const living = new Map<string, { mine: number; total: number }>()
  await pool(repos, 6, async (repo) => {
    const dir = await checkout(repo.name, cache)
    if (!dir) return
    history.set(repo.name, await myCommits(dir))
    if (repo.name.startsWith(`${ORG}/`) && !repo.archived) living.set(repo.name, await livingCode(dir))
    log(`read ${repo.name}`)
  })

  // A commit can live in more than one repository after a move: it counts once, where it appeared first by name.
  const seen = new Set<string>()
  const all: Commit[] = []
  const stops: Stop[] = []
  for (const { name } of repos) {
    const commits = (history.get(name) ?? []).filter(({ sha }) => !seen.has(sha) && seen.add(sha))
    if (commits.length === 0) continue
    all.push(...commits)
    if (HIDDEN_STOPS.has(name)) continue
    const dates = commits.map(({ date }) => date).sort(byTime)
    const lanes = LANES.filter(({ languages }) =>
      commits.filter((commit) => commit.languages.some((language) => languages.includes(language))).length
        >= Math.max(2, commits.length * LANE_THRESHOLD))
    stops.push({ repo: name, commits: commits.length, first: dates[0], last: dates.at(-1)!, lanes: lanes.map(({ id }) => id) })
  }
  if (all.length === 0) throw new Error("No commits found: refusing to draw an empty map")
  stops.sort((a, b) => byTime(a.first, b.first))
  all.sort((a, b) => byTime(a.date, b.date))

  const years: Record<string, number> = {}
  for (const { date } of all) years[date.slice(0, 4)] = (years[date.slice(0, 4)] ?? 0) + 1

  const minutes = all.map(({ date }) => minuteOfDay(date)).sort((a, b) => a - b)
  const closed = minutes.filter((minute) => minute >= METRO_CLOSED.from && minute < METRO_CLOSED.to).length

  const orgRepos = [...living].map(([name, lines]) => ({ name: name.split("/")[1], ...lines }))
    .filter(({ total }) => total > 0).sort((a, b) => b.mine - a.mine)
  const sum = (key: "mine" | "total") => orgRepos.reduce((total, repo) => total + repo[key], 0)

  const waits = pulls.filter(({ mergedAt }) => mergedAt)
    .map(({ createdAt, mergedAt }) => (Date.parse(mergedAt!) - Date.parse(createdAt)) / 1000).sort((a, b) => a - b)

  return {
    commits: all.length,
    since: all[0].date,
    stops,
    years,
    minutes,
    closedShare: closed / all.length,
    org: { mine: sum("mine"), total: sum("total"), repos: orgRepos },
    pulls: {
      opened: pulls.length,
      merged: waits.length,
      quartiles: [0.25, 0.5, 0.75, 0.9].map((share) => ({ share, seconds: waits[Math.floor(waits.length * share)] })),
    },
  }
}
