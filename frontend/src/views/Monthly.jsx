import { useMemo, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { formatCost, formatTokens, formatDay } from '../utils/format.js'

function monthLabel(year, month) {
  return new Date(year, month - 1, 1).toLocaleString(undefined, { month: 'long', year: 'numeric' })
}

function pad(n) { return String(n).padStart(2, '0') }

export default function Monthly({ store }) {
  const { sessions, turns, stats } = store

  const now = new Date()
  const [year,  setYear]  = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)

  function prevMonth() {
    if (month === 1) { setYear(y => y - 1); setMonth(12) }
    else setMonth(m => m - 1)
  }
  function nextMonth() {
    if (month === 12) { setYear(y => y + 1); setMonth(1) }
    else setMonth(m => m + 1)
  }

  const prefix = `${year}-${pad(month)}`
  const daysInMonth = new Date(year, month, 0).getDate()

  // Daily cost bars for this month
  const dailyData = useMemo(() => {
    if (!stats) return []
    return Array.from({ length: daysInMonth }, (_, i) => {
      const day = `${prefix}-${pad(i + 1)}`
      return { day: `${i + 1}`, cost: parseFloat((stats.dailyCost[day] || 0).toFixed(4)) }
    })
  }, [stats, prefix, daysInMonth])

  // Sessions in this month
  const monthSessions = useMemo(() =>
    sessions.filter(s => s.lastActivity.startsWith(prefix)),
    [sessions, prefix]
  )

  // Per-project breakdown for this month
  const projectBreakdown = useMemo(() => {
    const agg = {}
    for (const t of turns) {
      if (!t.timestamp.startsWith(prefix)) continue
      const proj = t.projectName
      if (!agg[proj]) agg[proj] = { project: proj, sessions: new Set(), turns: 0, inputTokens: 0, outputTokens: 0, cost: 0 }
      agg[proj].sessions.add(t.sessionId)
      agg[proj].turns    += 1
      agg[proj].inputTokens  += t.inputTokens
      agg[proj].outputTokens += t.outputTokens
      agg[proj].cost     += t.costUsd
    }
    return Object.values(agg)
      .map(p => ({ ...p, sessions: p.sessions.size }))
      .sort((a, b) => b.cost - a.cost)
  }, [turns, prefix])

  // Token type split for this month
  const tokenSplit = useMemo(() => {
    const s = { input: 0, output: 0, cacheCreate: 0, cacheRead: 0, cost: 0 }
    for (const t of turns) {
      if (!t.timestamp.startsWith(prefix)) continue
      s.input       += t.inputTokens
      s.output      += t.outputTokens
      s.cacheCreate += t.cacheCreateTokens
      s.cacheRead   += t.cacheReadTokens
      s.cost        += t.costUsd
    }
    return s
  }, [turns, prefix])

  const mostExpensive = projectBreakdown[0]?.project || '—'

  return (
    <div className="space-y-6">
      {/* Month picker */}
      <div className="flex items-center gap-3">
        <button onClick={prevMonth} className="text-gray-400 hover:text-white px-2">‹</button>
        <span className="text-white font-bold">{monthLabel(year, month)}</span>
        <button onClick={nextMonth} className="text-gray-400 hover:text-white px-2">›</button>
      </div>

      {/* Monthly totals */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Total Cost',         value: formatCost(tokenSplit.cost) },
          { label: 'Total Tokens',       value: formatTokens(tokenSplit.input + tokenSplit.output) },
          { label: 'Sessions',           value: monthSessions.length },
          { label: 'Top Project',        value: mostExpensive },
        ].map(c => (
          <div key={c.label} className="bg-gray-900 rounded p-3 border border-gray-800">
            <div className="text-gray-500 text-xs">{c.label}</div>
            <div className="text-white font-bold truncate">{c.value}</div>
          </div>
        ))}
      </div>

      {/* Daily cost bar chart */}
      <div className="bg-gray-900 rounded p-4 border border-gray-800">
        <div className="text-gray-400 text-xs mb-3">Daily Cost — {monthLabel(year, month)}</div>
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={dailyData}>
            <XAxis dataKey="day" tick={{ fill: '#6b7280', fontSize: 10 }} />
            <YAxis tick={{ fill: '#6b7280', fontSize: 10 }} tickFormatter={v => `$${v}`} />
            <Tooltip formatter={v => [`$${v}`, 'Cost']} contentStyle={{ background: '#111827', border: '1px solid #374151' }} />
            <Bar dataKey="cost" fill="#7c3aed" radius={[2,2,0,0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Token type split */}
      <div className="bg-gray-900 rounded p-4 border border-gray-800">
        <div className="text-gray-400 text-xs mb-3">Token Type Split</div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          {[
            { label: 'Input',        value: formatTokens(tokenSplit.input),       color: 'text-blue-300' },
            { label: 'Output',       value: formatTokens(tokenSplit.output),       color: 'text-green-300' },
            { label: 'Cache Create', value: formatTokens(tokenSplit.cacheCreate),  color: 'text-yellow-300' },
            { label: 'Cache Read',   value: formatTokens(tokenSplit.cacheRead),    color: 'text-orange-300' },
          ].map(c => (
            <div key={c.label} className="border border-gray-800 rounded p-2">
              <div className="text-gray-600">{c.label}</div>
              <div className={`${c.color} font-bold`}>{c.value}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Per-project table */}
      <div className="bg-gray-900 rounded border border-gray-800 overflow-x-auto">
        <div className="px-4 py-2 text-gray-500 text-xs border-b border-gray-800">Per-Project Breakdown</div>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-gray-800 text-gray-500">
              <th className="px-4 py-2 text-left">Project</th>
              <th className="px-4 py-2 text-right">Sessions</th>
              <th className="px-4 py-2 text-right">Turns</th>
              <th className="px-4 py-2 text-right">Tokens</th>
              <th className="px-4 py-2 text-right">Cost</th>
            </tr>
          </thead>
          <tbody>
            {projectBreakdown.map(p => (
              <tr key={p.project} className="border-b border-gray-800/50">
                <td className="px-4 py-2 text-purple-300">{p.project}</td>
                <td className="px-4 py-2 text-right text-gray-400">{p.sessions}</td>
                <td className="px-4 py-2 text-right text-gray-400">{p.turns}</td>
                <td className="px-4 py-2 text-right text-gray-300">{formatTokens(p.inputTokens + p.outputTokens)}</td>
                <td className="px-4 py-2 text-right text-green-400 font-bold">{formatCost(p.cost)}</td>
              </tr>
            ))}
            {projectBreakdown.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-600">No data for this month.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
