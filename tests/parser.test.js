const { test } = require('node:test')
const assert = require('node:assert/strict')
const { parseTurn } = require('../parser.js')

const ASSISTANT_LINE = JSON.stringify({
  type: 'assistant',
  uuid: 'uuid-1',
  sessionId: 'session-1',
  parentUuid: 'parent-uuid',
  isSidechain: false,
  timestamp: '2026-06-22T10:00:00.000Z',
  cwd: '/Users/test/myproject',
  attributionSkill: 'brainstorming',
  message: {
    model: 'claude-sonnet-4-6',
    content: [
      { type: 'text', text: 'Hello' },
      { type: 'tool_use', id: 'tool-1', name: 'Bash', input: { command: 'ls', description: 'list files' } },
      { type: 'tool_use', id: 'tool-2', name: 'Read', input: { file_path: '/foo' } },
    ],
    usage: {
      input_tokens: 1000,
      output_tokens: 200,
      cache_creation_input_tokens: 500,
      cache_read_input_tokens: 3000,
    },
  },
})

test('parses assistant turn correctly', () => {
  const turn = parseTurn(ASSISTANT_LINE)
  assert.equal(turn.uuid, 'uuid-1')
  assert.equal(turn.sessionId, 'session-1')
  assert.equal(turn.parentUuid, 'parent-uuid')
  assert.equal(turn.model, 'claude-sonnet-4-6')
  assert.equal(turn.isSidechain, false)
  assert.equal(turn.attributionSkill, 'brainstorming')
  assert.equal(turn.cwd, '/Users/test/myproject')
  assert.equal(turn.projectName, 'myproject')
  assert.equal(turn.inputTokens, 1000)
  assert.equal(turn.outputTokens, 200)
  assert.equal(turn.cacheCreateTokens, 500)
  assert.equal(turn.cacheReadTokens, 3000)
  assert.equal(turn.primaryTool, 'Bash')
  assert.equal(turn.toolCalls.length, 2)
  assert.equal(turn.toolCalls[0].name, 'Bash')
  assert.deepEqual(turn.toolCalls[0].inputKeys, ['command', 'description'])
  assert.equal(turn.rawContent.length, 3)
  assert.ok(turn.costUsd > 0)
})

test('returns null for non-assistant entries', () => {
  const userLine = JSON.stringify({ type: 'user', uuid: 'u1', message: { role: 'user', content: 'hi' } })
  assert.equal(parseTurn(userLine), null)
})

test('returns null for malformed JSON', () => {
  assert.equal(parseTurn('not json {{{'), null)
})

test('returns null for assistant with no usage', () => {
  const noUsage = JSON.stringify({ type: 'assistant', uuid: 'u1', message: { model: 'x', content: [] } })
  assert.equal(parseTurn(noUsage), null)
})

test('primaryTool is null when no tool calls', () => {
  const textOnly = JSON.stringify({
    type: 'assistant',
    uuid: 'u2',
    sessionId: 's1',
    parentUuid: null,
    isSidechain: false,
    timestamp: '2026-06-22T10:00:00.000Z',
    cwd: '/foo/bar',
    message: {
      model: 'claude-sonnet-4-6',
      content: [{ type: 'text', text: 'Just text' }],
      usage: { input_tokens: 100, output_tokens: 50, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
    },
  })
  const turn = parseTurn(textOnly)
  assert.equal(turn.primaryTool, null)
  assert.equal(turn.toolCalls.length, 0)
})

test('projectName is "unknown" when cwd is null', () => {
  const noCwd = JSON.stringify({
    type: 'assistant',
    uuid: 'u3',
    sessionId: 's1',
    parentUuid: null,
    isSidechain: false,
    timestamp: '2026-06-22T10:00:00.000Z',
    message: {
      model: 'claude-sonnet-4-6',
      content: [],
      usage: { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
    },
  })
  const turn = parseTurn(noCwd)
  assert.equal(turn.cwd, null)
  assert.equal(turn.projectName, 'unknown')
})
