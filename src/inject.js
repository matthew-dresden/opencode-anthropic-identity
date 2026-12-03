// The identity injection core (pure, no I/O): the Anthropic OAuth surface
// serves a request only when its FIRST system text block is exactly the
// Claude Code identity line. Verified empirically (2026-11-28): the array
// form with the identity block first passes; the string form with the same
// text fails; headers, UA, betas, metadata, and tool names are irrelevant.
//
// Two entry points, one per lane-detection layer:
//   - injectIdentity(body): post-protocol-lowering request bodies (model is
//     a claude- string). Gates on the model string, then delegates to
//     injectSystemBlock.
//   - injectSystemBlock(body): the system transform alone, no model gates.
//     The session-hook adapter lane-gates on the host's Model.Ref
//     (model.providerID === "anthropic") — a string model never occurs at
//     the hook layer — so the adapter needs the system handling without the
//     post-lowering model gates (the lane is the provider, not the id).
export const CLAUDE_CODE_IDENTITY = "You are Claude Code, Anthropic's official CLI for Claude."

const isPlainObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v)

export function injectSystemBlock(body) {
  if (body.system == null) {
    body.system = [{ type: "text", text: CLAUDE_CODE_IDENTITY }]
    return { changed: true, reason: "injected (no prior system)" }
  }
  if (typeof body.system === "string") {
    if (body.system === CLAUDE_CODE_IDENTITY) {
      return { changed: false, reason: "system already the identity string" }
    }
    body.system = [
      { type: "text", text: CLAUDE_CODE_IDENTITY },
      { type: "text", text: body.system },
    ]
    return { changed: true, reason: "identity prepended (string system)" }
  }
  if (Array.isArray(body.system)) {
    const first = body.system.find((b) => isPlainObject(b) && b.type === "text")
    if (first && first.text === CLAUDE_CODE_IDENTITY) {
      return { changed: false, reason: "already injected" }
    }
    body.system = [{ type: "text", text: CLAUDE_CODE_IDENTITY }, ...body.system]
    return { changed: true, reason: "identity prepended (array system)" }
  }
  return { changed: false, reason: "system shape unrecognized" }
}

export function injectIdentity(body) {
  if (!isPlainObject(body) || typeof body.model !== "string") {
    return { changed: false, reason: "not a message request" }
  }
  if (!body.model.startsWith("claude-")) {
    return { changed: false, reason: "not a claude model" }
  }
  return injectSystemBlock(body)
}
