import { execFile } from "node:child_process"
import { existsSync } from "node:fs"
import { rm } from "node:fs/promises"
import { join } from "node:path"
import { promisify } from "node:util"
import { AUTHOR, AUTHOR_GIT, languageOf } from "../config.ts"

const exec = promisify(execFile)

async function git(...args: string[]): Promise<string> {
  const { stdout } = await exec("git", ["-c", "core.quotepath=off", ...args], {
    maxBuffer: 1 << 30,
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  })
  return stdout
}

export async function pool<T>(items: T[], size: number, work: (item: T) => Promise<void>): Promise<void> {
  const queue = items[Symbol.iterator]()
  await Promise.all(Array.from({ length: size }, async () => {
    for (const item of queue) await work(item)
  }))
}

/** Clones or refreshes a public repository. Returns its folder, or undefined when it has no commits. */
export async function checkout(repo: string, cache: string): Promise<string | undefined> {
  const dir = join(cache, repo.replace("/", "__"))
  for (let attempt = 1; ; attempt++) {
    try {
      if (existsSync(dir)) {
        await git("-C", dir, "fetch", "--quiet", "origin")
        await git("-C", dir, "remote", "set-head", "origin", "--auto").catch(() => {})
      } else {
        await git("clone", "--quiet", "--no-checkout", "--single-branch", `https://github.com/${repo}.git`, dir)
      }
      break
    } catch (error) {
      await rm(dir, { recursive: true, force: true })
      if (attempt === 3) throw new Error(`Could not clone ${repo}: ${(error as Error).message}`)
    }
  }
  return git("-C", dir, "rev-parse", "--verify", "--quiet", "origin/HEAD").then(() => dir, () => undefined)
}

export type Commit = { sha: string; date: string; languages: string[] }

export async function myCommits(dir: string): Promise<Commit[]> {
  const log = await git("-C", dir, "log", "origin/HEAD", "--no-merges", "--no-renames", "-i",
    `--author=${AUTHOR_GIT}`, "--name-only", "--format=%x01%H %aI")
  return log.split("\x01").slice(1).map((entry) => {
    const [head, ...paths] = entry.split("\n")
    const [sha, date] = head.split(" ")
    return { sha, date, languages: [...new Set(paths.flatMap((path) => (path && languageOf(path)) || []))] }
  })
}

export type Living = { mine: number; total: number }

/** Counts, line by line, who wrote the code that is still there today. Blank lines do not count. */
export async function livingCode(dir: string): Promise<Living> {
  const files = (await git("-C", dir, "ls-tree", "-r", "-z", "--name-only", "origin/HEAD"))
    .split("\0").filter((path) => path && languageOf(path))
  const living: Living = { mine: 0, total: 0 }
  await pool(files, 8, async (path) => {
    // Submodules and symlinks cannot be blamed.
    const blame = await git("-C", dir, "blame", "-w", "--porcelain", "origin/HEAD", "--", path).catch(() => "")
    const isMine = new Map<string, boolean>()
    let sha = ""
    let author = ""
    for (const line of blame.split("\n")) {
      if (line[0] === "\t") {
        if (!line.trim()) continue
        living.total++
        if (isMine.get(sha)) living.mine++
      } else if (/^[0-9a-f]{40} /.test(line)) sha = line.slice(0, 40)
      else if (line.startsWith("author ")) author = line.slice(7)
      else if (line.startsWith("author-mail ")) isMine.set(sha, AUTHOR.test(`${author} ${line.slice(13).split("@")[0]}`))
    }
  })
  return living
}
