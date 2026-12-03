// opencode-anthropic-identity: the system-block identity injector for the
// anthropic lane. The Anthropic OAuth surface (the claude.ai /connect
// credentials) only serves requests whose first system text block is the
// Claude Code identity line; OpenCode's anthropic requests carry the agent
// system as a plain string, so every claude-5.x request is rejected with a
// 429 rate_limit_error whose body is literally "Error".
//
// This plugin registers the session request hooks (context, compaction,
// generate, title) and unshifts the identity block into the assembled
// system immediately before model dispatch. Idempotent: a system already
// carrying the identity first is left alone. Fail-fast: registration and
// injection errors propagate by throwing (the host error channel) so no
// request ever passes through un-injected and the plugin never loads
// half-registered.
import { injectIdentity } from "./src/inject.js"

const injectSystem = (event) => {
  const result = injectIdentity(event)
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
