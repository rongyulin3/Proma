import { describe, expect, test } from 'bun:test'
import {
  calculatePiCompactionReserveTokens,
  calculatePiCompactionThresholdTokens,
  isNearPiCompactionThreshold,
} from './index'

describe('Pi 上下文压缩策略', () => {
  test('Given 372K input window When calculating Codex compaction policy Then reserve is 37200 and threshold is 334800', () => {
    expect(calculatePiCompactionReserveTokens(372_000)).toBe(37_200)
    expect(calculatePiCompactionThresholdTokens(372_000)).toBe(334_800)
  })

  test('Given invalid context window When calculating Pi compaction policy Then helpers return no policy', () => {
    expect(calculatePiCompactionReserveTokens(undefined)).toBeUndefined()
    expect(calculatePiCompactionReserveTokens(0)).toBeUndefined()
  })

  test('Given usage crosses 80 percent of Pi compaction threshold When checking warning Then shared policy returns true', () => {
    expect(isNearPiCompactionThreshold(267_840, 372_000)).toBe(true)
  })
})
