// opencode-anthropic-identity: the system-block identity injector for the
// anthropic lane. The Anthropic OAuth surface (the claude.ai /connect
// credentials) only serves requests whose first system text block is the
// Claude Code identity line; un-injected claude-5.x requests are rejected
// with a 429 rate_limit_error whose body is literally "Error".
//
// Host contract (@opencode/plugin 2.4.4): session-hook events carry `model`
// as a Model.Ref object ({ providerID, id }) — a string model never occurs
// at the hook layer (it exists only post-protocol-lowering, which runs after
// the hook) — and `system` as an Array<SystemPart>, a string, or nothing.
// The lane gate is therefore model.providerID === "anthropic": anthropic
// events get the identity block unshifted into the system (missing, string,
// and array forms all handled); any other lane passes through untouched.
// Idempotent: a system already carrying the identity first is left alone.
// Fail-fast: registration and injection errors propagate by throwing (the
// host error channel) so no anthropic-lane request ever passes through
// un-injected and the plugin never loads half-registered.
import { injectSystemBlock } from "./src/inject.js"

const injectSystem = (event) => {
  if (event?.model?.providerID !== "anthropic") {
    return // another provider's lane: pass through untouched, no throw
  }
  const result = injectSystemBlock(event)
  if (!result.changed && result.reason === "system shape unrecognized") {
    throw new Error(
      `anthropic-identity: ${result.reason}; failing the request rather than passing it through un-injected`
    )
  }
}

const register = async (ctx) => {
  for (const kind of ["context", "compaction", "generate", "title"]) {
    await ctx.session.hook(kind, (event) => injectSystem(event))
  }
}

export const api = register
export default { id: "anthropic-identity", setup: register }
