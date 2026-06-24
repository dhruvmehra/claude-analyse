import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { formatCost, formatTokens, formatDate } from '../utils/format.js'

export default function Sessions({ store }) {
  const { sessions } = store
  const navigate = useNavigate()

  const sorted = useMemo(() =>
    [...sessions].sort((a, b) => b.totalCostUsd - a.totalCostUsd),
    [sessions]
  )

  return (
    <div className="bg-gray-900 rounded border border-gray-800 overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-gray-800 text-gray-500">
            <th className="px-4 py-2 text-left">Project</th>
            <th className="px-4 py-2 text-left">Started</th>
            <th className="px-4 py-2 text-right">Turns</th>
            <th className="px-4 py-2 text-right">Tokens</th>
            <th className="px-4 py-2 text-right">Cost</th>
            <th className="px-4 py-2 text-left">Models</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map(s => (
            <tr
              key={s.sessionId}
              className="border-b border-gray-800/50 hover:bg-gray-800/40 cursor-pointer"
              onClick={() => navigate(`/sessions/${s.sessionId}`)}
            >
              <td className="px-4 py-2 text-purple-300">{s.projectName}</td>
              <td className="px-4 py-2 text-gray-400">{formatDate(s.startTime)}</td>
              <td className="px-4 py-2 text-right text-gray-300">{s.turnCount}</td>
              <td className="px-4 py-2 text-right text-gray-300">
                {formatTokens(s.totalInputTokens + s.totalOutputTokens)}
              </td>
              <td className="px-4 py-2 text-right text-green-400 font-bold">
                {formatCost(s.totalCostUsd)}
              </td>
              <td className="px-4 py-2">
                <div className="flex gap-1 flex-wrap">
                  {s.modelsUsed.map(m => (
                    <span key={m} className="bg-gray-800 px-1 rounded text-gray-400">
                      {m.replace('claude-','').replace(/-\d+.*/,'')}
                    </span>
                  ))}
                </div>
              </td>
            </tr>
          ))}
          {sorted.length === 0 && (
            <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-600">No sessions yet.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
