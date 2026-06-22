const { test } = require('node:test')
const assert = require('node:assert/strict')
const { computeCost } = require('../cost.js')

test('opus pricing: known model', () => {
  const result = computeCost('claude-opus-4-8', {
    inputTokens: 1_000_000,
    outputTokens: 0,
    cacheCreateTokens: 0,
    cacheReadTokens: 0,
  })
  assert.equal(result.costUsd, 15)
  assert.equal(result.approximate, false)
})

test('sonnet pricing: known model', () => {
  const result = computeCost('claude-sonnet-4-6', {
    inputTokens: 0,
    outputTokens: 1_000_000,
    cacheCreateTokens: 0,
    cacheReadTokens: 0,
  })
  assert.equal(result.costUsd, 15)
  assert.equal(result.approximate, false)
})

test('haiku pricing: known model', () => {
  const result = computeCost('claude-haiku-4-5-20251001', {
    inputTokens: 1_000_000,
    outputTokens: 0,
    cacheCreateTokens: 0,
    cacheReadTokens: 0,
  })
  assert.equal(result.costUsd, 0.8)
  assert.equal(result.approximate, false)
})

test('unknown model falls back to sonnet, approximate=true', () => {
  const result = computeCost('claude-future-model', {
    inputTokens: 1_000_000,
    outputTokens: 0,
    cacheCreateTokens: 0,
    cacheReadTokens: 0,
  })
  assert.equal(result.costUsd, 3)
  assert.equal(result.approximate, true)
})

test('cache read tokens priced at cache_read rate', () => {
  const result = computeCost('claude-opus-4-8', {
    inputTokens: 0,
    outputTokens: 0,
    cacheCreateTokens: 0,
    cacheReadTokens: 1_000_000,
  })
  assert.equal(result.costUsd, 1.5)
  assert.equal(result.approximate, false)
})

test('all four buckets summed correctly', () => {
  const result = computeCost('claude-sonnet-4-6', {
    inputTokens: 1_000_000,
    outputTokens: 1_000_000,
    cacheCreateTokens: 1_000_000,
    cacheReadTokens: 1_000_000,
  })
  // 3 + 15 + 3.75 + 0.30 = 22.05
  assert.ok(Math.abs(result.costUsd - 22.05) < 0.0001)
})
