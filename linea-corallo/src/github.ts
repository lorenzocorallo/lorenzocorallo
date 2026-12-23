import { execFileSync } from "node:child_process"
import { LOGIN, MIN_COMMITS_ELSEWHERE, ORG } from "../config.ts"

export type Repo = { name: string; archived: boolean }
export type Pull = { createdAt: string; mergedAt: string | null }

function token(): string {
  return process.env.GITHUB_TOKEN ?? execFileSync("gh", ["auth", "token"], { encoding: "utf8" }).trim()
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** GitHub's GraphQL API answers 502 now and then on large profiles, hence the retries. */
async function graphql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  let lastError: unknown
  for (let attempt = 0; attempt < 6; attempt++) {
    if (attempt > 0) await sleep(1000 * 2 ** attempt)
    try {
      const response = await fetch("https://api.github.com/graphql", {
        method: "POST",
        headers: { authorization: `Bearer ${token()}`, "content-type": "application/json", "user-agent": "linea-corallo" },
        body: JSON.stringify({ query, variables }),
      })
      if (!response.ok) throw new Error(`GraphQL answered ${response.status}`)
      const body = (await response.json()) as { data?: T; errors?: { message: string }[] }
      if (body.errors?.length || !body.data) throw new Error(body.errors?.[0]?.message ?? "GraphQL sent no data")
      return body.data
    } catch (error) {
      lastError = error
    }
  }
  throw lastError
}

type RepoNode = { nameWithOwner: string; isPrivate: boolean; isArchived: boolean; isFork: boolean }
const REPO = "nameWithOwner isPrivate isArchived isFork"

type Page<T> = { pageInfo: { hasNextPage: boolean; endCursor: string }; nodes: T[] }

async function paginate<T>(fetchPage: (cursor: string | null) => Promise<Page<T>>): Promise<T[]> {
  const all: T[] = []
  let cursor: string | null = null
  do {
    const page: Page<T> = await fetchPage(cursor)
    all.push(...page.nodes)
    cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null
  } while (cursor)
  return all
}

/**
 * Public repositories worth reading: mine, the organisation's, and those of others where I really worked.
 * Private ones are dropped here, whatever the token can see, so nothing about them can reach the README.
 */
export async function findRepos(): Promise<Repo[]> {
  const found = new Map<string, Repo>()
  const keep = (repo: RepoNode) => {
    if (!repo.isPrivate) found.set(repo.nameWithOwner, { name: repo.nameWithOwner, archived: repo.isArchived })
  }

  const own = await paginate(async (after) =>
    (await graphql<{ user: { repositories: Page<RepoNode> } }>(
      `query($login: String!, $after: String) { user(login: $login) {
        repositories(first: 100, after: $after, ownerAffiliations: OWNER, privacy: PUBLIC) {
          pageInfo { hasNextPage endCursor } nodes { ${REPO} } } } }`,
      { login: LOGIN, after },
    )).user.repositories)
  own.filter((repo) => !repo.isFork).forEach(keep)

  const org = await paginate(async (after) =>
    (await graphql<{ organization: { repositories: Page<RepoNode> } }>(
      `query($login: String!, $after: String) { organization(login: $login) {
        repositories(first: 100, after: $after, privacy: PUBLIC) {
          pageInfo { hasNextPage endCursor } nodes { ${REPO} } } } }`,
      { login: ORG, after },
    )).organization.repositories)
  org.filter((repo) => !repo.isFork).forEach(keep)

  const { user } = await graphql<{ user: { contributionsCollection: { contributionYears: number[] } } }>(
    `query($login: String!) { user(login: $login) { contributionsCollection { contributionYears } } }`,
    { login: LOGIN },
  )
  const elsewhere = new Map<string, { repo: RepoNode; commits: number }>()
  for (const year of user.contributionsCollection.contributionYears) {
    const data = await graphql<{
      user: { contributionsCollection: { commitContributionsByRepository: { repository: RepoNode; contributions: { totalCount: number } }[] } }
    }>(
      `query($login: String!, $from: DateTime!, $to: DateTime!) { user(login: $login) {
        contributionsCollection(from: $from, to: $to) {
          commitContributionsByRepository(maxRepositories: 100) {
            repository { ${REPO} } contributions { totalCount } } } } }`,
      { login: LOGIN, from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z` },
    )
    for (const { repository, contributions } of data.user.contributionsCollection.commitContributionsByRepository) {
      const entry = elsewhere.get(repository.nameWithOwner) ?? { repo: repository, commits: 0 }
      entry.commits += contributions.totalCount
      elsewhere.set(repository.nameWithOwner, entry)
    }
  }
  for (const { repo, commits } of elsewhere.values()) if (commits >= MIN_COMMITS_ELSEWHERE) keep(repo)

  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name))
}

export async function findPulls(): Promise<Pull[]> {
  type Node = Pull & { repository: { isPrivate: boolean } }
  const pulls = await paginate(async (after) =>
    (await graphql<{ user: { pullRequests: Page<Node> } }>(
      `query($login: String!, $after: String) { user(login: $login) {
        pullRequests(first: 50, after: $after) {
          pageInfo { hasNextPage endCursor } nodes { createdAt mergedAt repository { isPrivate } } } } }`,
      { login: LOGIN, after },
    )).user.pullRequests)
  return pulls.filter((pull) => !pull.repository.isPrivate).map(({ createdAt, mergedAt }) => ({ createdAt, mergedAt }))
}
