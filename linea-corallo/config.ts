/** Everything you may want to change without touching the drawing code. */

export const LOGIN = "lorenzocorallo"
export const ORG = "PoliNetworkOrg"
export const TIME_ZONE = "Europe/Rome"

/** Matches the author of a commit on "name local-part-of-email", so no address is stored here. */
export const AUTHOR = /lorenzo[ .]?corallo/i
/** The same thing, for `git log --author` (POSIX regex, matched on "Name <email>"). */
export const AUTHOR_GIT = "lorenzo[ .]\\?corallo"

/** Milan's metro is closed in this window: minutes after midnight, local time. */
export const METRO_CLOSED = { from: 30, to: 5 * 60 + 30 }

/** Never a stop on the map. */
export const HIDDEN_STOPS = new Set([
  "lorenzocorallo/lorenzocorallo",
  "PoliNetworkArchive/botcsharp-config",
])

/** Someone else's repository is analysed only if I left at least this many commits there. */
export const MIN_COMMITS_ELSEWHERE = 3

/** A language rides along at a stop when at least this share of my commits there touched it. */
export const LANE_THRESHOLD = 0.12

export type LaneId = "js" | "py" | "ts" | "go" | "infra"

/** Lanes, from the coral line outwards. The order is part of the colour-blind check, see README. */
export const LANES: { id: LaneId; name: string; languages: string[] }[] = [
  { id: "js", name: "JavaScript", languages: ["JavaScript"] },
  { id: "py", name: "Python", languages: ["Python"] },
  { id: "ts", name: "TypeScript", languages: ["TypeScript"] },
  { id: "go", name: "Go", languages: ["Go"] },
  { id: "infra", name: "Infrastructure", languages: ["HCL", "YAML", "Shell", "Docker", "Ruby"] },
]

const EXTENSIONS: Record<string, string> = {
  ts: "TypeScript", tsx: "TypeScript", mts: "TypeScript", cts: "TypeScript",
  js: "JavaScript", jsx: "JavaScript", mjs: "JavaScript", cjs: "JavaScript",
  go: "Go", py: "Python", rs: "Rust", cs: "C#", c: "C", h: "C", cpp: "C++", java: "Java",
  kt: "Kotlin", swift: "Swift", dart: "Dart", lua: "Lua", rb: "Ruby", php: "PHP", qml: "QML",
  gd: "GDScript", sql: "SQL", css: "CSS", scss: "CSS", html: "HTML", svelte: "Svelte",
  vue: "Vue", astro: "Astro", tf: "HCL", hcl: "HCL", yml: "YAML", yaml: "YAML",
  sh: "Shell", bash: "Shell", zsh: "Shell", fish: "Shell", ps1: "Shell", dockerfile: "Docker",
}

/** Generated, vendored or pasted-in files. They would flatter the numbers. */
const NOT_CODE = new RegExp(
  [
    "(^|/)(node_modules|vendor|dist|build|out|output|coverage|data|datasets?|fixtures|generated|__generated__|drizzle|migrations|\\.agents|\\.claude|\\.cursor|skills|public)/",
    "(^|/)(pnpm-lock|package-lock|yarn|bun)\\.",
    "[.-]lock(\\.|$)|\\.min\\.|\\.gen\\.|\\.generated\\.|_pb2?\\.|routeTree|\\.d\\.ts$",
  ].join("|"),
  "i",
)
/** Tool configuration written in JavaScript does not make a project a JavaScript project. */
const TOOL_CONFIG = /(^|\/)(\.[^/]+|[^/]+\.config|[^/]*rc)\.[cm]?js$/i

export function languageOf(path: string): string | undefined {
  if (NOT_CODE.test(path) || TOOL_CONFIG.test(path)) return undefined
  const file = path.split("/").pop()!.toLowerCase()
  if (file.startsWith("dockerfile")) return "Docker"
  return file.includes(".") ? EXTENSIONS[file.split(".").pop()!] : undefined
}
