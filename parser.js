const path = require('node:path')
const { computeCost } = require('./cost.js')

function parseTurn(rawLine) {
  let entry
  try { entry = JSON.parse(rawLine) } catch { return null }

  if (entry.type !== 'assistant') return null
  const msg = entry.message
  if (!msg || !msg.usage) return null

  const usage = msg.usage
  const inputTokens        = usage.input_tokens                  || 0
  const outputTokens       = usage.output_tokens                 || 0
  const cacheCreateTokens  = usage.cache_creation_input_tokens   || 0
  const cacheReadTokens    = usage.cache_read_input_tokens       || 0

  const toolCalls = (msg.content || [])
    .filter(b => b.type === 'tool_use')
    .map(b => ({
      name:      b.name,
      id:        b.id,
      inputKeys: Object.keys(b.input || {}),
      input:     b.input || {},
    }))

  const primaryTool = toolCalls.length > 0 ? toolCalls[0].name : null

  const { costUsd, approximate } = computeCost(msg.model, {
    inputTokens, outputTokens, cacheCreateTokens, cacheReadTokens,
  })

  const cwd = entry.cwd || null

  return {
    uuid:             entry.uuid,
    sessionId:        entry.sessionId,
    parentUuid:       entry.parentUuid   || null,
    timestamp:        entry.timestamp,
    model:            msg.model          || 'unknown',
    isSidechain:      entry.isSidechain  || false,
    attributionSkill: entry.attributionSkill || null,
    cwd,
    projectName:      cwd ? path.basename(cwd) : 'unknown',
    inputTokens,
    outputTokens,
    cacheCreateTokens,
    cacheReadTokens,
    costUsd,
    costApproximate:  approximate,
    primaryTool,
    toolCalls,
    rawContent:       msg.content        || [],
  }
}

module.exports = { parseTurn }
