# How the metro line is drawn

`main.ts` reads my public git history, draws four pictures into `out/` and writes the profile README. It has no dependencies: Node 24 or later and git are enough. [A workflow](../.github/workflows/linea-corallo.yml) runs it twice a day.

```sh
node linea-corallo/main.ts            # clone, count, draw (about a minute, needs `gh auth login` or GITHUB_TOKEN)
node linea-corallo/main.ts --cached   # redraw from the last count, to work on the design
```

## What is counted

- **Only public repositories.** Private ones are dropped as soon as the API returns them, whatever the token can see.
- **Commits** are the ones I authored on each default branch, without merges, each counted once.
- **Stops** are the 25 repositories where I have the most commits, plus the very first one, in the order I got there. A language has a dot when at least 12% of my commits at that stop touched it.
- **My share of PoliNetwork** comes from `git blame` on every source file of every active public repository, including those I never touched. Blank lines, lockfiles, generated files, data, migrations and prose are left out.
- **The night** is 00:30 to 05:30 in Milan, when the metro does not run.
- **Pull requests** are timed from opening to merging, over all the public ones that were merged.

Thresholds, lanes and exclusions are in [`config.ts`](./config.ts).

## Things to know before changing it

- GitHub rewrites `<picture>` sources for readers who force a theme and drops their `max-width`. That is why the phone picture follows the colour scheme by itself and comes first: see [`src/readme.ts`](./src/readme.ts).
- SVGs in a README cannot load fonts, so a subset of [Archivo](https://github.com/Omnibus-Type/Archivo) (90% width, weights 500 and 700, [OFL](./fonts/OFL.txt)) is embedded in each one. `fonts/widths.json` holds its advance widths, used to wrap text.
- Lane colours and their order keep neighbouring stripes distinguishable with the common forms of colour blindness, in both themes.
