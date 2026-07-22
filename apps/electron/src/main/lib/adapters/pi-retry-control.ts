import type { RetryAttempt } from '@proma/shared'

export type PiRetryUpdate =
  | { status: 'starting'; attempt: number; maxAttempts: number; delaySeconds: number; reason: string }
  | { status: 'attempt'; attemptData: RetryAttempt }
  | { status: 'cleared' }
  | { status: 'failed'; attemptData: RetryAttempt }

type PiNativeRetryEvent =
  | { type: 'auto_retry_start'; attempt: number; maxAttempts: number; delayMs: number; errorMessage: string }
  | { type: 'auto_retry_end'; success: boolean; attempt: number; finalError?: string }

export interface PiTerminalEmission<TAssistantMessage, TSdkMessage> {
  assistantError?: TAssistantMessage
  result: TSdkMessage
}

/**
 * Pi native retry 与溢出压缩恢复共用的终态门控。
 *
 * 失败 assistant/result 会保留到 agent_settled；若 Pi 在同一 transcript 上继续，
 * 则丢弃旧失败，只透传恢复后的终态。
 */
export function createPiRecoveryTerminalGate<TAssistantMessage, TSdkMessage>(): {
  deferAssistantError: (error: TAssistantMessage) => void
  settleAgentEnd: (input: { willRetry: boolean; result: TSdkMessage }) => PiTerminalEmission<TAssistantMessage, TSdkMessage> | undefined
  markCompactionStart: () => void
  markCompactionEnd: (succeeded: boolean) => void
  markContinuation: () => void
  releaseOnAgentSettled: () => PiTerminalEmission<TAssistantMessage, TSdkMessage> | undefined
  discard: () => void
} {
  let deferredAssistantError: TAssistantMessage | undefined
  let candidate: PiTerminalEmission<TAssistantMessage, TSdkMessage> | undefined
  let compactionSucceeded = false

  const discard = (): void => {
    deferredAssistantError = undefined
    candidate = undefined
    compactionSucceeded = false
  }

  return {
    deferAssistantError(error) {
      deferredAssistantError = error
    },
    settleAgentEnd({ willRetry, result }) {
      if (willRetry) {
        discard()
        return undefined
      }
      if (deferredAssistantError !== undefined) {
        candidate = { assistantError: deferredAssistantError, result }
        deferredAssistantError = undefined
        return undefined
      }
      discard()
      return { result }
    },
    markCompactionStart() {
      compactionSucceeded = false
    },
    markCompactionEnd(succeeded) {
      compactionSucceeded = succeeded
    },
    markContinuation() {
      if (compactionSucceeded) discard()
    },
    releaseOnAgentSettled() {
      const emission = candidate
      discard()
      return emission
    },
    discard,
  }
}

/** 将 Pi 的 native retry 生命周期转换为 Proma UI 已识别的 retry 事件。 */
export function mapPiNativeRetryEvent(
  event: PiNativeRetryEvent,
  timestamp = Date.now(),
): PiRetryUpdate[] {
  if (event.type === 'auto_retry_start') {
    const delaySeconds = event.delayMs / 1_000
    const attemptData: RetryAttempt = {
      attempt: event.attempt,
      timestamp,
      reason: event.errorMessage,
      errorMessage: event.errorMessage,
      delaySeconds,
    }
    return [
      {
        status: 'starting',
        attempt: event.attempt,
        maxAttempts: event.maxAttempts,
        delaySeconds,
        reason: event.errorMessage,
      },
      { status: 'attempt', attemptData },
    ]
  }

  if (event.success) return [{ status: 'cleared' }]
  const error = event.finalError ?? '未知错误'
  return [{
    status: 'failed',
    attemptData: {
      attempt: event.attempt,
      timestamp,
      reason: error,
      errorMessage: error,
      delaySeconds: 0,
    },
  }]
}
