import { describe, expect, test } from 'bun:test'
import {
  calculatePiCompactionReserveTokens,
  calculatePiCompactionThresholdTokens,
  isNearPiCompactionThreshold,
} from './index'

describe('Pi 上下文压缩策略', () => {
  test('Given 372K context window When calculating Pi compaction policy Then reserve is 83700 and threshold is 288300', () => {
    expect(calculatePiCompactionReserveTokens(372_000)).toBe(83_700)
    expect(calculatePiCompactionThresholdTokens(372_000)).toBe(288_300)
  })

  test('Given invalid context window When calculating Pi compaction policy Then helpers return no policy', () => {
    expect(calculatePiCompactionReserveTokens(undefined)).toBeUndefined()
    expect(calculatePiCompactionReserveTokens(0)).toBeUndefined()
  })

  test('Given usage crosses 80 percent of Pi compaction threshold When checking warning Then shared policy returns true', () => {
    expect(isNearPiCompactionThreshold(230_640, 372_000)).toBe(true)
  })
})
