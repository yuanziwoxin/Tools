# Convenience shortcuts for repository tasks. Requires Node.js 18+.
# Usage: make <target> [TOOL=<tool>] [VERSION=<bump|semver>] [TAG=<tool>@v<semver>]

.PHONY: help check test notes release

help:
	@echo "Targets:"
	@echo "  check                     Validate repository layout, VERSION files and README index"
	@echo "  test                      Run unit tests for the release tooling"
	@echo "  notes TAG=<tool>@v<semver> Print release notes for a tag"
	@echo "  release TOOL=<tool> VERSION=<bump|semver> [PUSH=1]  Release a tool (add DRY=1 for a dry run)"

check:
	node scripts/release.mjs check

test:
	node --test tests/*.test.mjs */tests/*.test.mjs

notes:
	@test -n "$(TAG)" || (echo "usage: make notes TAG=<tool>@v<semver>" && exit 1)
	node scripts/release.mjs notes "$(TAG)"

release:
	@test -n "$(TOOL)" -a -n "$(VERSION)" || (echo "usage: make release TOOL=<tool> VERSION=<bump|semver> [PUSH=1] [DRY=1]" && exit 1)
	node scripts/release.mjs "$(TOOL)" "$(VERSION)" $(if $(DRY),--dry-run,) $(if $(PUSH),--push,)
