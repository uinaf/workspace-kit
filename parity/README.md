# Parity oracle

Checks in `src/` must match the normalized goldens byte-for-byte
([`test/golden-parity.test.ts`](../test/golden-parity.test.ts)).

- `legacy/`: frozen bun validators that `capture.ts` runs to produce the
  goldens. Fixes land in `src/`, never here.
- `fixtures/` is frozen. [`scenarios.ts`](scenarios.ts) changes copies of
  `green-personal/` for error cases and normalizes output.
- `goldens/`: captured legacy output. Regenerate only. Never edit by hand.

## Regenerate

Requires Bun and Git. CI skips the legacy scripts. This deletes and recreates `parity/goldens/`.

```
bun parity/capture.ts
```

Run it twice: `git diff` must stay empty.

Legacy quirks no golden can capture are pinned in
[`test/unit.test.ts`](../test/unit.test.ts). Change one only on purpose.
