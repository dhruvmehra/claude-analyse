import { useMemo } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { formatCost, formatTokens, formatDay } from '../utils/format.js'

function StatCard({ label, value, sub }) {
  return (
    <div className="bg-gray-900 rounded p-3 border border-gray-800">
      <div className="text-gray-500 text-xs mb-1">{label}</div>
      <div className="text-white text-lg font-bold">{value}</div>
      {sub && <div className="text-gray-500 text-xs mt-1">{sub}</div>}
    </div>
  )
}

export default function Overview({ store }) {
  const { sessions, turns, stats } = store

  const today = useMemo(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
  }, [])

  const thisWeekDays = useMemo(() => {
    const days = []
    for (let i = 6; i >= 0; i--) {
      const d = new Date()
      d.setDate(d.getDate() - i)
      days.push(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`)
    }
    return days
  }, [])

  const costToday    = stats ? (stats.dailyCost[today] || 0) : 0
  const costThisWeek = stats ? thisWeekDays.reduce((s, d) => s + (stats.dailyCost[d] || 0), 0) : 0
  const costAllTime  = sessions.reduce((s, x) => s + x.totalCostUsd, 0)
  const totalTokens  = sessions.reduce((s, x) => s + x.totalInputTokens + x.totalOutputTokens, 0)
  const sessionsToday = sessions.filter(s => s.lastActivity.slice(0,10) === today).length

  // Cost by model chart data
  const modelData = stats ? Object.entries(stats.costByModel).map(([model, cost]) => ({
    model: model.replace('claude-', '').replace(/-\d+.*/, ''),
    cost: parseFloat(cost.toFixed(4)),
  })) : []

  // Daily cost last 14 days
  const dailyData = useMemo(() => {
    if (!stats) return []
    const days = []
    for (let i = 13; i >= 0; i--) {
      const d = new Date()
      d.setDate(d.getDate() - i)
      const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`
      days.push({ day: formatDay(key + 'T00:00:00Z'), cost: parseFloat((stats.dailyCost[key] || 0).toFixed(4)) })
    }
    return days
  }, [stats])

  // Recent activity: last 10 turns sorted by timestamp desc
  const recentTurns = useMemo(() => {
    return [...turns]
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 10)
  }, [turns])

  return (
    <div className="space-y-6">
      {/* Stats bar */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatCard label="Cost Today"     value={formatCost(costToday)}    />
        <StatCard label="Cost This Week" value={formatCost(costThisWeek)} />
        <StatCard label="Cost All Time"  value={formatCost(costAllTime)}  />
        <StatCard label="Total Tokens"   value={formatTokens(totalTokens)} />
        <StatCard label="Sessions Today" value={sessionsToday} />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-gray-900 rounded p-4 border border-gray-800">
          <div className="text-gray-400 text-xs mb-3">Daily Cost — Last 14 Days</div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={dailyData}>
              <XAxis dataKey="day" tick={{ fill: '#6b7280', fontSize: 10 }} />
              <YAxis tick={{ fill: '#6b7280', fontSize: 10 }} tickFormatter={v => `$${v}`} />
              <Tooltip formatter={v => [`$${v}`, 'Cost']} contentStyle={{ background: '#111827', border: '1px solid #374151' }} />
              <Bar dataKey="cost" fill="#7c3aed" radius={[2,2,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-gray-900 rounded p-4 border border-gray-800">
          <div className="text-gray-400 text-xs mb-3">Cost by Model</div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={modelData} layout="vertical">
              <XAxis type="number" tick={{ fill: '#6b7280', fontSize: 10 }} tickFormatter={v => `$${v}`} />
              <YAxis type="category" dataKey="model" tick={{ fill: '#9ca3af', fontSize: 11 }} width={60} />
              <Tooltip formatter={v => [`$${v}`, 'Cost']} contentStyle={{ background: '#111827', border: '1px solid #374151' }} />
              <Bar dataKey="cost" fill="#6d28d9" radius={[0,2,2,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Recent activity */}
      <div className="bg-gray-900 rounded border border-gray-800">
        <div className="px-4 py-2 text-gray-400 text-xs border-b border-gray-800">Recent Activity</div>
        {recentTurns.length === 0 && (
          <div className="p-4 text-gray-600 text-xs">No activity yet. Run Claude Code in another terminal.</div>
        )}
        {recentTurns.map(t => (
          <div key={t.uuid} className="flex items-center gap-3 px-4 py-2 border-b border-gray-800/50 hover:bg-gray-800/30">
            <span className="text-gray-600 text-xs w-32 shrink-0">{new Date(t.timestamp).toLocaleTimeString()}</span>
            <span className="text-purple-300 text-xs w-24 shrink-0 truncate">{t.projectName}</span>
            <span className="text-blue-300 text-xs w-20 shrink-0">{t.primaryTool || '<text>'}</span>
            <span className="text-gray-400 text-xs">{t.model?.replace('claude-','')}</span>
            <span className="ml-auto text-green-400 text-xs">{formatCost(t.costUsd, t.costApproximate)}</span>
            <span className="text-gray-500 text-xs">{formatTokens(t.inputTokens + t.outputTokens)} tok</span>
          </div>
        ))}
      </div>
    </div>
  )
}
