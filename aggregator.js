'use strict'

function createStore() {
  return {
    sessions: {},   // sessionId → Session
    turns: {},      // uuid → Turn (for loop detection ordering)
    stats: {
      tokensByTool:    {},
      costByProject:   {},
      costByModel:     {},
      dailyCost:       {},
      loopCandidates:  [],
    },
  }
}

function applyTurn(store, turn) {
  // Upsert session
  if (!store.sessions[turn.sessionId]) {
    store.sessions[turn.sessionId] = {
      sessionId:              turn.sessionId,
      projectName:            turn.projectName,
      projectPath:            turn.cwd,
      startTime:              turn.timestamp,
      lastActivity:           turn.timestamp,
      totalInputTokens:       0,
      totalOutputTokens:      0,
      totalCacheCreateTokens: 0,
      totalCacheReadTokens:   0,
      totalCostUsd:           0,
      turnCount:              0,
      modelsUsed:             [],
    }
  }

  const session = store.sessions[turn.sessionId]
  // Update project info from the most recent turn (cwd can change if user switches dirs)
  if (turn.cwd) {
    session.projectName = turn.projectName
    session.projectPath = turn.cwd
  }
  session.lastActivity            = turn.timestamp
  session.totalInputTokens       += turn.inputTokens
  session.totalOutputTokens      += turn.outputTokens
  session.totalCacheCreateTokens += turn.cacheCreateTokens
  session.totalCacheReadTokens   += turn.cacheReadTokens
  session.totalCostUsd           += turn.costUsd
  session.turnCount              += 1
  if (turn.model && !session.modelsUsed.includes(turn.model)) {
    session.modelsUsed.push(turn.model)
  }

  // Token attribution
  const toolKey = turn.primaryTool || '<text>'
  store.stats.tokensByTool[toolKey] =
    (store.stats.tokensByTool[toolKey] || 0) + turn.inputTokens + turn.outputTokens

  // Cost aggregates
  store.stats.costByProject[turn.projectName] =
    (store.stats.costByProject[turn.projectName] || 0) + turn.costUsd
  const modelKey = turn.model || 'unknown'
  store.stats.costByModel[modelKey] = (store.stats.costByModel[modelKey] || 0) + turn.costUsd

  // Daily cost (UTC date)
  const day = turn.timestamp.slice(0, 10)
  store.stats.dailyCost[day] = (store.stats.dailyCost[day] || 0) + turn.costUsd

  // Store turn for loop detection
  store.turns[turn.uuid] = turn
  detectLoops(store, turn)
}

function detectLoops(store, latestTurn) {
  if (!latestTurn.primaryTool) return

  // Get ordered turns for this session
  const sessionTurns = Object.values(store.turns)
    .filter(t => t.sessionId === latestTurn.sessionId && t.primaryTool)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp))

  if (sessionTurns.length < 3) return

  // Count consecutive matching the latest tool going backwards
  const tool = latestTurn.primaryTool
  let count = 0
  let startUuid = latestTurn.uuid
  for (let i = sessionTurns.length - 1; i >= 0; i--) {
    if (sessionTurns[i].primaryTool === tool) {
      count++
      startUuid = sessionTurns[i].uuid
    } else {
      break
    }
  }

  if (count < 3) return

  const existing = store.stats.loopCandidates.find(
    lc => lc.sessionId === latestTurn.sessionId && lc.toolName === tool
  )
  if (existing) {
    existing.consecutiveCount = count
    existing.startUuid = startUuid
  } else {
    store.stats.loopCandidates.push({
      sessionId:        latestTurn.sessionId,
      toolName:         tool,
      consecutiveCount: count,
      startUuid,
    })
  }
}

function getSnapshot(store) {
  return {
    sessions: Object.values(store.sessions),
    turns:    Object.values(store.turns),
    stats:    store.stats,
  }
}

module.exports = { createStore, applyTurn, getSnapshot }
