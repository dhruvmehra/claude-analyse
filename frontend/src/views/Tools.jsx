import { useMemo } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { formatTokens, formatCost } from '../utils/format.js'

export default function Tools({ store }) {
  const { turns, stats } = store

  // Per-tool aggregates from turns
  const toolData = useMemo(() => {
    const agg = {}
    for (const t of turns) {
      for (const tc of t.toolCalls) {
        if (!agg[tc.name]) agg[tc.name] = { name: tc.name, calls: 0, tokens: 0, cost: 0 }
        agg[tc.name].calls += 1
        // Only attribute tokens to this tool if it's the primaryTool of this turn
        if (tc.name === t.primaryTool) {
          agg[tc.name].tokens += t.inputTokens + t.outputTokens
          agg[tc.name].cost   += t.costUsd
        }
      }
    }
    return Object.values(agg).sort((a, b) => b.calls - a.calls)
  }, [turns])

  const topByTokens = [...toolData].sort((a, b) => b.tokens - a.tokens).slice(0, 10)
  const topByCalls  = toolData.slice(0, 10)

  return (
    <div className="space-y-6">
      {/* Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-gray-900 rounded p-4 border border-gray-800">
          <div className="text-gray-400 text-xs mb-3">Top Tools by Call Count</div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={topByCalls} layout="vertical">
              <XAxis type="number" tick={{ fill: '#6b7280', fontSize: 10 }} />
              <YAxis type="category" dataKey="name" tick={{ fill: '#9ca3af', fontSize: 10 }} width={80} />
              <Tooltip contentStyle={{ background: '#111827', border: '1px solid #374151' }} />
              <Bar dataKey="calls" fill="#7c3aed" radius={[0,2,2,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-gray-900 rounded p-4 border border-gray-800">
          <div className="text-gray-400 text-xs mb-3">Top Tools by Tokens (attributed)</div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={topByTokens} layout="vertical">
              <XAxis type="number" tick={{ fill: '#6b7280', fontSize: 10 }} tickFormatter={v => formatTokens(v)} />
              <YAxis type="category" dataKey="name" tick={{ fill: '#9ca3af', fontSize: 10 }} width={80} />
              <Tooltip formatter={v => [formatTokens(v), 'Tokens']} contentStyle={{ background: '#111827', border: '1px solid #374151' }} />
              <Bar dataKey="tokens" fill="#2563eb" radius={[0,2,2,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Table */}
      <div className="bg-gray-900 rounded border border-gray-800 overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-gray-800 text-gray-500">
              <th className="px-4 py-2 text-left">Tool</th>
              <th className="px-4 py-2 text-right">Total Calls</th>
              <th className="px-4 py-2 text-right">Tokens (attributed)</th>
              <th className="px-4 py-2 text-right">Avg Tokens / Call</th>
              <th className="px-4 py-2 text-right">Cost (attributed)</th>
            </tr>
          </thead>
          <tbody>
            {toolData.map(t => (
              <tr key={t.name} className="border-b border-gray-800/50">
                <td className="px-4 py-2 text-blue-300 font-bold">{t.name}</td>
                <td className="px-4 py-2 text-right text-gray-300">{t.calls}</td>
                <td className="px-4 py-2 text-right text-gray-300">{formatTokens(t.tokens)}</td>
                <td className="px-4 py-2 text-right text-gray-400">
                  {t.tokens > 0 ? formatTokens(Math.round(t.tokens / t.calls)) : '—'}
                </td>
                <td className="px-4 py-2 text-right text-green-400">{formatCost(t.cost)}</td>
              </tr>
            ))}
            {toolData.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-600">No tool data yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
