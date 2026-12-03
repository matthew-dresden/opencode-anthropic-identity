# opencode-anthropic-identity

opencode v2 plugin: injects the Claude Code identity system block into
anthropic-lane requests so the Anthropic OAuth surface serves them.

The Anthropic OAuth surface (the claude.ai /connect credentials) only serves
requests whose first system text block is exactly the Claude Code identity
line. OpenCode's anthropic requests carry the agent system as a plain string,
so every claude-5.x request is rejected with a 429 rate_limit_error whose
body is literally "Error". This plugin registers the session request hooks
(context, compaction, generate, title) and unshifts the identity block into
the assembled system immediately before model dispatch. Idempotent; non-
claude lanes are untouched (the system injection is harmless text to any
model). Fail-fast: registration or injection failures throw, and a
claude-lane request whose system shape the injector cannot recognize fails
the request loudly rather than passing through un-injected.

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

## License

Apache-2.0
