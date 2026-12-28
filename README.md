# opencode-anthropic-identity

opencode v2 plugin: injects the Claude Code identity system block into
anthropic-lane requests so the Anthropic OAuth surface serves them.

The Anthropic OAuth surface (the claude.ai /connect credentials) only serves
requests whose first system text block is exactly the Claude Code identity
line. Un-injected claude-5.x requests are rejected with a 429
rate_limit_error whose body is literally "Error". This plugin registers the
session request hooks (context, compaction, generate, title) and unshifts
the identity block into the assembled system immediately before model
dispatch.

Host contract (@opencode/plugin 2.4.4): hook events carry `model` as a
Model.Ref object (`{ providerID, id }`) — a string model never occurs at the
hook layer (it exists only post-protocol-lowering, which runs after the
hook) — and `system` as an Array<SystemPart>, a string, or nothing. The lane
gate is `model.providerID === "anthropic"`: anthropic events are injected
whatever the model id, and every other lane passes through untouched.
Idempotent.

Fail-fast behavior:

- Registration failures propagate the host's own error unwrapped; the
  plugin never loads half-registered.
- An anthropic-lane event whose system shape the injector cannot recognize
  (e.g. a number, or a bare object where an array was expected) throws a
  plain `Error`:

  ```text
  Error: anthropic-identity: system shape unrecognized; failing the request rather than passing it through un-injected
  ```

  The request fails loudly rather than passing through un-injected.

Community context: the same gate is why claude-auth-proxy, CLIProxyAPI, and
the PERMANENT-opencode-anthropic-oauth-fix projects all inject the identity.

## Development

```sh
npm test            # node --test over the suite
npm run lint        # node --check over every shipped source (same as CI)
npm run check:tarball
npm run check:license
```

Zero runtime dependencies. Node >= 20.

## Provenance and disclosure

- Original work by Matthew Dresden; Apache-2.0 (see `LICENSE` and `NOTICE`).
- No credential material ships in this package: the identity line is a
  public, community-documented constant, and nothing else is embedded.

## Repository controls

- **CODEOWNERS** (`.github/CODEOWNERS`): `@matthew-dresden` owns every path (`*`) and has explicit rules for these guarded paths: `.github/`, `package.json`, `ci/`, `scripts/`, `.gitleaks.toml`, `githooks/`, and `scripts/security/`. CODEOWNERS routes review requests to the owner (GitHub does not request a review from a pull request's own author); the security kit is described in [`scripts/security/README.md`](./scripts/security/README.md). It blocks a merge only when "Require review from Code Owners" is enabled in branch protection, a setting configured outside this repository's files. A test (`tests/repo-controls.test.mjs`) fails if an explicit rule names a path that no longer exists.
- **Pull request template** (`.github/PULL_REQUEST_TEMPLATE.md`): the verdict gate. A PR stays draft until the code, test, doc, security, and changes-manifest judge verdicts all cover the current head. Any new commit voids prior verdicts. This is process policy: a merge needs a registered verdict-marker approval from an authorized actor plus green required checks, never green CI alone. The marker registry is declared by the repository owner, not by this repository. Which checks are required, and whether a verdict approval is technically enforced, is configured in the repository's branch protection settings, not by this repository's files.
- **Automerge gate** (`.github/workflows/automerge.yml` with `scripts/automerge-gate.mjs`): the arming-point check for that verdict-gate policy. The Automerge workflow enables a pull request's auto-merge only after the gate finds the declared writer's latest marker comment carrying the marker string (`VERDICT-PANEL: APPROVED`) and the pull request's current head sha; a stale-head or absent verdict is one typed refusal line and disarms an armed auto-merge, and an undeclared writer fails closed. The declared writer is the `RELEASE_JUDGE_BOT_LOGIN` repository variable, declared by the repository owner outside this repository's files. Check-greenness at merge time stays with branch protection's required checks.
- **Dependabot Auto-merge** (`.github/workflows/dependabot-auto-merge.yml`): the Dependabot plane rides the `pull_request` trigger behind the author no-op gate (the pull request's author must be `dependabot[bot]` - an unforgeable identity that covers every genuine Dependabot pull request including a human's extra push to the branch; a head-branch-name clause would be forgeable by naming any branch `dependabot/**` - and drafts are refused). It does not use `pull_request_target`, which GitHub blocks in public repositories without an explicit Actions event policy and which startup-fails a workflow with zero jobs on every non-Dependabot pull request since 2026-12-02; the workflow's `permissions` block raises the read-only token a Dependabot-triggered `pull_request` run gets by default. When a Dependabot pull request lands, the workflow's closed path emits the `release-merge` `repository_dispatch` that wakes the release dispatch listener (AzDO #3249) - the recursion rule's documented exception, gated to the automation mergers (GitHub's auto-merge system merges with no user at all; a human's manual merge never emits).
- **Status checks this repository's workflows report**, by workflow file:
  - `.github/workflows/ci.yml`: `pr-title`, `lint`, `build`, `test`, `license-check`, `tarball-check`, `version-immutability`
  - `.github/workflows/security.yml`: `gitleaks full-history scan`
  - `.github/workflows/actionlint.yml`: `actionlint` (runs on every pull request with no path filter, so it always reports)
  - `.github/workflows/automerge.yml`: `enable-automerge`
  - `.github/workflows/dependabot-auto-merge.yml`: `dependabot-auto-merge`, `emit-release-dispatch`
  - `.github/workflows/verdict-gate.yml`: `verdict-gate` (the release kit's dual-gate merge check, fail-closed until the owner declares the verdict writer and the judge panel posts a verdict attesting the current head)
    The gate's `required-checks` input is kept aligned with the contexts main's branch protection requires as observed on 2026-12-21, except the three the gate cannot attest by construction - `verdict-gate` (its own run is in flight), `version-immutability` (skipped by design on release-bot PRs) and `CodeQL` (which concluded `neutral` on 19 of the 48 release pull requests that carry a CodeQL check run across the seven fleet repositories; the gate action refuses every conclusion but success while branch protection counts `neutral` as passing) - and it includes the CodeQL default-setup `Analyze (...)` contexts, which no workflow file emits; a protection change needs a matching change to the input.

  This list covers only checks defined in this repository's workflows, and some are skipped by design (for example on draft pull requests, for Dependabot or release-bot authors, or on push events), so these checks do not all run on every pull request. This list does not say which of them are required; that is configured in branch protection settings. A test (`tests/repo-controls.test.mjs`) fails if this list drifts from the job names in the workflow files.

## License

Apache-2.0
