import { useMemo, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { formatCost, formatTokens, formatDate } from '../utils/format.js'

function Collapsible({ title, badge, defaultOpen = false, children }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="border border-gray-800 rounded">
      <button
        className="w-full flex items-center justify-between px-3 py-2 text-xs text-gray-400 hover:bg-gray-800/40"
        onClick={() => setOpen(o => !o)}
      >
        <span className="font-bold">{open ? '▼' : '▶'} {title}</span>
        {badge && <span className="bg-gray-800 text-gray-500 px-2 rounded">{badge}</span>}
      </button>
      {open && <div className="p-3 border-t border-gray-800">{children}</div>}
    </div>
  )
}

function JsonBlock({ data }) {
  return (
    <pre className="text-xs text-green-300 bg-gray-950 p-3 rounded overflow-x-auto whitespace-pre-wrap break-words max-h-96 overflow-y-auto">
      {typeof data === 'string' ? data : JSON.stringify(data, null, 2)}
    </pre>
  )
}

function ContentBlock({ block }) {
  if (block.type === 'thinking') {
    return (
      <Collapsible title="thinking" badge={`${String(block.thinking || '').length} chars`}>
        <pre className="text-xs text-gray-500 whitespace-pre-wrap break-words max-h-60 overflow-y-auto">
          {block.thinking || '(empty)'}
        </pre>
      </Collapsible>
    )
  }
  if (block.type === 'text') {
    return (
      <Collapsible title="text" defaultOpen>
        <pre className="text-xs text-gray-200 whitespace-pre-wrap break-words max-h-96 overflow-y-auto">
          {block.text}
        </pre>
      </Collapsible>
    )
  }
  if (block.type === 'tool_use') {
    return (
      <Collapsible title={`tool_use: ${block.name}`} badge={block.id?.slice(0,8)} defaultOpen>
        <JsonBlock data={block.input} />
      </Collapsible>
    )
  }
  return (
    <Collapsible title={block.type}>
      <JsonBlock data={block} />
    </Collapsible>
  )
}

export default function MessageInspector({ store }) {
  const { sessionId, turnUuid } = useParams()
  const navigate = useNavigate()
  const { turns } = store

  const turn = turns.find(t => t.uuid === turnUuid)

  // Build conversation context: walk parentUuid chain
  const conversationChain = useMemo(() => {
    if (!turn) return []
    const byUuid = Object.fromEntries(turns.map(t => [t.uuid, t]))
    const chain = []
    const seen = new Set()
    let cur = turn.parentUuid ? byUuid[turn.parentUuid] : null
    while (cur && !seen.has(cur.uuid)) {
      seen.add(cur.uuid)
      chain.unshift(cur)
      cur = cur.parentUuid ? byUuid[cur.parentUuid] : null
    }
    return chain
  }, [turn, turns])

  if (!turn) return <div className="text-gray-500 p-4">Turn not found.</div>

  return (
    <div className="space-y-4 max-w-4xl">
      {/* Back */}
      <div className="flex items-center gap-3 text-xs">
        <button onClick={() => navigate(`/sessions/${sessionId}`)} className="text-gray-500 hover:text-white">
          ← Session Detail
        </button>
        <span className="text-gray-600">/</span>
        <span className="text-gray-400">Turn {turn.uuid.slice(0,8)}…</span>
      </div>

      {/* Token breakdown */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
        {[
          { label: 'Input',        value: formatTokens(turn.inputTokens),        color: 'text-blue-300' },
          { label: 'Output',       value: formatTokens(turn.outputTokens),        color: 'text-green-300' },
          { label: 'Cache Create', value: formatTokens(turn.cacheCreateTokens),   color: 'text-yellow-300' },
          { label: 'Cache Read',   value: formatTokens(turn.cacheReadTokens),     color: 'text-orange-300' },
          { label: 'Cost',         value: formatCost(turn.costUsd, turn.costApproximate), color: 'text-purple-300' },
        ].map(c => (
          <div key={c.label} className="bg-gray-900 rounded p-2 border border-gray-800">
            <div className="text-gray-600 text-xs">{c.label}</div>
            <div className={`${c.color} font-bold text-sm`}>{c.value}</div>
          </div>
        ))}
      </div>

      {/* Metadata */}
      <div className="bg-gray-900 rounded p-3 border border-gray-800 text-xs space-y-1">
        <div><span className="text-gray-600 w-28 inline-block">Model</span><span className="text-white">{turn.model}</span></div>
        <div><span className="text-gray-600 w-28 inline-block">Timestamp</span><span className="text-gray-300">{formatDate(turn.timestamp)}</span></div>
        <div><span className="text-gray-600 w-28 inline-block">Sub-agent</span><span className="text-gray-300">{turn.isSidechain ? 'Yes' : 'No'}</span></div>
        {turn.attributionSkill && (
          <div><span className="text-gray-600 w-28 inline-block">Skill</span><span className="text-purple-300">{turn.attributionSkill}</span></div>
        )}
        {turn.cwd && (
          <div><span className="text-gray-600 w-28 inline-block">CWD</span><span className="text-gray-400">{turn.cwd}</span></div>
        )}
      </div>

      {/* Conversation context */}
      {conversationChain.length > 0 && (
        <Collapsible title="Conversation Context" badge={`${conversationChain.length} prior turns`}>
          <div className="space-y-2">
            {conversationChain.map((t, i) => (
              <div key={t.uuid} className="border border-gray-800 rounded p-2">
                <div className="text-xs text-gray-600 mb-1">Turn {i + 1} — {t.primaryTool || '<text>'} — {t.model?.replace('claude-','')}</div>
                {t.rawContent.slice(0, 2).map((b, j) => (
                  <div key={j} className="text-xs text-gray-500 truncate">{b.type}: {JSON.stringify(b).slice(0, 120)}…</div>
                ))}
              </div>
            ))}
          </div>
        </Collapsible>
      )}

      {/* This turn's response */}
      <div>
        <div className="text-gray-400 text-xs mb-2 font-bold uppercase tracking-wide">Response</div>
        <div className="space-y-2">
          {turn.rawContent.map((block, i) => (
            <ContentBlock key={i} block={block} />
          ))}
          {turn.rawContent.length === 0 && (
            <div className="text-gray-600 text-xs p-3">No content blocks.</div>
          )}
        </div>
      </div>
    </div>
  )
}
