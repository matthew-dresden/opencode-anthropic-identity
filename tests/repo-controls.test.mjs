// Repository controls: CODEOWNERS, the pull request template's verdict gate, the
// README "Repository controls" section, the shape of the actionlint workflow, the
// verdict-gate workflow's required-checks input mirror, and the every-workflow
// action `uses:` pin check.
//
// These are plain file assertions (no mocks): each test reads the real files in
// the working tree, so deleting or weakening a control fails here.
import { test, describe } from "node:test"
import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..")

const codeownersPath = join(repoRoot, ".github/CODEOWNERS")
const templatePath = join(repoRoot, ".github/PULL_REQUEST_TEMPLATE.md")
const workflowPath = join(repoRoot, ".github/workflows/actionlint.yml")
const readmePath = join(repoRoot, "README.md")

/** The one account that owns every path in this repository. */
const owner = "@matthew-dresden"

/** Paths whose changes must always route to the owner through an explicit CODEOWNERS rule. */
const guardedPaths = [
  "/.github/",
  "/.gitleaks.toml",
  "/githooks/",
  "/scripts/security/",
  "/scripts/",
  "/ci/",
  "/package.json",
]

/** The exact claim, in the CODEOWNERS comments and the README, about when CODEOWNERS blocks a merge. */
const blocksMergeOnlyWhen = 'It blocks a merge only when "Require review from Code Owners" is enabled in branch protection'

const fillInLabels = ["Head sha:", "CI run (exact head):", "Panel started:", "Judge session ids:"]
const judges = ["code", "test", "doc", "security", "changes-manifest"]

/** SHA-256 of the pinned actionlint v1.7.12 linux_amd64 release tarball. */
const actionlintSha256 = "8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8"

