import assert from "node:assert/strict"
import { test } from "node:test"
import { injectIdentity, CLAUDE_CODE_IDENTITY } from "../src/inject.js"
import identityPlugin, { api } from "../index.js"

test("string system becomes the identity-first array", () => {
  const body = { model: "claude-sonnet-5-5", system: "You are an estate agent.", messages: [] }
  const r = injectIdentity(body)
  assert.equal(r.changed, true)
  assert.deepEqual(body.system, [
    { type: "text", text: CLAUDE_CODE_IDENTITY },
    { type: "text", text: "You are an estate agent." },
  ])
})

test("array system gets the identity prepended", () => {
  const body = { model: "claude-opus-5-5", system: [{ type: "text", text: "agent" }], messages: [] }
  const r = injectIdentity(body)
  assert.equal(r.changed, true)
  assert.equal(body.system[0].text, CLAUDE_CODE_IDENTITY)
  assert.equal(body.system[1].text, "agent")
})

test("idempotent: already injected stays untouched", () => {
  const body = { model: "claude-sonnet-5-5", system: [{ type: "text", text: CLAUDE_CODE_IDENTITY }, { type: "text", text: "agent" }], messages: [] }
  const r = injectIdentity(body)
  assert.equal(r.changed, false)
})

test("missing system gets the identity alone", () => {
  const body = { model: "claude-haiku-5-5", messages: [] }
  const r = injectIdentity(body)
  assert.equal(r.changed, true)
  assert.deepEqual(body.system, [{ type: "text", text: CLAUDE_CODE_IDENTITY }])
})

test("non-claude models pass through", () => {
  const body = { model: "glm-5.3", system: "zai agent", messages: [] }
  const r = injectIdentity(body)
  assert.equal(r.changed, false)
  assert.equal(body.system, "zai agent")
})

test("non-message requests pass through", () => {
  assert.equal(injectIdentity(null).changed, false)
  assert.equal(injectIdentity({ foo: 1 }).changed, false)
})

test("the identity string alone stays a string (the exact-match passthrough)", () => {
  const body = { model: "claude-sonnet-5-5", system: CLAUDE_CODE_IDENTITY, messages: [] }
  const r = injectIdentity(body)
  assert.equal(r.changed, false)
})

// --- entrypoint load tests (index.js: the shipped plugin surface) ---

const HOOK_KINDS = ["context", "compaction", "generate", "title"]

// Stub plugin ctx: records every hook registration. `failOn` makes the stub
// reject one kind, exercising the registration failure path.
const makeCtx = (failOn) => {
  const registered = {}
  const ctx = {
    session: {
      hook: async (kind, handler) => {
        if (failOn === kind) throw new Error(`stub: registration of ${kind} failed`)
        registered[kind] = handler
      },
    },
  }
  return { ctx, registered }
}

test("the entrypoint default export is { id, setup }", () => {
  assert.deepEqual(identityPlugin, { id: "anthropic-identity", setup: api })
  assert.equal(typeof identityPlugin.setup, "function")
})

test("setup registers all four session hook kinds", async () => {
  const { ctx, registered } = makeCtx()
  await identityPlugin.setup(ctx)
  assert.deepEqual(Object.keys(registered).sort(), [...HOOK_KINDS].sort())
  for (const kind of HOOK_KINDS) assert.equal(typeof registered[kind], "function")
})

test("a hook registration failure rejects setup (no silent partial registration)", async () => {
  const { ctx, registered } = makeCtx("compaction")
  await assert.rejects(identityPlugin.setup(ctx), /registration of compaction failed/)
  assert.deepEqual(Object.keys(registered), ["context"])
})

test("the session hook injects the identity into a system array", async () => {
  const { ctx, registered } = makeCtx()
  await identityPlugin.setup(ctx)
  const event = { model: "claude-sonnet-5-5", system: [{ type: "text", text: "agent" }], messages: [] }
  await registered.generate(event)
  assert.equal(event.system[0].text, CLAUDE_CODE_IDENTITY)
  assert.equal(event.system[1].text, "agent")
})

test("the session hook routes string systems through injectIdentity", async () => {
  const { ctx, registered } = makeCtx()
  await identityPlugin.setup(ctx)
  const event = { model: "claude-sonnet-5-5", system: "You are an estate agent.", messages: [] }
  await registered.generate(event)
  assert.deepEqual(event.system, [
    { type: "text", text: CLAUDE_CODE_IDENTITY },
    { type: "text", text: "You are an estate agent." },
  ])
})

test("the session hook injects the identity when system is missing", async () => {
  const { ctx, registered } = makeCtx()
  await identityPlugin.setup(ctx)
  const event = { model: "claude-haiku-5-5", messages: [] }
  await registered.generate(event)
  assert.deepEqual(event.system, [{ type: "text", text: CLAUDE_CODE_IDENTITY }])
})

test("a malformed system payload rejects the hook instead of skipping", async () => {
  const { ctx, registered } = makeCtx()
  await identityPlugin.setup(ctx)
  const event = { model: "claude-sonnet-5-5", system: { type: "text", text: "agent" }, messages: [] }
  await assert.rejects(async () => registered.generate(event), /unrecognized/)
})
