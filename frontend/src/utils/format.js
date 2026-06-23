export function formatCost(usd, approximate = false) {
  const prefix = approximate ? '~' : ''
  if (usd >= 1) return `${prefix}$${usd.toFixed(2)}`
  if (usd >= 0.01) return `${prefix}$${usd.toFixed(4)}`
  return `${prefix}$${usd.toFixed(6)}`
}

export function formatTokens(n) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000)     return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

export function formatDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString(undefined, {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

export function formatDay(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}
