import type { AgentRuntime } from '@proma/shared'

/** Pi 在原 session 内恢复，禁止外层重放原 prompt。 */
export function isPromptTooLongOuterReplayAllowed(agentRuntime: AgentRuntime): boolean {
  return agentRuntime !== 'pi'
}
