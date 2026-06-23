import { BrowserRouter, Routes, Route, NavLink } from 'react-router-dom'
import { useStore } from './hooks/useStore.js'
import Overview from './views/Overview.jsx'
import Sessions from './views/Sessions.jsx'
import SessionDetail from './views/SessionDetail.jsx'
import MessageInspector from './views/MessageInspector.jsx'
import Tools from './views/Tools.jsx'
import Monthly from './views/Monthly.jsx'

const NAV = [
  { to: '/',        label: 'Overview' },
  { to: '/sessions', label: 'Sessions' },
  { to: '/tools',    label: 'Tools' },
  { to: '/monthly',  label: 'Monthly' },
]

export default function App() {
  const store = useStore()

  return (
    <BrowserRouter>
      <div className="min-h-screen bg-gray-950 text-gray-100 font-mono text-sm">
        {/* Top nav */}
        <nav className="flex items-center gap-1 px-4 py-2 bg-gray-900 border-b border-gray-800">
          <span className="text-purple-400 font-bold mr-4">claude-analyse</span>
          {NAV.map(n => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === '/'}
              className={({ isActive }) =>
                `px-3 py-1 rounded text-xs ${isActive ? 'bg-purple-700 text-white' : 'text-gray-400 hover:text-white'}`
              }
            >
              {n.label}
            </NavLink>
          ))}
          <span className={`ml-auto text-xs ${store.connected ? 'text-green-400' : 'text-red-400'}`}>
            {store.connected ? '● live' : '○ disconnected'}
          </span>
        </nav>

        {/* Main content */}
        <main className="p-4">
          <Routes>
            <Route path="/"                              element={<Overview  store={store} />} />
            <Route path="/sessions"                      element={<Sessions  store={store} />} />
            <Route path="/sessions/:sessionId"           element={<SessionDetail store={store} />} />
            <Route path="/sessions/:sessionId/:turnUuid" element={<MessageInspector store={store} />} />
            <Route path="/tools"                         element={<Tools     store={store} />} />
            <Route path="/monthly"                       element={<Monthly   store={store} />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  )
}
