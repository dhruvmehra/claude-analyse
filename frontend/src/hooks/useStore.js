import { useState, useEffect, useRef } from 'react'

const WS_URL = `ws://${window.location.host}/ws`

export function useStore() {
  const [state, setState] = useState({ sessions: [], turns: [], stats: null, connected: false })
  const wsRef = useRef(null)

  useEffect(() => {
    function connect() {
      const ws = new WebSocket(WS_URL)
      wsRef.current = ws

      ws.onopen = () => setState(s => ({ ...s, connected: true }))

      ws.onmessage = (event) => {
        let msg
        try { msg = JSON.parse(event.data) } catch (e) { console.error('WS parse error', e); return }
        if (msg.type === 'snapshot') {
          setState({
            sessions:  msg.sessions  || [],
            turns:     msg.turns     || [],
            stats:     msg.stats     || null,
            connected: true,
          })
        }
      }

      ws.onclose = () => {
        setState(s => ({ ...s, connected: false }))
        // Reconnect after 2s
        setTimeout(connect, 2000)
      }

      ws.onerror = () => ws.close()
    }

    connect()
    return () => wsRef.current?.close()
  }, [])

  return state
}
