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
// carrying the identity first is left alone.
import { injectIdentity, CLAUDE_CODE_IDENTITY } from "./src/inject.js"

const errText = (err) => (err && err.message) || String(err)

const injectSystem = (event, log) => {
  try {
    if (!event || !Array.isArray(event.system)) {
      log?.(`identity skip: system is ${event?.system === null ? "null" : typeof event?.system}`)
      return
    }
    const first = event.system.find((b) => b && b.type === "text")
    if (first && first.text === CLAUDE_CODE_IDENTITY) {
      log?.("identity: already injected")
      return
    }
    event.system.unshift({ type: "text", text: CLAUDE_CODE_IDENTITY })
    log?.(`identity: block prepended (system blocks: ${event.system.length})`)
  } catch (err) {
    log?.(`identity hook failure (passthrough): ${errText(err)}`)
  }
}

const register = async (ctx) => {
  const log = (m) => ctx.log?.(m)
  log("anthropic-identity: registering request hooks")
  for (const kind of ["context", "compaction", "generate", "title"]) {
    try {
      await ctx.session.hook(kind, (event) => injectSystem(event, log))
      log(`anthropic-identity: hook registered: ${kind}`)
    } catch (err) {
      log(`anthropic-identity: hook ${kind} failed: ${errText(err)}`)
    }
  }
}

export const api = register
export default { id: "anthropic-identity", setup: register }
