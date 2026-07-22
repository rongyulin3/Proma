import { describe, expect, test } from 'bun:test'
import { isContextUsageWarning } from './context-usage-warning'

describe('Context usage warning policy', () => {
  test('Given Pi runtime When usage reaches 0.9 × 80% of the context window Then warning starts at that boundary', () => {
    expect(isContextUsageWarning('pi', 719, 1_000)).toBe(false)
    expect(isContextUsageWarning('pi', 720, 1_000)).toBe(true)
  })

  test('Given Claude runtime When usage reaches legacy 0.775 × 80% of the context window Then warning starts at that boundary', () => {
    expect(isContextUsageWarning('claude', 619, 1_000)).toBe(false)
    expect(isContextUsageWarning('claude', 620, 1_000)).toBe(true)
  })

  test('Given the same token point When comparing runtimes Then Claude warns while Pi does not', () => {
    expect(isContextUsageWarning('claude', 650, 1_000)).toBe(true)
    expect(isContextUsageWarning('pi', 650, 1_000)).toBe(false)
  })
})
