'use strict'

const express = require('express')
const http = require('node:http')
const path = require('node:path')
const { WebSocketServer } = require('ws')
const { createStore, getSnapshot } = require('./aggregator.js')
const { startWatcher } = require('./watcher.js')

const PORT = 4242
const store = createStore()
const app = express()

// Serve built frontend
app.use(express.static(path.join(__dirname, 'public')))

// SPA fallback — serve index.html for all non-asset routes
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'))
})

const server = http.createServer(app)
const wss = new WebSocketServer({ server, path: '/ws' })

function broadcast(snapshot) {
  const msg = JSON.stringify({ type: 'snapshot', ...snapshot })
  for (const client of wss.clients) {
    if (client.readyState === 1) client.send(msg)
  }
}

wss.on('connection', (ws) => {
  // Send current state to new client immediately
  ws.send(JSON.stringify({ type: 'snapshot', ...getSnapshot(store) }))
})

// Start watching — broadcast full state on every update
startWatcher(store, broadcast)

server.listen(PORT, () => {
  console.log(`Claude Analyse running at http://localhost:${PORT}`)
})
