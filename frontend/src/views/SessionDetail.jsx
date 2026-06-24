import { useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { formatCost, formatTokens, formatDate } from '../utils/format.js'

export default function SessionDetail({ store }) {
  const { sessionId } = useParams()
  const navigate = useNavigate()
  const { sessions, turns, stats } = store

  const session = sessions.find(s => s.sessionId === sessionId)
  const sessionTurns = useMemo(() =>
    turns
      .filter(t => t.sessionId === sessionId)
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp)),
    [turns, sessionId]
  )

  const loops = stats?.loopCandidates?.filter(lc => lc.sessionId === sessionId) || []

  // Build a set of loop start UUIDs for badge rendering
  const loopByUuid = useMemo(() => {
    const m = new Map()
    for (const lc of loops) m.set(lc.startUuid, lc)
    return m
  }, [loops])

  if (!session) return <div className="text-gray-500 p-4">Session not found.</div>

  return (
    <div className="space-y-4">
      {/* Back + header */}
      <div className="flex items-center gap-3">
        <button onClick={() => navigate('/sessions')} className="text-gray-500 hover:text-white text-xs">← Sessions</button>
        <span className="text-purple-300 font-bold">{session.projectName}</span>
        <span className="text-gray-500 text-xs">{session.sessionId.slice(0,8)}…</span>
      </div>

      {/* Session summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Total Cost',   value: formatCost(session.totalCostUsd) },
          { label: 'Turns',        value: session.turnCount },
          { label: 'Input Tokens', value: formatTokens(session.totalInputTokens) },
          { label: 'Output Tokens',value: formatTokens(session.totalOutputTokens) },
        ].map(c => (
          <div key={c.label} className="bg-gray-900 rounded p-3 border border-gray-800">
            <div className="text-gray-500 text-xs">{c.label}</div>
            <div className="text-white font-bold">{c.value}</div>
          </div>
        ))}
      </div>

      {/* Loop warnings */}
      {loops.length > 0 && (
        <div className="bg-yellow-950 border border-yellow-800 rounded p-3 text-yellow-300 text-xs space-y-1">
          <div className="font-bold mb-1">⚠ Loop detected</div>
          {loops.map((lc, i) => (
            <div key={i}>{lc.toolName} × {lc.consecutiveCount} consecutive calls</div>
          ))}
        </div>
      )}

      {/* Turn timeline */}
      <div className="bg-gray-900 rounded border border-gray-800">
        <div className="px-4 py-2 text-gray-500 text-xs border-b border-gray-800">Turn Timeline</div>
        {sessionTurns.map((t, idx) => (
          <div
            key={t.uuid}
            className={`flex items-start gap-3 px-4 py-2 border-b border-gray-800/50 hover:bg-gray-800/30 cursor-pointer ${t.isSidechain ? 'pl-10' : ''}`}
            onClick={() => navigate(`/sessions/${sessionId}/${t.uuid}`)}
          >
            <span className="text-gray-600 text-xs w-6 shrink-0 pt-0.5">{idx + 1}</span>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-gray-400 text-xs">{formatDate(t.timestamp)}</span>
                {t.isSidechain && <span className="bg-blue-900 text-blue-300 text-xs px-1 rounded">sub-agent</span>}
                {loopByUuid.has(t.uuid) && (
                  <span className="bg-yellow-900 text-yellow-300 text-xs px-1 rounded">
                    loop start: {loopByUuid.get(t.uuid).toolName}
                  </span>
                )}
                {t.attributionSkill && (
                  <span className="bg-purple-900 text-purple-300 text-xs px-1 rounded">{t.attributionSkill}</span>
                )}
              </div>
              <div className="flex gap-3 mt-1 text-xs flex-wrap">
                <span className="text-blue-300">{t.primaryTool || '<text>'}</span>
                {t.toolCalls.length > 1 && (
                  <span className="text-gray-600">+{t.toolCalls.length - 1} more tools</span>
                )}
                <span className="text-gray-500">{t.model?.replace('claude-','')}</span>
                <span className="text-gray-500">{formatTokens(t.inputTokens)} in / {formatTokens(t.outputTokens)} out</span>
                <span className="text-green-400">{formatCost(t.costUsd, t.costApproximate)}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