/** Parses CODEOWNERS into ordered { pattern, owners } rules, skipping blanks and comments. */
function parseCodeowners() {
  return readFileSync(codeownersPath, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"))
    .map((line) => {
      const [pattern = "", ...owners] = line.split(/\s+/)
      return { pattern, owners }
    })
}

/** Returns the body of the `## heading` section up to the next `## ` heading. */
function section(markdown, heading) {
  const lines = markdown.split("\n")
  const start = lines.findIndex((line) => line.trim() === `## ${heading}`)
  if (start === -1) return ""
  const end = lines.findIndex((line, index) => index > start && line.startsWith("## "))
  return lines.slice(start + 1, end === -1 ? undefined : end).join("\n")
}

/** Returns the checklist item (first line plus indented continuation lines) matching `opener`. */
function bullet(block, opener) {
  const lines = block.split("\n")
  const start = lines.findIndex((line) => opener.test(line))
  if (start === -1) return ""
  const end = lines.findIndex((line, index) => index > start && !/^\s+\S/.test(line))
  return lines.slice(start, end === -1 ? undefined : end).join("\n")
}

/** Normalizes a CODEOWNERS pattern to the repo-relative path it names. */
function repoRelative(pattern) {
  return pattern.replace(/^\//, "").replace(/\/$/, "")
}

/** Lines that are neither blank nor comments. */
function code(lines) {
  return lines.filter((line) => line.trim() !== "" && !line.trim().startsWith("#"))
}

/** Lines of the top-level `key:` block of a workflow, up to the next top-level key. */
function topLevelBlock(workflow, key) {
  const lines = workflow.split("\n")
  const start = lines.findIndex((line) => line.trimEnd() === `${key}:`)
  if (start === -1) return []
  const end = lines.findIndex((line, index) => index > start && /^[^\s#]/.test(line))
  return lines.slice(start + 1, end === -1 ? undefined : end)
}

const workflowDir = join(repoRoot, ".github/workflows")
const packageJsonPath = join(repoRoot, "package.json")

/** The jobs of a workflow as { id, name }, where the reported check name is `name:` when set, else the id. */
function workflowJobs(workflow) {
  const jobs = []
  for (const line of topLevelBlock(workflow, "jobs")) {
    const id = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(line)
    if (id) {
      jobs.push({ id: id[1], name: id[1] })
      continue
    }
    const explicit = /^ {4}name:\s*(.+?)\s*$/.exec(line)
    if (explicit && jobs.length > 0) jobs[jobs.length - 1].name = explicit[1].replace(/^(["'])(.*)\1$/, "$2")
  }
  return jobs
}

/**
 * Workflow file -> the check names it reports on a pull request, read from the real
 * workflow files: only workflows triggered by pull_request or pull_request_target count.
 */
function reportedChecksByWorkflow() {
  const reported = new Map()
  for (const file of readdirSync(workflowDir).filter((name) => name.endsWith(".yml")).sort()) {
    const workflow = readFileSync(join(workflowDir, file), "utf8")
    const triggers = topLevelBlock(workflow, "on").join("\n")
    assert.notEqual(triggers, "", `${file}: no block-style top-level on: key`)
    if (!/^ {2}(pull_request|pull_request_target):/m.test(triggers)) continue
    const jobs = workflowJobs(workflow)
    assert.notEqual(jobs.length, 0, `${file}: no jobs found`)
    reported.set(`.github/workflows/${file}`, jobs.map((job) => job.name))
  }
  return reported
}

/** README status-check lines: `.github/workflows/<file>` -> the backticked names listed after the colon. */
function documentedChecksByWorkflow(readmeSection) {
  const documented = new Map()
  for (const line of readmeSection.split("\n")) {
    const entry = /^\s+- `(\.github\/workflows\/[^`]+)`: (.+)$/.exec(line)
    if (entry) documented.set(entry[1], [...entry[2].matchAll(/`([^`]+)`/g)].map((match) => match[1]))
  }
  return documented
}

/** Lines of one job (by id) of a workflow, from its `  id:` line to the next job. */
function jobBlock(workflow, id) {
  const lines = topLevelBlock(workflow, "jobs")
  const start = lines.findIndex((line) => line === `  ${id}:`)
  if (start === -1) return ""
  const end = lines.findIndex((line, index) => index > start && /^ {2}[A-Za-z0-9_-]+:\s*$/.test(line))
  return lines.slice(start, end === -1 ? undefined : end).join("\n")
}

/** The raw text blocks of the steps of a job block. */
function stepsOf(job) {
  const stepsAt = job.search(/^ {4}steps:\s*$/m)
  if (stepsAt === -1) return []
  return job
    .slice(stepsAt)
    .split(/^ {6}- /m)
    .slice(1)
}

/** `if:` and `continue-on-error:` keys, at job or step level, in non-comment lines. */
function gatingKeys(text) {
  return text.split("\n").filter((line) => /^\s*(-\s+)?(if|continue-on-error)\s*:/.test(line))
}

describe("CODEOWNERS routes every path, and the guarded baseline paths explicitly, to the owner", () => {
  test("the file exists", () => {
    assert.equal(existsSync(codeownersPath), true)
  })

  test("every rule has a pattern and at least one owner, and the only owner is the repository owner", () => {
    const rules = parseCodeowners()
    assert.ok(rules.length > 0)
    for (const rule of rules) {
      assert.ok(rule.owners.length > 0, `rule "${rule.pattern}" has no owner`)
      assert.deepEqual(
        rule.owners.filter((candidate) => candidate !== owner),
        [],
        `rule "${rule.pattern}" names an owner other than ${owner}`,
      )
    }
  })

  test("the default rule for * exists once and is the first rule, because the last match wins", () => {
    const rules = parseCodeowners()
    assert.equal(rules.filter((rule) => rule.pattern === "*").length, 1)
    assert.equal(rules[0]?.pattern, "*")
  })

  for (const guarded of guardedPaths) {
    test(`guarded path ${guarded} has an explicit rule`, () => {
      assert.ok(parseCodeowners().map((rule) => rule.pattern).includes(guarded))
    })
  }

  test("the comments say CODEOWNERS routes review requests and only blocks a merge when branch protection requires Code Owners review", () => {
    const text = readFileSync(codeownersPath, "utf8").replace(/\n# /g, " ")
    assert.match(text, /CODEOWNERS routes review requests to the owner/)
    assert.ok(text.includes("GitHub does not request a review from a pull request's own author"))
    assert.ok(text.includes(blocksMergeOnlyWhen))
    assert.doesNotMatch(text, /this (file|change) (does not|doesn't) (change|make)/i)
  })

  test("a broader directory rule comes before every narrower rule inside it, because the last match wins", () => {
    const patterns = parseCodeowners().map((rule) => rule.pattern)
    for (const [broaderAt, broader] of patterns.entries()) {
      if (!broader.endsWith("/")) continue
      for (const [narrowerAt, narrower] of patterns.entries()) {
        if (narrower !== broader && narrower.startsWith(broader)) {
          assert.ok(broaderAt < narrowerAt, `${broader} must come before ${narrower}`)
        }
      }
    }
    assert.ok(patterns.indexOf("/scripts/") < patterns.indexOf("/scripts/security/"))
  })

  test("the ordering claim in the comments matches the file", () => {
    const text = readFileSync(codeownersPath, "utf8").replace(/\n# /g, " ")
    assert.ok(text.includes("The security kit below is narrower than /scripts/ and so comes after it."))
  })

  test("every explicit rule names a path that exists in the repository", () => {
    const missing = parseCodeowners()
      .filter((rule) => rule.pattern !== "*")
      .filter((rule) => !existsSync(join(repoRoot, repoRelative(rule.pattern))))
      .map((rule) => rule.pattern)
    assert.deepEqual(missing, [])
  })
})

describe("pull request template carries the verdict gate", () => {
  /** Read per test, unconditionally, so a missing template fails with a clear ENOENT. */
  const readTemplate = () => readFileSync(templatePath, "utf8")
  const gate = () => section(readTemplate(), "Verdict gate")

  test("the file exists", () => {
    assert.equal(existsSync(templatePath), true)
  })

  for (const heading of ["## Summary", "## Verification", "## Changes manifest", "## Verdict gate"]) {
    test(`has the ${heading} section`, () => {
      assert.ok(readTemplate().includes(heading))
    })
  }

  for (const judge of judges) {
    test(`the stays-draft item of the Verdict gate names the ${judge} judge`, () => {
      const draftItem = bullet(gate(), /stays draft/i)
      assert.notEqual(draftItem, "")
      assert.match(draftItem, new RegExp(`(?<![\\w-])${judge}(?![\\w-])`, "i"))
    })
  }

  test("the stays-draft item says all five verdicts must cover the current head", () => {
    const draftItem = bullet(gate(), /stays draft/i)
    assert.match(draftItem, /stays draft until all five judge verdicts/i)
    assert.match(draftItem, /current head/i)
  })

  test("the Verdict gate states that any new commit voids prior verdicts", () => {
    const voidItem = bullet(gate(), /new commit voids/i)
    assert.notEqual(voidItem, "")
    assert.match(voidItem, /prior verdicts/i)
  })

  test("the Verdict gate states a merge needs a registered verdict-marker approval plus green required checks, never green CI alone", () => {
    const mergeItem = bullet(gate(), /verdict-marker approval/i)
    assert.notEqual(mergeItem, "")
    assert.match(mergeItem, /verdict-marker approval from an authorized actor/i)
    assert.match(mergeItem, /required checks/i)
    assert.match(mergeItem, /never green CI alone/i)
    assert.ok(
      mergeItem.includes("The registry of markers and authorized actors is declared by the repository owner outside this repository."),
    )
    assert.doesNotMatch(mergeItem, /declared verdict-marker registry/i)
  })

  for (const label of fillInLabels) {
    test(`the Verdict gate has the fill-in label ${label} as its own bullet`, () => {
      assert.ok(gate().split("\n").some((line) => line.startsWith(`- ${label}`)))
    })
  }

  test("does not invent a marker syntax", () => {
    const template = readTemplate()
    assert.notEqual(template, "")
    assert.ok(!template.includes("<!--"))
  })
})

describe("README documents the repository controls without overstating them", () => {
  const readmeSection = () => section(readFileSync(readmePath, "utf8"), "Repository controls")

  test("has a Repository controls section", () => {
    assert.notEqual(readmeSection(), "")
  })

  for (const guarded of guardedPaths) {
    test(`lists the guarded path ${guarded}`, () => {
      assert.ok(readmeSection().includes(`\`${guarded.replace(/^\//, "")}\``))
    })
  }

  test("says CODEOWNERS blocks a merge only when branch protection requires code-owner review", () => {
    const text = readmeSection()
    assert.ok(text.includes(blocksMergeOnlyWhen))
    assert.match(text, /branch protection/i)
  })

  test("does not claim the baseline can only change by reviewed pull request", () => {
    assert.notEqual(readmeSection(), "")
    assert.doesNotMatch(readmeSection(), /(may|can) only change by (a )?reviewed (pull request|PR)/i)
    assert.doesNotMatch(readmeSection(), /only change[s]? by (a )?reviewed (pull request|PR)/i)
  })

  test("names the full path of this test file", () => {
    assert.ok(readmeSection().includes("`tests/repo-controls.test.mjs`"))
  })

  test("states the verdict gate needs a verdict-marker approval, never green CI alone", () => {
    const text = readmeSection()
    assert.match(text, /verdict-marker approval from an authorized actor/i)
    assert.match(text, /never green CI alone/i)
  })

  test("makes no exhaustive claim about what branch protection enforces", () => {
    const text = readmeSection()
    assert.notEqual(text, "")
    assert.doesNotMatch(text, /enforces only/i)
    assert.doesNotMatch(text, /only enforces/i)
    assert.doesNotMatch(text, /enforces\s+(just|solely)/i)
  })

  test("says CODEOWNERS routes review requests and GitHub does not request a review from a PR's own author", () => {
    const text = readmeSection()
    assert.match(text, /CODEOWNERS routes review requests to the owner/)
    assert.ok(text.includes("GitHub does not request a review from a pull request's own author"))
    assert.match(text, /setting configured outside this repository's files/)
    assert.doesNotMatch(text, /this change (does not|doesn't) make/i)
  })

  test("documents, per workflow file, exactly the check names the pull request workflows define", () => {
    const expected = reportedChecksByWorkflow()
    assert.ok(expected.size > 0)
    const documented = documentedChecksByWorkflow(readmeSection())
    assert.deepEqual([...documented.keys()].sort(), [...expected.keys()].sort())
    for (const [file, names] of expected) {
      assert.deepEqual([...(documented.get(file) ?? [])].sort(), [...names].sort(), `README checks for ${file}`)
    }
  })

  test("the README pins the gate wording: process policy, the five-judge draft sentence, new commits void verdicts, and the not-required phrase", () => {
    const text = readmeSection().replace(/\s+/g, " ")
    assert.ok(text.includes("This is process policy: a merge needs a registered verdict-marker approval from an authorized actor"))
    assert.doesNotMatch(text, /technically enforced by this repository/i)
    assert.ok(text.includes("This list does not say which of them are required; that is configured in branch protection settings."))
    assert.doesNotMatch(text, /all of (these|them) are required/i)
    const draft = /A PR stays draft until [^.]*\./.exec(text)?.[0] ?? ""
    assert.notEqual(draft, "", "the stays-draft sentence is missing")
    assert.ok(draft.includes("verdicts all cover the current head"))
    for (const judge of judges) {
      assert.match(draft, new RegExp(`(?<![\\w-])${judge}(?![\\w-])`, "i"), `README stays-draft sentence misses the ${judge} judge`)
    }
    assert.ok(text.includes("Any new commit voids prior verdicts."))
  })

  test("says the list covers only this repository's workflows and that some checks are skipped by design", () => {
    const text = readmeSection().replace(/\s+/g, " ")
    assert.match(text, /covers only checks defined in this repository's workflows/)
    assert.match(text, /skipped by design/)
    assert.match(text, /draft/i)
    assert.match(text, /Dependabot/)
    assert.match(text, /release-bot/)
    assert.match(text, /do not all run on every pull request/)
  })

  test("says which checks are required, and whether a verdict approval is technically enforced, is configured in branch protection settings", () => {
    assert.ok(
      readmeSection().includes(
        "Which checks are required, and whether a verdict approval is technically enforced, is configured in the repository's branch protection settings, not by this repository's files.",
      ),
    )
  })
})

describe("the new test file is wired into the commands CI runs, and nothing can make a failure pass", () => {
  const testScript = () => JSON.parse(readFileSync(packageJsonPath, "utf8")).scripts?.test ?? ""

  test("npm test is exactly node --test over test files, with nothing chained after it", () => {
    assert.match(testScript(), /^node --test( tests\/[\w.-]+\.test\.mjs)+$/)
  })

  test("npm test runs tests/repo-controls.test.mjs once, and the existing identity suite", () => {
    const tokens = testScript().split(" ")
    assert.equal(tokens.filter((token) => token === "tests/repo-controls.test.mjs").length, 1)
    assert.ok(tokens.includes("tests/identity.test.mjs"), "tests/identity.test.mjs missing from the test script")
  })

  test("every test file the script names exists", () => {
    const named = testScript().split(" ").filter((token) => token.endsWith(".test.mjs"))
    assert.ok(named.length >= 2)
    assert.deepEqual(named.filter((file) => !existsSync(join(repoRoot, file))), [])
  })

  test("the ci.yml test job runs npm test once, with no if and no continue-on-error on the job or any step", () => {
    const job = jobBlock(readFileSync(join(workflowDir, "ci.yml"), "utf8"), "test")
    assert.notEqual(job, "", "ci.yml has no test job")
    assert.equal(job.split("\n").filter((line) => /^\s+run: npm test\s*$/.test(line)).length, 1)
    assert.deepEqual(gatingKeys(job), [])
  })

  test("the main-validation.yml validate job runs npm test once; its step and job are not made to pass on failure", () => {
    const job = jobBlock(readFileSync(join(workflowDir, "main-validation.yml"), "utf8"), "validate")
    assert.notEqual(job, "", "main-validation.yml has no validate job")
    const testSteps = stepsOf(job).filter((step) => /^\s*run: npm test\s*$/m.test(step))
    assert.equal(testSteps.length, 1)
    assert.deepEqual(gatingKeys(testSteps[0]), [])
    assert.doesNotMatch(job, /continue-on-error/)
    const jobConditions = gatingKeys(job).filter((line) => /^ {4}if:/.test(line))
    assert.ok(
      jobConditions.every((line) => line.includes("needs.skip-check.outputs.should_skip")),
      "a job-level if may only be the release-skip gate",
    )
  })
})

describe("actionlint workflow reports on every pull request and runs a pinned, verified tool", () => {
  const readWorkflow = () => readFileSync(workflowPath, "utf8")

  test("the file exists and is named actionlint", () => {
    assert.equal(existsSync(workflowPath), true)
    assert.match(readWorkflow(), /^name: actionlint\s*$/m)
  })

  test("pull_request is bare: no paths, branches, or types filter, so the required check always reports", () => {
    const onBlock = topLevelBlock(readWorkflow(), "on")
    const at = onBlock.findIndex((line) => /^ {2}pull_request:\s*$/.test(line))
    assert.notEqual(at, -1, "pull_request trigger missing or not bare")
    const next = code(onBlock.slice(at + 1))[0] ?? ""
    assert.match(next, /^ {2}[a-z_]+:/, "pull_request must be followed by a sibling trigger, not a filter")
  })

  test("also runs on push to main and on workflow_dispatch", () => {
    const onText = topLevelBlock(readWorkflow(), "on").join("\n")
    assert.match(onText, /^ {2}push:\s*\n {4}branches: \[main\]\s*$/m)
    assert.match(onText, /^ {2}workflow_dispatch: \{\}\s*$/m)
  })

  test("never uses pull_request_target or workflow_run", () => {
    assert.doesNotMatch(readWorkflow(), /pull_request_target/)
    assert.doesNotMatch(readWorkflow(), /workflow_run/)
  })

  test("permissions are exactly contents: read, declared once at the top level", () => {
    const workflow = readWorkflow()
    assert.equal((workflow.match(/^\s*permissions:/gm) ?? []).length, 1)
    assert.deepEqual(
      code(topLevelBlock(workflow, "permissions")).map((line) => line.trim()),
      ["contents: read"],
    )
  })

  test("the actionlint job has no job-level permissions key, so it inherits contents: read", () => {
    const jobLines = topLevelBlock(readWorkflow(), "jobs")
    assert.ok(jobLines.some((line) => /^ {2}actionlint:\s*$/.test(line)))
    assert.deepEqual(jobLines.filter((line) => /^\s*permissions:/.test(line)), [])
  })

  test("neither the job nor any step has continue-on-error or an if condition", () => {
    const workflow = readWorkflow()
    assert.deepEqual(gatingKeys(workflow), [])
    assert.ok(stepsOf(jobBlock(workflow, "actionlint")).length >= 3)
  })

  test("has exactly one job with id actionlint, with no name and no if", () => {
    const jobLines = topLevelBlock(readWorkflow(), "jobs")
    const ids = jobLines.map((line) => /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(line)?.[1]).filter(Boolean)
    assert.deepEqual(ids, ["actionlint"])
    assert.equal(jobLines.filter((line) => /^ {4}(name|if):/.test(line)).length, 0)
  })

  test("runs on a GitHub-hosted ubuntu-latest runner", () => {
    const jobLines = topLevelBlock(readWorkflow(), "jobs")
    assert.ok(jobLines.some((line) => /^ {4}runs-on: ubuntu-latest\s*$/.test(line)))
  })

  test("every uses: is pinned to a 40-hex commit SHA", () => {
    const uses = readWorkflow()
      .split("\n")
      .filter((line) => /\buses:/.test(line) && !line.trim().startsWith("#"))
    assert.ok(uses.length > 0)
    for (const line of uses) {
      assert.match(line, /uses:\s*[\w./-]+@[0-9a-f]{40}(\s|$)/, `unpinned action: ${line.trim()}`)
    }
  })

  test("checkout does not persist credentials", () => {
    const checkout = stepsOf(jobBlock(readWorkflow(), "actionlint")).find((step) => /uses: actions\/checkout@/.test(step))
    assert.ok(checkout, "checkout step missing")
    assert.match(checkout, /persist-credentials: false/)
  })

  test("the install step uses shell: bash with set -euo pipefail and verifies the pinned sha256 before extracting", () => {
    const install = stepsOf(jobBlock(readWorkflow(), "actionlint")).find((step) => /ACTIONLINT_SHA256/.test(step) && /sha256sum/.test(step))
    assert.ok(install, "install step missing")
    assert.match(install, /shell: bash/)
    assert.match(install, /set -euo pipefail/)
    assert.ok(
      install.split("\n").some((line) => line.trim() === `ACTIONLINT_SHA256: ${actionlintSha256}`),
      "pinned digest missing from install step env",
    )
    assert.match(install, /ACTIONLINT_VERSION: 1\.7\.12/)
    const lines = install.split("\n").map((line) => line.trim())
    const verifyAt = lines.indexOf('echo "${ACTIONLINT_SHA256}  actionlint.tgz" | sha256sum -c -')
    assert.notEqual(verifyAt, -1, "sha256 verification line missing, or something is chained after it")
    const extractAt = lines.findIndex((line) => line.startsWith("tar "))
    assert.notEqual(extractAt, -1, "extraction step missing")
    assert.ok(verifyAt < extractAt, "digest must be verified before extraction")
  })

  test("the install step downloads from the actionlint releases and does not rely on a checksums file", () => {
    const install = stepsOf(jobBlock(readWorkflow(), "actionlint")).find((step) => /sha256sum/.test(step))
    assert.ok(install)
    assert.match(install, /https:\/\/github\.com\/rhysd\/actionlint\/releases\/download\//)
    assert.doesNotMatch(install, /checksums/i)
  })

  test("the last step runs ./actionlint -color with shell: bash", () => {
    const steps = stepsOf(jobBlock(readWorkflow(), "actionlint"))
    const last = steps[steps.length - 1] ?? ""
    assert.match(last, /shell: bash/)
    assert.match(last, /run: \.\/actionlint -color\s*$/)
  })
})

describe("the verdict gate's required-checks input mirrors the emitted checks minus the documented exclusions plus the CodeQL default-setup Analyze (...) contexts", () => {
  const gateRequiredChecks = () => {
    const text = readFileSync(join(repoRoot, ".github/workflows/verdict-gate.yml"), "utf8")
    const match = /^ *required-checks: "([^"]+)"/m.exec(text)
    assert.ok(match, "verdict-gate.yml carries a quoted required-checks input")
    return match[1].split(",").map((name) => name.trim()).filter((name) => name !== "")
  }

  test("the gate requires exactly the emitted checks minus the documented exclusions plus the CodeQL default-setup Analyze (...) contexts", () => {
    const emitted = new Set([...reportedChecksByWorkflow().values()].flat())
    // The gate cannot attest itself (its own run is in flight while it runs);
    // version-immutability is skipped by design for release-bot PRs, so no
    // verdict could attest it there; the automerge enablement checks are not
    // branch-protection required; the release emission (AzDO #3249) acts
    // only on a closed+merged Dependabot pull request, so it is skipped on
    // every open pull request - and the gate refuses every conclusion but
    // success, so a skipped conclusion must never be required. Everything
    // else every pull-request workflow
    // emits must appear in the gate's required-checks input: a new emitted
    // check without a gate update fails here instead of silently weakening
    // what a green verdict attests. The three Analyze (...) contexts are
    // platform-emitted - no workflow file emits them - and are declared in
    // the codeqlRequiredChecks constant below.
    const exclusions = new Set(["version-immutability", "enable-automerge", "dependabot-auto-merge", "verdict-gate", "emit-release-dispatch"])
    // CodeQL default setup emits these check runs from the platform's
    // configuration, not from a workflow file; main's branch protection
    // requires them, so the gate's verdict must attest them too. The CodeQL
    // summary check stays out: it concludes neutral on some release-bot pull
    // requests, and the gate action refuses every conclusion but success.
    const codeqlRequiredChecks = ["Analyze (actions)", "Analyze (javascript-typescript)", "Analyze (python)"]
    const expected = [...[...emitted].filter((name) => !exclusions.has(name)), ...codeqlRequiredChecks].sort()
    assert.deepEqual([...gateRequiredChecks()].sort(), expected)
  })

  test("the gate does not list the contexts it cannot attest by construction (itself, version-immutability, CodeQL)", () => {
    const gate = gateRequiredChecks()
    for (const name of ["verdict-gate", "version-immutability", "CodeQL"]) {
      assert.ok(!gate.includes(name), `the gate must not list ${name}`)
    }
  })

  test("the gate never skips: sole pull_request trigger with the labeled type, no issue_comment re-run, no job-level if", () => {
    const text = readFileSync(join(repoRoot, ".github/workflows/verdict-gate.yml"), "utf8")
    assert.match(text, /^ {2}pull_request:\n {4}types: \[opened, synchronize, reopened, labeled\]$/m, "the sole pull_request trigger with the labeled green-flip type is missing")
    assert.doesNotMatch(text, /^ {2}issue_comment:/m, "the privileged issue_comment re-run is retired by the trigger redesign")
    assert.doesNotMatch(text, /^ {4}if:/m, "the gate never skips: a job-level if would report Success while skipped")
  })
})

describe("every workflow action is pinned to a commit SHA (AzDO #3114)", () => {
  const PINNED_USES = /^\s*(?:- )?uses:\s*[\w./-]+@[0-9a-f]{40}\s+#\s+\S/
  const USES_KEY = /(?:^|[{,\s])["']?uses["']?\s*:/
  const TAG_REF = /[\w.-]+\/[\w./-]+@(?:v\d[\w.-]*|main|master)\b/

  test("every uses: in every .yml and .yaml workflow is a block-style <action>@<40-hex sha> followed by a trailing comment, and no tag-form action reference remains", () => {
    const offenders = []
    let examined = 0
    for (const file of readdirSync(workflowDir).filter((name) => name.endsWith(".yml") || name.endsWith(".yaml")).sort()) {
      readFileSync(join(workflowDir, file), "utf8").split("\n").forEach((line, index) => {
        if (line.trimStart().startsWith("#")) return
        const codeText = line.replace(/\s+#.*$/, "")
        if (USES_KEY.test(codeText)) {
          examined += 1
          if (!PINNED_USES.test(line)) offenders.push(`${file}:${index + 1}: ${line.trim()}`)
        }
        if (TAG_REF.test(codeText)) offenders.push(`${file}:${index + 1}: tag-form action reference: ${line.trim()}`)
      })
    }
    assert.ok(examined > 0, "no uses: lines found under .github/workflows")
    assert.deepEqual(offenders, [])
  })
})
