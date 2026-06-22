const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createStore, applyTurn, getSnapshot } = require('../aggregator.js')

function makeTurn(overrides = {}) {
  return {
    uuid: 'turn-1',
    sessionId: 'session-1',
    parentUuid: null,
    timestamp: '2026-06-22T10:00:00.000Z',
    model: 'claude-sonnet-4-6',
    isSidechain: false,
    attributionSkill: null,
    cwd: '/Users/test/myproject',
    projectName: 'myproject',
    inputTokens: 1000,
    outputTokens: 200,
    cacheCreateTokens: 0,
    cacheReadTokens: 0,
    costUsd: 0.006,
    costApproximate: false,
    primaryTool: 'Bash',
    toolCalls: [{ name: 'Bash', id: 't1', inputKeys: ['command'], input: {} }],
    rawContent: [],
    ...overrides,
  }
}

test('creates empty store', () => {
  const store = createStore()
  const snap = getSnapshot(store)
  assert.deepEqual(snap.sessions, [])
  assert.deepEqual(snap.stats.tokensByTool, {})
})

test('applyTurn creates a new session', () => {
  const store = createStore()
  applyTurn(store, makeTurn())
  const snap = getSnapshot(store)
  assert.equal(snap.sessions.length, 1)
  assert.equal(snap.sessions[0].sessionId, 'session-1')
  assert.equal(snap.sessions[0].projectName, 'myproject')
  assert.equal(snap.sessions[0].totalInputTokens, 1000)
  assert.equal(snap.sessions[0].totalCostUsd, 0.006)
  assert.equal(snap.sessions[0].turnCount, 1)
})

test('two turns in same session accumulate tokens', () => {
  const store = createStore()
  applyTurn(store, makeTurn({ uuid: 't1' }))
  applyTurn(store, makeTurn({ uuid: 't2', inputTokens: 500, costUsd: 0.003 }))
  const snap = getSnapshot(store)
  assert.equal(snap.sessions[0].turnCount, 2)
  assert.equal(snap.sessions[0].totalInputTokens, 1500)
  assert.ok(Math.abs(snap.sessions[0].totalCostUsd - 0.009) < 0.0001)
})

test('tokensByTool aggregated by primaryTool', () => {
  const store = createStore()
  applyTurn(store, makeTurn({ primaryTool: 'Bash', inputTokens: 1000, outputTokens: 200 }))
  applyTurn(store, makeTurn({ uuid: 't2', primaryTool: 'Read', inputTokens: 500, outputTokens: 100 }))
  const snap = getSnapshot(store)
  assert.equal(snap.stats.tokensByTool['Bash'], 1200)
  assert.equal(snap.stats.tokensByTool['Read'], 600)
})

test('turns with no tool call attributed to "<text>"', () => {
  const store = createStore()
  applyTurn(store, makeTurn({ primaryTool: null, inputTokens: 400, outputTokens: 100 }))
  const snap = getSnapshot(store)
  assert.equal(snap.stats.tokensByTool['<text>'], 500)
})

test('dailyCost keyed by YYYY-MM-DD', () => {
  const store = createStore()
  applyTurn(store, makeTurn({ timestamp: '2026-06-22T10:00:00.000Z', costUsd: 0.01 }))
  applyTurn(store, makeTurn({ uuid: 't2', timestamp: '2026-06-22T22:00:00.000Z', costUsd: 0.02 }))
  const snap = getSnapshot(store)
  assert.ok(Math.abs(snap.stats.dailyCost['2026-06-22'] - 0.03) < 0.0001)
})

test('loop detection: 3 consecutive same tool flagged', () => {
  const store = createStore()
  applyTurn(store, makeTurn({ uuid: 't1', primaryTool: 'Bash', timestamp: '2026-06-22T10:00:00.000Z' }))
  applyTurn(store, makeTurn({ uuid: 't2', primaryTool: 'Bash', timestamp: '2026-06-22T10:01:00.000Z' }))
  applyTurn(store, makeTurn({ uuid: 't3', primaryTool: 'Bash', timestamp: '2026-06-22T10:02:00.000Z' }))
  const snap = getSnapshot(store)
  assert.equal(snap.stats.loopCandidates.length, 1)
  assert.equal(snap.stats.loopCandidates[0].toolName, 'Bash')
  assert.equal(snap.stats.loopCandidates[0].consecutiveCount, 3)
})

test('loop detection: 2 consecutive not flagged', () => {
  const store = createStore()
  applyTurn(store, makeTurn({ uuid: 't1', primaryTool: 'Bash', timestamp: '2026-06-22T10:00:00.000Z' }))
  applyTurn(store, makeTurn({ uuid: 't2', primaryTool: 'Bash', timestamp: '2026-06-22T10:01:00.000Z' }))
  const snap = getSnapshot(store)
  assert.equal(snap.stats.loopCandidates.length, 0)
})
