import assert from "node:assert/strict"
import { test } from "node:test"
import { injectIdentity, CLAUDE_CODE_IDENTITY } from "../src/inject.js"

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
