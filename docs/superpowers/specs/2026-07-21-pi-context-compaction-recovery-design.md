# Pi Context Compaction Recovery Design

Date: 2026-07-21
Status: approved for implementation

## Problem

Proma 0.15.7 can surface a terminal `prompt_too_long` error even though Pi immediately compacts the same session and continues working in the background. In the observed `gpt-5.6-sol` run, the accepted request used 369,878 input-context tokens in a 372,000-token window. Five subsequent tool results added roughly 7,629 tokens, so the next provider request overflowed. Pi recovered after compaction, but Proma had already emitted the failed assistant message and terminal result to the UI.

Proma also tells users that Pi compacts near 77.5% of the model window, while the adapter passes only `compaction: { enabled: true }`. Neither matches Codex's recommended default auto-compaction threshold of 90% of the active input window: Pi's fixed 16,384-token reserve triggers near 95.6% for a 372,000-token model, while the UI's historical 77.5% value compacts unnecessarily early.

## Goals

1. Keep Proma's displayed compaction threshold and Pi runtime settings consistent.
2. Do not expose a recoverable overflow as a terminal UI error.
3. Continue streaming and persisting messages produced after overflow compaction.
4. Preserve non-retryable terminal errors and normal native retry behavior.
5. Avoid duplicate tool execution or replay of the original user prompt.

## Non-goals

- Reimplement Pi's context estimator in Proma.
- Vendor-patch Pi inside the Proma repository.
- Replace the currently running `/Applications/Proma.app` during this work.
- Push branches or create a live GitHub PR without separate authorization.

## Architecture

### Shared compaction policy

Define the target compaction trigger ratio once in `@proma/shared`. The Pi adapter and Pi sessions in `ContextUsageBadge` consume that value; Claude sessions retain the legacy UI warning policy (`0.775 × 80%`) unchanged.

For an active model input window `W` and Codex-recommended trigger ratio `R = 0.90`, Proma passes:

```text
reserveTokens = ceil(W × (1 - R))
```

For the observed `gpt-5.6-sol` Codex OAuth profile (`W = 372,000`), this yields a reserve of 37,200 tokens and a trigger at 334,800 tokens. If the active profile reports a different input window, the same 90% rule applies to that resolved window. Existing Pi defaults remain responsible for `keepRecentTokens` unless a test proves Proma must override it. This percentage is an early-warning policy, not the overflow guarantee; Pi's mid-loop provider-call preflight remains responsible for compacting after actual tool results are appended.

### Recovery-aware terminal gate

Replace the retry-only terminal gate with a small recovery-aware state machine. It tracks a deferred assistant error and deferred terminal result until the Pi session settles.

Event behavior:

- `message_end(error)`: defer the converted assistant error.
- `agent_end(willRetry=true)`: suppress the error and result because native retry continues.
- every `agent_end(willRetry=false)`: capture its converted result but do not emit it yet, because Pi may still compact or continue before session settlement.
- `compaction_start`: mark recovery active and keep the candidate terminal pair suppressed.
- successful `compaction_end` followed by continued output: discard the stale overflow candidate.
- later successful `agent_end`: replace the stale candidate with the successful result, still held until settlement.
- `agent_settled`: if interrupting, discard all terminal state; otherwise emit the final captured error/result exactly once.

`agent_settled` is the only session-level terminal emission boundary. The queue remains open until the existing prompt promise settles. Compaction lifecycle messages continue to map to Proma's `compacting` and `compact_boundary` system messages. Pi runtime is excluded from Proma's outer prompt-too-long replay path, so a failed Pi recovery surfaces once instead of reopening the original prompt and risking repeated tool side effects.

### Upstream Pi boundary

Proma does not own the missing mid-loop preflight. A separate Pi change will compact after a tool batch and before the next provider call. Proma's gate remains necessary for compatibility with old Pi versions and genuine provider-side overflows.

## Data flow

```text
assistant tool call
→ tool results appended
→ Pi pre-next-turn compaction check
→ compact if above threshold
→ next provider call uses compacted context
→ Proma shows compacting / compact boundary
→ recovered assistant output continues normally
```

If an overflow still occurs at the provider boundary:

```text
provider overflow
→ assistant error deferred
→ Pi overflow compaction
→ same transcript continues
→ stale error/result discarded
→ recovered output reaches UI
```

## Error handling

- Success and failure results are delayed until `agent_settled`, preventing a per-run `agent_end` from terminating the UI while Pi still performs post-run compaction or continuation.
- Non-overflow, non-retryable errors are delayed only until `agent_settled`, then emitted exactly once.
- Failed or aborted compaction does not hide the terminal error.
- Native retry remains responsible for transient provider failures.
- Pi is excluded from Proma's outer prompt-too-long recovery; no outer retry may replay the original user prompt or already completed tool calls.
- An interrupt at any point before `agent_settled` discards deferred terminal state.

## Tests

BDD-focused tests must cover:

1. shared ratio produces the expected reserve for a 372,000-token window;
2. Pi UI warning policy and runtime compaction policy use the same shared constant, while Claude UI keeps its legacy warning boundary;
3. native retry suppresses an intermediate error;
4. a normal successful `agent_end` is withheld until `agent_settled` and emitted once;
5. overflow → compaction → successful continuation suppresses the stale terminal error/result and emits only the final successful result at settle;
6. overflow → failed compaction releases the original terminal error/result once;
7. ordinary non-retryable error is released at settle;
8. interrupt after `agent_end` but before `agent_settled` emits nothing;
9. Pi prompt-too-long errors cannot enter Proma's outer prompt replay;
10. recovered messages remain available after the compact boundary.

## Acceptance criteria

- The reproduced event sequence no longer ends the Proma turn at the first overflow.
- A successful recovery produces no visible terminal `prompt_too_long` assistant message.
- Genuine terminal errors remain visible.
- Focused Bun tests, repository typecheck/check commands, and an independent diff review pass.
- The PR contains no dependency upgrade, vendor patch, live deployment, or unrelated refactor.
