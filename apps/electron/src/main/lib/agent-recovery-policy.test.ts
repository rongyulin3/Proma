import { describe, expect, test } from 'bun:test'
import { isPromptTooLongOuterReplayAllowed } from './agent-recovery-policy'

describe('Agent prompt-too-long recovery policy', () => {
  test('disallows outer prompt replay for Pi while preserving Claude recovery', () => {
    expect(isPromptTooLongOuterReplayAllowed('pi')).toBe(false)
    expect(isPromptTooLongOuterReplayAllowed('claude')).toBe(true)
  })
})
