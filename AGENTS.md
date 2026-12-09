# AGENTS.md

## Agent skills

### Issue tracker

Issues and specs are tracked as local markdown files under `.scratch/<feature-slug>/` in this repo. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary — `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout — `CONTEXT.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Documentation

Compatibility sections in `README.md` and `GUIDE.md` name only the latest verified combination (DSH Desktop, DSH runtime, cordis). On a host upgrade, replace that combination in place. `peerDependencies` in `package.json` is the source of truth for the allowed range; the docs name the verified baseline, not the full range.
