import { isNearPiCompactionThreshold, type AgentRuntime } from '@proma/shared'

const CLAUDE_COMPACTION_TRIGGER_RATIO = 0.775
const WARNING_RATIO = 0.8

export function isContextUsageWarning(
  agentRuntime: AgentRuntime,
  usedTokens: number | undefined,
  contextWindow: number | undefined,
): boolean {
  if (agentRuntime === 'pi') {
    return isNearPiCompactionThreshold(usedTokens, contextWindow, WARNING_RATIO)
  }

  const threshold = contextWindow
    ? Math.floor(contextWindow * CLAUDE_COMPACTION_TRIGGER_RATIO)
    : undefined
  return Boolean(usedTokens && threshold && usedTokens / threshold >= WARNING_RATIO)
}
