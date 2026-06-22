const PRICING = {
  'claude-opus':   { input: 15,   output: 75,  cacheCreate: 18.75, cacheRead: 1.50 },
  'claude-sonnet': { input: 3,    output: 15,  cacheCreate: 3.75,  cacheRead: 0.30 },
  'claude-haiku':  { input: 0.80, output: 4,   cacheCreate: 1.00,  cacheRead: 0.08 },
}

function getRate(model) {
  if (model) {
    for (const prefix of Object.keys(PRICING)) {
      if (model.startsWith(prefix)) return { rates: PRICING[prefix], approximate: false }
    }
  }
  return { rates: PRICING['claude-sonnet'], approximate: true }
}

function computeCost(model, { inputTokens = 0, outputTokens = 0, cacheCreateTokens = 0, cacheReadTokens = 0 }) {
  const { rates, approximate } = getRate(model)
  const costUsd =
    (inputTokens      * rates.input       +
     outputTokens     * rates.output      +
     cacheCreateTokens * rates.cacheCreate +
     cacheReadTokens  * rates.cacheRead) / 1_000_000
  return { costUsd, approximate }
}

module.exports = { computeCost, getRate }
