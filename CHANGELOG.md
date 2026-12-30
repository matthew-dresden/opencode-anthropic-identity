# Changelog

## [1.6.0] - 2026-12-30

### Added

- the dispatch listener and the automerge plane's release emission (AzDO #3249) (#25)

### Maintenance

- correct the custody prose to the srs model of record - the repo-level pair feeds the dispatch mint (#26)
- pin every action to a commit SHA and align the verdict gate's required checks (AzDO #3114) (#23)
- port the never-skip gate redesign (pull_request-only, kit pin 9971afac) (#21)
- the verdict-gate resolve-test steps ride GITHUB_TOKEN, not the anonymous quota (the csm #34 precedent shape) (#20)
- bind the kit pin - advance to fc6b650 and add the gate-pin binding test (zai #33 adjudication follow-up) (#19)
- the kit caller grants its nested jobs' contents:read request (AzDO #2961) (#17)
- v1.5.0 (#14)

## [1.5.0] - 2026-12-14

### Maintenance

- the automerge arms only on a verdict marker attesting the current head (AzDO #3115) (#13)
- the disarm mutation rides gh's typed field (-F), not the raw field (-f) (#15)
- the release flow rides the shared kit's reusable workflow (AzDO #2962) (#16)

## [1.4.0] - 2026-12-13

### Maintenance

- the caller rides pull_request - pull_request_target is platform-blocked (#11)

## [1.3.0] - 2026-12-13

### Maintenance

- add the release kit verdict gate caller (AzDO #2979) (#9)

## [1.2.1] - 2026-12-13

### Fixed

- the pre-push secret scan is scoped to the pushed range (AzDO 2982) (#7)

## [1.2.0] - 2026-12-06

### Maintenance

- report actionlint on every PR and add CODEOWNERS and a verdict-gate PR template (#5)

## [1.1.1] - 2026-12-03

### Fixed

- the hook installer skips the packed/install context (the .git guard) (#2)

## [1.1.0] - 2026-11-29

### Maintenance

- land the F2/F3 fleet standard (CI, security, release pipeline, dependabot, githooks, license kit)

## [1.0.1] - 2026-11-28

### Maintenance

- ci: the test and lint jobs (the repo bootstrap)

## [1.0.0] - 2026-11-28

### Added

- feat: the anthropic identity injector (the Claude Code system block the OAuth surface requires)
