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

## License

Apache-2.0
