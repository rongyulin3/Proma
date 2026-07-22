import { describe, expect, test } from 'bun:test'
import { createPiRecoveryTerminalGate, mapPiNativeRetryEvent } from './pi-retry-control'

describe('Pi recovery terminal gate', () => {
  test('withholds a normal success until agent_settled and emits it once', () => {
    const gate = createPiRecoveryTerminalGate<string, string>()

    expect(gate.settleAgentEnd({ willRetry: false, result: 'success result' })).toBeUndefined()
    expect(gate.releaseOnAgentSettled()).toEqual({ result: 'success result' })
    expect(gate.releaseOnAgentSettled()).toBeUndefined()
  })

  test('suppresses a stale retry error and emits the recovered success once at agent_settled', () => {
    const gate = createPiRecoveryTerminalGate<string, string>()
    gate.deferAssistantError('temporary 529')

    expect(gate.settleAgentEnd({ willRetry: true, result: 'failed retry result' })).toBeUndefined()
    expect(gate.settleAgentEnd({ willRetry: false, result: 'recovered result' })).toBeUndefined()
    expect(gate.releaseOnAgentSettled()).toEqual({ result: 'recovered result' })
    expect(gate.releaseOnAgentSettled()).toBeUndefined()
  })

  test('suppresses an overflow and emits only the recovered success once at agent_settled', () => {
    const gate = createPiRecoveryTerminalGate<string, string>()
    gate.deferAssistantError('prompt too long')

    expect(gate.settleAgentEnd({ willRetry: false, result: 'overflow result' })).toBeUndefined()
    gate.markCompactionStart()
    gate.markCompactionEnd(true)
    gate.markContinuation()
    expect(gate.settleAgentEnd({ willRetry: false, result: 'recovered result' })).toBeUndefined()
    expect(gate.releaseOnAgentSettled()).toEqual({ result: 'recovered result' })
    expect(gate.releaseOnAgentSettled()).toBeUndefined()
  })

  test('releases the original terminal pair once when compaction fails', () => {
    const gate = createPiRecoveryTerminalGate<string, string>()
    gate.deferAssistantError('prompt too long')

    expect(gate.settleAgentEnd({ willRetry: false, result: 'overflow result' })).toBeUndefined()
    gate.markCompactionStart()
    gate.markCompactionEnd(false)
    expect(gate.releaseOnAgentSettled()).toEqual({
      assistantError: 'prompt too long',
      result: 'overflow result',
    })
    expect(gate.releaseOnAgentSettled()).toBeUndefined()
  })

  test('releases an ordinary terminal error once when the agent settles', () => {
    const gate = createPiRecoveryTerminalGate<string, string>()
    gate.deferAssistantError('persistent 529')

    expect(gate.settleAgentEnd({ willRetry: false, result: 'failed result' })).toBeUndefined()
    expect(gate.releaseOnAgentSettled()).toEqual({
      assistantError: 'persistent 529',
      result: 'failed result',
    })
    expect(gate.releaseOnAgentSettled()).toBeUndefined()
  })

  test('emits nothing when interrupt discards a captured terminal candidate before agent_settled', () => {
    const gate = createPiRecoveryTerminalGate<string, string>()
    gate.deferAssistantError('cancelled error')

    expect(gate.settleAgentEnd({ willRetry: false, result: 'cancelled result' })).toBeUndefined()
    gate.discard()
    expect(gate.releaseOnAgentSettled()).toBeUndefined()
  })

  test('maps Pi native retry lifecycle to Proma retry UI events', () => {
    expect(mapPiNativeRetryEvent({
      type: 'auto_retry_start', attempt: 2, maxAttempts: 8, delayMs: 4_000, errorMessage: '529 overloaded',
    }, 123)).toEqual([
      { status: 'starting', attempt: 2, maxAttempts: 8, delaySeconds: 4, reason: '529 overloaded' },
      { status: 'attempt', attemptData: { attempt: 2, timestamp: 123, reason: '529 overloaded', errorMessage: '529 overloaded', delaySeconds: 4 } },
    ])
    expect(mapPiNativeRetryEvent({ type: 'auto_retry_end', success: true, attempt: 2 }, 123)).toEqual([{ status: 'cleared' }])
  })
})
