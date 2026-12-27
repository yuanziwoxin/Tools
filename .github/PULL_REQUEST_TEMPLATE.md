## Summary

<!-- What does this pull request change, and why? -->

## Affected tool(s)

- [ ] `mind-map`
- [ ] `json-toolkit`
- [ ] `schedule-manager`
- [ ] repository tooling / docs

## How was this verified?

<!-- Commands you ran, browsers you checked, screenshots if relevant. -->

## Checklist

- [ ] `node scripts/release.mjs check` passes
- [ ] `node --test tests/*.test.mjs */tests/*.test.mjs` passes
- [ ] Docs updated in English and Chinese where user-facing behaviour changed
- [ ] If anything under `<tool>/src/` changed, `dist/<tool>.html` was rebuilt with `node scripts/build.mjs` and committed
- [ ] No `tmp/`, editor files or build output other than each tool's committed `dist/<tool>.html` included
- [ ] No `VERSION` bump or tag in this pull request (releases are cut by the maintainer)
