# Claude Token Analytics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local Node.js web dashboard that reads Claude Code's JSONL session files live and shows token consumption, cost estimates, and full LLM request/response content.

**Architecture:** A Node.js Express server watches `~/.claude/projects/**/*.jsonl` with chokidar, parses new lines into Turn/Session objects, keeps an in-memory store, and pushes the full state to browser clients via WebSocket on every update. The frontend is a React + Vite SPA served from the same Express server (port 4242).

**Tech Stack:** Node.js, Express, chokidar, ws, React, Vite, Tailwind CSS, Recharts

## Global Constraints

- Node.js ≥ 18 (uses `node:fs`, `node:path`, `node:os`)
- All token costs in USD, stored as numbers (not strings)
- `primaryTool`: first tool called in a turn; turns with no tool calls use `"<text>"`
- Token attribution: all turn tokens go to `primaryTool`
- Loop detection threshold: 3+ consecutive turns with same tool name in a session
- Unknown models fall back to Sonnet pricing; `costApproximate: true` on those turns
- `projectName` = `path.basename(turn.cwd)` from the first JSONL entry that has a `cwd` field
- WebSocket sends full state snapshot on every update (no incremental patches)
- Port: 4242

---

## File Map

```
claude-analyse/
├── package.json               # root scripts: dev, build, start
├── server.js                  # Express + WebSocket server
├── watcher.js                 # chokidar JSONL tail + startup scan
├── parser.js                  # parseTurn(rawLine) → Turn | null
├── cost.js                    # computeCost(model, tokens) → { costUsd, approximate }
├── aggregator.js              # createStore(), applyTurn(), getSnapshot()
├── tests/
│   ├── cost.test.js
│   ├── parser.test.js
│   └── aggregator.test.js
└── frontend/
    ├── package.json
    ├── vite.config.js
    ├── index.html
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── hooks/
        │   └── useStore.js        # WebSocket connection + state
        ├── utils/
        │   └── format.js          # formatCost, formatTokens, formatDate
        └── views/
            ├── Overview.jsx
            ├── Sessions.jsx
            ├── SessionDetail.jsx
            ├── MessageInspector.jsx
            ├── Tools.jsx
            └── Monthly.jsx
```

---

## Task 1: Project Scaffold

**Files:**
- Create: `package.json`
- Create: `frontend/package.json`
- Create: `frontend/vite.config.js`
- Create: `frontend/index.html`
- Create: `frontend/src/main.jsx`
- Create: `frontend/src/App.jsx` (stub)

- [ ] **Step 1: Create root `package.json`**

```json
{
  "name": "claude-analyse",
  "version": "1.0.0",
  "type": "commonjs",
  "scripts": {
    "dev": "concurrently \"node server.js\" \"npm run dev:ui\"",
    "dev:ui": "cd frontend && npm run dev",
    "build": "cd frontend && npm run build",
    "start": "node server.js",
    "test": "node --test tests/*.test.js"
  },
  "dependencies": {
    "chokidar": "^3.6.0",
    "express": "^4.19.2",
    "ws": "^8.18.0"
  },
  "devDependencies": {
    "concurrently": "^8.2.2"
  }
}
```

- [ ] **Step 2: Install root dependencies**

```bash
cd /Users/dhruvmehra/Desktop/Claude/Work/claude-analyse && npm install
```

Expected: `node_modules/` created, no errors.

- [ ] **Step 3: Create `frontend/package.json`**

```json
{
  "name": "claude-analyse-ui",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "react-router-dom": "^6.26.1",
    "recharts": "^2.12.7"
  },
  "devDependencies": {
    "@vitejs/plugin-react": "^4.3.1",
    "autoprefixer": "^10.4.20",
    "postcss": "^8.4.47",
    "tailwindcss": "^3.4.13",
    "vite": "^5.4.8"
  }
}
```

- [ ] **Step 4: Install frontend dependencies**

```bash
cd /Users/dhruvmehra/Desktop/Claude/Work/claude-analyse/frontend && npm install
```

Expected: `frontend/node_modules/` created, no errors.

- [ ] **Step 5: Create `frontend/vite.config.js`**

```js
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/ws': { target: 'ws://localhost:4242', ws: true, changeOrigin: true },
    },
  },
  build: {
    outDir: '../public',
    emptyOutDir: true,
  },
})
```

- [ ] **Step 6: Create `frontend/index.html`**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Claude Analyse</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
```

- [ ] **Step 7: Create `frontend/src/main.jsx`**

```jsx
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
```

- [ ] **Step 8: Create `frontend/src/index.css`** (Tailwind directives)

```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

- [ ] **Step 9: Create `frontend/tailwind.config.js`**

```js
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: { extend: {} },
  plugins: [],
}
```

- [ ] **Step 10: Create `frontend/postcss.config.js`**

```js
export default {
  plugins: {
    tailwindcss: {},
    autoprefixer: {},
  },
}
```

- [ ] **Step 11: Create stub `frontend/src/App.jsx`**

```jsx
export default function App() {
  return <div className="p-4 text-white bg-gray-900 min-h-screen">Claude Analyse — loading...</div>
}
```

- [ ] **Step 12: Verify frontend builds**

```bash
cd /Users/dhruvmehra/Desktop/Claude/Work/claude-analyse && npm run build
```

Expected: `public/` directory created with `index.html` and assets.

- [ ] **Step 13: Commit**

```bash
git add . && git commit -m "feat: project scaffold — Node backend + React/Vite frontend"
```

---

## Task 2: Cost Calculator

**Files:**
- Create: `cost.js`
- Create: `tests/cost.test.js`

**Interfaces:**
- Produces: `computeCost(model, { inputTokens, outputTokens, cacheCreateTokens, cacheReadTokens }) → { costUsd: number, approximate: boolean }`

- [ ] **Step 1: Write failing tests**

Create `tests/cost.test.js`:

```js
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { computeCost } = require('../cost.js')

test('opus pricing: known model', () => {
  const result = computeCost('claude-opus-4-8', {
    inputTokens: 1_000_000,
    outputTokens: 0,
    cacheCreateTokens: 0,
    cacheReadTokens: 0,
  })
  assert.equal(result.costUsd, 15)
  assert.equal(result.approximate, false)
})

test('sonnet pricing: known model', () => {
  const result = computeCost('claude-sonnet-4-6', {
    inputTokens: 0,
    outputTokens: 1_000_000,
    cacheCreateTokens: 0,
    cacheReadTokens: 0,
  })
  assert.equal(result.costUsd, 15)
  assert.equal(result.approximate, false)
})

test('haiku pricing: known model', () => {
  const result = computeCost('claude-haiku-4-5-20251001', {
    inputTokens: 1_000_000,
    outputTokens: 0,
    cacheCreateTokens: 0,
    cacheReadTokens: 0,
  })
  assert.equal(result.costUsd, 0.8)
  assert.equal(result.approximate, false)
})

test('unknown model falls back to sonnet, approximate=true', () => {
  const result = computeCost('claude-future-model', {
    inputTokens: 1_000_000,
    outputTokens: 0,
    cacheCreateTokens: 0,
    cacheReadTokens: 0,
  })
  assert.equal(result.costUsd, 3)
  assert.equal(result.approximate, true)
})

test('cache read tokens priced at cache_read rate', () => {
  const result = computeCost('claude-opus-4-8', {
    inputTokens: 0,
    outputTokens: 0,
    cacheCreateTokens: 0,
    cacheReadTokens: 1_000_000,
  })
  assert.equal(result.costUsd, 1.5)
  assert.equal(result.approximate, false)
})

test('all four buckets summed correctly', () => {
  const result = computeCost('claude-sonnet-4-6', {
    inputTokens: 1_000_000,
    outputTokens: 1_000_000,
    cacheCreateTokens: 1_000_000,
    cacheReadTokens: 1_000_000,
  })
  // 3 + 15 + 3.75 + 0.30 = 22.05
  assert.ok(Math.abs(result.costUsd - 22.05) < 0.0001)
})
```

- [ ] **Step 2: Run tests to confirm they fail**

```bash
cd /Users/dhruvmehra/Desktop/Claude/Work/claude-analyse && node --test tests/cost.test.js
```

Expected: `Error: Cannot find module '../cost.js'`

- [ ] **Step 3: Create `cost.js`**

```js
const PRICING = {
  'claude-opus':   { input: 15,   output: 75,  cacheCreate: 18.75, cacheRead: 1.50 },
  'claude-sonnet': { input: 3,    output: 15,  cacheCreate: 3.75,  cacheRead: 0.30 },
  'claude-haiku':  { input: 0.80, output: 4,   cacheCreate: 1.00,  cacheRead: 0.08 },
}

function getRate(model) {
  if (model) {
    for (const prefix of Object.keys(PRICING)) {
      if (model.startsWith(prefix)) return { rates: PRICING[prefix], approximate: false }
    }
  }
  return { rates: PRICING['claude-sonnet'], approximate: true }
}

function computeCost(model, { inputTokens = 0, outputTokens = 0, cacheCreateTokens = 0, cacheReadTokens = 0 }) {
  const { rates, approximate } = getRate(model)
  const costUsd =
    (inputTokens      * rates.input       +
     outputTokens     * rates.output      +
     cacheCreateTokens * rates.cacheCreate +
     cacheReadTokens  * rates.cacheRead) / 1_000_000
  return { costUsd, approximate }
}

module.exports = { computeCost, getRate }
```

- [ ] **Step 4: Run tests to confirm they pass**

```bash
node --test tests/cost.test.js
```

Expected: `✓ 6 tests passed`

- [ ] **Step 5: Commit**

```bash
git add cost.js tests/cost.test.js && git commit -m "feat: cost calculator with per-model per-bucket pricing"
```

---

## Task 3: JSONL Parser

**Files:**
- Create: `parser.js`
- Create: `tests/parser.test.js`

**Interfaces:**
- Consumes: `computeCost` from `./cost.js`
- Produces: `parseTurn(rawLine: string) → Turn | null`

Turn shape:
```js
{
  uuid: string,
  sessionId: string,
  parentUuid: string | null,
  timestamp: string,        // ISO8601
  model: string,
  isSidechain: boolean,
  attributionSkill: string | null,
  cwd: string | null,
  projectName: string,      // path.basename(cwd) or 'unknown'
  inputTokens: number,
  outputTokens: number,
  cacheCreateTokens: number,
  cacheReadTokens: number,
  costUsd: number,
  costApproximate: boolean,
  primaryTool: string | null,
  toolCalls: Array<{ name: string, id: string, inputKeys: string[], input: object }>,
  rawContent: object[],
}
```

- [ ] **Step 1: Write failing tests**

Create `tests/parser.test.js`:

```js
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { parseTurn } = require('../parser.js')

const ASSISTANT_LINE = JSON.stringify({
  type: 'assistant',
  uuid: 'uuid-1',
  sessionId: 'session-1',
  parentUuid: 'parent-uuid',
  isSidechain: false,
  timestamp: '2026-06-22T10:00:00.000Z',
  cwd: '/Users/test/myproject',
  attributionSkill: 'brainstorming',
  message: {
    model: 'claude-sonnet-4-6',
    content: [
      { type: 'text', text: 'Hello' },
      { type: 'tool_use', id: 'tool-1', name: 'Bash', input: { command: 'ls', description: 'list files' } },
      { type: 'tool_use', id: 'tool-2', name: 'Read', input: { file_path: '/foo' } },
    ],
    usage: {
      input_tokens: 1000,
      output_tokens: 200,
      cache_creation_input_tokens: 500,
      cache_read_input_tokens: 3000,
    },
  },
})

test('parses assistant turn correctly', () => {
  const turn = parseTurn(ASSISTANT_LINE)
  assert.equal(turn.uuid, 'uuid-1')
  assert.equal(turn.sessionId, 'session-1')
  assert.equal(turn.parentUuid, 'parent-uuid')
  assert.equal(turn.model, 'claude-sonnet-4-6')
  assert.equal(turn.isSidechain, false)
  assert.equal(turn.attributionSkill, 'brainstorming')
  assert.equal(turn.cwd, '/Users/test/myproject')
  assert.equal(turn.projectName, 'myproject')
  assert.equal(turn.inputTokens, 1000)
  assert.equal(turn.outputTokens, 200)
  assert.equal(turn.cacheCreateTokens, 500)
  assert.equal(turn.cacheReadTokens, 3000)
  assert.equal(turn.primaryTool, 'Bash')
  assert.equal(turn.toolCalls.length, 2)
  assert.equal(turn.toolCalls[0].name, 'Bash')
  assert.deepEqual(turn.toolCalls[0].inputKeys, ['command', 'description'])
  assert.equal(turn.rawContent.length, 3)
  assert.ok(turn.costUsd > 0)
})

test('returns null for non-assistant entries', () => {
  const userLine = JSON.stringify({ type: 'user', uuid: 'u1', message: { role: 'user', content: 'hi' } })
  assert.equal(parseTurn(userLine), null)
})

test('returns null for malformed JSON', () => {
  assert.equal(parseTurn('not json {{{'), null)
})

test('returns null for assistant with no usage', () => {
  const noUsage = JSON.stringify({ type: 'assistant', uuid: 'u1', message: { model: 'x', content: [] } })
  assert.equal(parseTurn(noUsage), null)
})

test('primaryTool is null when no tool calls', () => {
  const textOnly = JSON.stringify({
    type: 'assistant',
    uuid: 'u2',
    sessionId: 's1',
    parentUuid: null,
    isSidechain: false,
    timestamp: '2026-06-22T10:00:00.000Z',
    cwd: '/foo/bar',
    message: {
      model: 'claude-sonnet-4-6',
      content: [{ type: 'text', text: 'Just text' }],
      usage: { input_tokens: 100, output_tokens: 50, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
    },
  })
  const turn = parseTurn(textOnly)
  assert.equal(turn.primaryTool, null)
  assert.equal(turn.toolCalls.length, 0)
})

test('projectName is "unknown" when cwd is null', () => {
  const noCwd = JSON.stringify({
    type: 'assistant',
    uuid: 'u3',
    sessionId: 's1',
    parentUuid: null,
    isSidechain: false,
    timestamp: '2026-06-22T10:00:00.000Z',
    message: {
      model: 'claude-sonnet-4-6',
      content: [],
      usage: { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
    },
  })
  const turn = parseTurn(noCwd)
  assert.equal(turn.cwd, null)
  assert.equal(turn.projectName, 'unknown')
})
```

- [ ] **Step 2: Run tests to confirm they fail**

```bash
node --test tests/parser.test.js
```

Expected: `Error: Cannot find module '../parser.js'`

- [ ] **Step 3: Create `parser.js`**

```js
const path = require('node:path')
const { computeCost } = require('./cost.js')

function parseTurn(rawLine) {
  let entry
  try { entry = JSON.parse(rawLine) } catch { return null }

  if (entry.type !== 'assistant') return null
  const msg = entry.message
  if (!msg || !msg.usage) return null

  const usage = msg.usage
  const inputTokens        = usage.input_tokens                  || 0
  const outputTokens       = usage.output_tokens                 || 0
  const cacheCreateTokens  = usage.cache_creation_input_tokens   || 0
  const cacheReadTokens    = usage.cache_read_input_tokens       || 0

  const toolCalls = (msg.content || [])
    .filter(b => b.type === 'tool_use')
    .map(b => ({
      name:      b.name,
      id:        b.id,
      inputKeys: Object.keys(b.input || {}),
      input:     b.input || {},
    }))

  const primaryTool = toolCalls.length > 0 ? toolCalls[0].name : null

  const { costUsd, approximate } = computeCost(msg.model, {
    inputTokens, outputTokens, cacheCreateTokens, cacheReadTokens,
  })

  const cwd = entry.cwd || null

  return {
    uuid:             entry.uuid,
    sessionId:        entry.sessionId,
    parentUuid:       entry.parentUuid   || null,
    timestamp:        entry.timestamp,
    model:            msg.model          || 'unknown',
    isSidechain:      entry.isSidechain  || false,
    attributionSkill: entry.attributionSkill || null,
    cwd,
    projectName:      cwd ? path.basename(cwd) : 'unknown',
    inputTokens,
    outputTokens,
    cacheCreateTokens,
    cacheReadTokens,
    costUsd,
    costApproximate:  approximate,
    primaryTool,
    toolCalls,
    rawContent:       msg.content        || [],
  }
}

module.exports = { parseTurn }
```

- [ ] **Step 4: Run tests to confirm they pass**

```bash
node --test tests/parser.test.js
```

Expected: `✓ 6 tests passed`

- [ ] **Step 5: Commit**

```bash
git add parser.js tests/parser.test.js && git commit -m "feat: JSONL parser — parseTurn with cost computation"
```

---

## Task 4: In-Memory Aggregator

**Files:**
- Create: `aggregator.js`
- Create: `tests/aggregator.test.js`

**Interfaces:**
- Consumes: Turn shape from `parser.js`
- Produces:
  - `createStore() → Store`
  - `applyTurn(store, turn) → void`  (mutates store)
  - `getSnapshot(store) → { sessions: Session[], stats: AggregateStats }`

Session shape:
```js
{
  sessionId: string,
  projectName: string,
  projectPath: string | null,
  startTime: string,
  lastActivity: string,
  totalInputTokens: number,
  totalOutputTokens: number,
  totalCacheCreateTokens: number,
  totalCacheReadTokens: number,
  totalCostUsd: number,
  turnCount: number,
  modelsUsed: string[],
}
```

AggregateStats shape:
```js
{
  tokensByTool: { [tool: string]: number },
  costByProject: { [project: string]: number },
  costByModel: { [model: string]: number },
  dailyCost: { [YYYY-MM-DD: string]: number },
  loopCandidates: Array<{ sessionId, toolName, consecutiveCount, startUuid }>,
}
```

- [ ] **Step 1: Write failing tests**

Create `tests/aggregator.test.js`:

```js
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createStore, applyTurn, getSnapshot } = require('../aggregator.js')

function makeTurn(overrides = {}) {
  return {
    uuid: 'turn-1',
    sessionId: 'session-1',
    parentUuid: null,
    timestamp: '2026-06-22T10:00:00.000Z',
    model: 'claude-sonnet-4-6',
    isSidechain: false,
    attributionSkill: null,
    cwd: '/Users/test/myproject',
    projectName: 'myproject',
    inputTokens: 1000,
    outputTokens: 200,
    cacheCreateTokens: 0,
    cacheReadTokens: 0,
    costUsd: 0.006,
    costApproximate: false,
    primaryTool: 'Bash',
    toolCalls: [{ name: 'Bash', id: 't1', inputKeys: ['command'], input: {} }],
    rawContent: [],
    ...overrides,
  }
}

test('creates empty store', () => {
  const store = createStore()
  const snap = getSnapshot(store)
  assert.deepEqual(snap.sessions, [])
  assert.deepEqual(snap.stats.tokensByTool, {})
})

test('applyTurn creates a new session', () => {
  const store = createStore()
  applyTurn(store, makeTurn())
  const snap = getSnapshot(store)
  assert.equal(snap.sessions.length, 1)
  assert.equal(snap.sessions[0].sessionId, 'session-1')
  assert.equal(snap.sessions[0].projectName, 'myproject')
  assert.equal(snap.sessions[0].totalInputTokens, 1000)
  assert.equal(snap.sessions[0].totalCostUsd, 0.006)
  assert.equal(snap.sessions[0].turnCount, 1)
})

test('two turns in same session accumulate tokens', () => {
  const store = createStore()
  applyTurn(store, makeTurn({ uuid: 't1' }))
  applyTurn(store, makeTurn({ uuid: 't2', inputTokens: 500, costUsd: 0.003 }))
  const snap = getSnapshot(store)
  assert.equal(snap.sessions[0].turnCount, 2)
  assert.equal(snap.sessions[0].totalInputTokens, 1500)
  assert.ok(Math.abs(snap.sessions[0].totalCostUsd - 0.009) < 0.0001)
})

test('tokensByTool aggregated by primaryTool', () => {
  const store = createStore()
  applyTurn(store, makeTurn({ primaryTool: 'Bash', inputTokens: 1000, outputTokens: 200 }))
  applyTurn(store, makeTurn({ uuid: 't2', primaryTool: 'Read', inputTokens: 500, outputTokens: 100 }))
  const snap = getSnapshot(store)
  assert.equal(snap.stats.tokensByTool['Bash'], 1200)
  assert.equal(snap.stats.tokensByTool['Read'], 600)
})

test('turns with no tool call attributed to "<text>"', () => {
  const store = createStore()
  applyTurn(store, makeTurn({ primaryTool: null, inputTokens: 400, outputTokens: 100 }))
  const snap = getSnapshot(store)
  assert.equal(snap.stats.tokensByTool['<text>'], 500)
})

test('dailyCost keyed by YYYY-MM-DD', () => {
  const store = createStore()
  applyTurn(store, makeTurn({ timestamp: '2026-06-22T10:00:00.000Z', costUsd: 0.01 }))
  applyTurn(store, makeTurn({ uuid: 't2', timestamp: '2026-06-22T22:00:00.000Z', costUsd: 0.02 }))
  const snap = getSnapshot(store)
  assert.ok(Math.abs(snap.stats.dailyCost['2026-06-22'] - 0.03) < 0.0001)
})

test('loop detection: 3 consecutive same tool flagged', () => {
  const store = createStore()
  applyTurn(store, makeTurn({ uuid: 't1', primaryTool: 'Bash', timestamp: '2026-06-22T10:00:00.000Z' }))
  applyTurn(store, makeTurn({ uuid: 't2', primaryTool: 'Bash', timestamp: '2026-06-22T10:01:00.000Z' }))
  applyTurn(store, makeTurn({ uuid: 't3', primaryTool: 'Bash', timestamp: '2026-06-22T10:02:00.000Z' }))
  const snap = getSnapshot(store)
  assert.equal(snap.stats.loopCandidates.length, 1)
  assert.equal(snap.stats.loopCandidates[0].toolName, 'Bash')
  assert.equal(snap.stats.loopCandidates[0].consecutiveCount, 3)
})

test('loop detection: 2 consecutive not flagged', () => {
  const store = createStore()
  applyTurn(store, makeTurn({ uuid: 't1', primaryTool: 'Bash', timestamp: '2026-06-22T10:00:00.000Z' }))
  applyTurn(store, makeTurn({ uuid: 't2', primaryTool: 'Bash', timestamp: '2026-06-22T10:01:00.000Z' }))
  const snap = getSnapshot(store)
  assert.equal(snap.stats.loopCandidates.length, 0)
})
```

- [ ] **Step 2: Run tests to confirm they fail**

```bash
node --test tests/aggregator.test.js
```

Expected: `Error: Cannot find module '../aggregator.js'`

- [ ] **Step 3: Create `aggregator.js`**

```js
function createStore() {
  return {
    sessions: {},   // sessionId → Session
    turns: {},      // uuid → Turn (for loop detection ordering)
    stats: {
      tokensByTool:    {},
      costByProject:   {},
      costByModel:     {},
      dailyCost:       {},
      loopCandidates:  [],
    },
  }
}

function applyTurn(store, turn) {
  // Upsert session
  if (!store.sessions[turn.sessionId]) {
    store.sessions[turn.sessionId] = {
      sessionId:             turn.sessionId,
      projectName:           turn.projectName,
      projectPath:           turn.cwd,
      startTime:             turn.timestamp,
      lastActivity:          turn.timestamp,
      totalInputTokens:      0,
      totalOutputTokens:     0,
      totalCacheCreateTokens: 0,
      totalCacheReadTokens:  0,
      totalCostUsd:          0,
      turnCount:             0,
      modelsUsed:            [],
    }
  }

  const session = store.sessions[turn.sessionId]
  // Update project info from the most recent turn (cwd can change if user switches dirs)
  if (turn.cwd) {
    session.projectName = turn.projectName
    session.projectPath = turn.cwd
  }
  session.lastActivity           = turn.timestamp
  session.totalInputTokens      += turn.inputTokens
  session.totalOutputTokens     += turn.outputTokens
  session.totalCacheCreateTokens += turn.cacheCreateTokens
  session.totalCacheReadTokens  += turn.cacheReadTokens
  session.totalCostUsd          += turn.costUsd
  session.turnCount             += 1
  if (turn.model && !session.modelsUsed.includes(turn.model)) {
    session.modelsUsed.push(turn.model)
  }

  // Token attribution
  const toolKey = turn.primaryTool || '<text>'
  store.stats.tokensByTool[toolKey] =
    (store.stats.tokensByTool[toolKey] || 0) + turn.inputTokens + turn.outputTokens

  // Cost aggregates
  store.stats.costByProject[turn.projectName] =
    (store.stats.costByProject[turn.projectName] || 0) + turn.costUsd
  store.stats.costByModel[turn.model] =
    (store.stats.costByModel[turn.model] || 0) + turn.costUsd

  // Daily cost (UTC date)
  const day = turn.timestamp.slice(0, 10)
  store.stats.dailyCost[day] = (store.stats.dailyCost[day] || 0) + turn.costUsd

  // Store turn for loop detection
  store.turns[turn.uuid] = turn
  detectLoops(store, turn)
}

function detectLoops(store, latestTurn) {
  if (!latestTurn.primaryTool) return

  // Get ordered turns for this session
  const sessionTurns = Object.values(store.turns)
    .filter(t => t.sessionId === latestTurn.sessionId && t.primaryTool)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp))

  if (sessionTurns.length < 3) return

  // Count consecutive matching the latest tool going backwards
  const tool = latestTurn.primaryTool
  let count = 0
  let startUuid = latestTurn.uuid
  for (let i = sessionTurns.length - 1; i >= 0; i--) {
    if (sessionTurns[i].primaryTool === tool) {
      count++
      startUuid = sessionTurns[i].uuid
    } else {
      break
    }
  }

  if (count < 3) return

  const existing = store.stats.loopCandidates.find(
    lc => lc.sessionId === latestTurn.sessionId && lc.toolName === tool
  )
  if (existing) {
    existing.consecutiveCount = count
    existing.startUuid = startUuid
  } else {
    store.stats.loopCandidates.push({
      sessionId:        latestTurn.sessionId,
      toolName:         tool,
      consecutiveCount: count,
      startUuid,
    })
  }
}

function getSnapshot(store) {
  return {
    sessions: Object.values(store.sessions),
    turns:    Object.values(store.turns),
    stats:    store.stats,
  }
}

module.exports = { createStore, applyTurn, getSnapshot }
```

- [ ] **Step 4: Run tests to confirm they pass**

```bash
node --test tests/aggregator.test.js
```

Expected: `✓ 8 tests passed`

- [ ] **Step 5: Run all tests**

```bash
node --test tests/*.test.js
```

Expected: `✓ 20 tests passed` (6 cost + 6 parser + 8 aggregator)

- [ ] **Step 6: Commit**

```bash
git add aggregator.js tests/aggregator.test.js && git commit -m "feat: aggregator — in-memory store with loop detection"
```

---

## Task 5: File Watcher

**Files:**
- Create: `watcher.js`

**Interfaces:**
- Consumes: `parseTurn` from `./parser.js`, `applyTurn` from `./aggregator.js`
- Produces: `startWatcher(store, onUpdate) → chokidar.FSWatcher`
  - Calls `onUpdate(snapshot)` after processing new lines from any file

- [ ] **Step 1: Create `watcher.js`**

```js
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const chokidar = require('chokidar')
const { parseTurn } = require('./parser.js')
const { applyTurn, getSnapshot } = require('./aggregator.js')

const PROJECTS_DIR = path.join(os.homedir(), '.claude', 'projects')

// Track how many bytes we've read from each file
const fileOffsets = new Map()

function readNewLines(filePath, store, onUpdate) {
  const offset = fileOffsets.get(filePath) || 0
  let stat
  try { stat = fs.statSync(filePath) } catch { return }

  if (stat.size <= offset) return

  const buffer = Buffer.alloc(stat.size - offset)
  const fd = fs.openSync(filePath, 'r')
  fs.readSync(fd, buffer, 0, buffer.length, offset)
  fs.closeSync(fd)

  fileOffsets.set(filePath, stat.size)

  const lines = buffer.toString('utf8').split('\n').filter(l => l.trim())
  let updated = false
  for (const line of lines) {
    const turn = parseTurn(line)
    if (turn) {
      applyTurn(store, turn)
      updated = true
    }
  }

  if (updated) onUpdate(getSnapshot(store))
}

function scanExisting(store, onUpdate) {
  if (!fs.existsSync(PROJECTS_DIR)) return
  const projectDirs = fs.readdirSync(PROJECTS_DIR)
  for (const dir of projectDirs) {
    const fullDir = path.join(PROJECTS_DIR, dir)
    let files
    try { files = fs.readdirSync(fullDir) } catch { continue }
    for (const file of files) {
      if (!file.endsWith('.jsonl')) continue
      const filePath = path.join(fullDir, file)
      readNewLines(filePath, store, () => {})  // silent during initial scan
    }
  }
  // Emit one snapshot after full scan
  onUpdate(getSnapshot(store))
}

function startWatcher(store, onUpdate) {
  // 1. Scan all existing files first
  scanExisting(store, onUpdate)

  // 2. Watch for changes
  const watcher = chokidar.watch(`${PROJECTS_DIR}/**/*.jsonl`, {
    ignoreInitial: true,   // we already scanned above
    persistent: true,
    awaitWriteFinish: { stabilityThreshold: 100, pollInterval: 50 },
  })

  watcher.on('add',    filePath => readNewLines(filePath, store, onUpdate))
  watcher.on('change', filePath => readNewLines(filePath, store, onUpdate))

  return watcher
}

module.exports = { startWatcher }
```

- [ ] **Step 2: Manual smoke test — verify watcher reads existing sessions**

```bash
node -e "
const { createStore, getSnapshot } = require('./aggregator.js')
const { startWatcher } = require('./watcher.js')
const store = createStore()
startWatcher(store, snap => {
  console.log('Sessions:', snap.sessions.length)
  console.log('Total cost: \$' + snap.sessions.reduce((s, x) => s + x.totalCostUsd, 0).toFixed(4))
  process.exit(0)
})
"
```

Expected: output like `Sessions: 42` and a cost total.

- [ ] **Step 3: Commit**

```bash
git add watcher.js && git commit -m "feat: JSONL file watcher with startup scan and tail on change"
```

---

## Task 6: HTTP + WebSocket Server

**Files:**
- Create: `server.js`

**Interfaces:**
- Consumes: `startWatcher` from `./watcher.js`, `createStore` / `getSnapshot` from `./aggregator.js`
- Produces: HTTP server on port 4242 serving `public/` + WebSocket broadcasting state

WebSocket message format (server → client):
```json
{ "type": "snapshot", "sessions": [...], "turns": [...], "stats": {...} }
```

- [ ] **Step 1: Create `server.js`**

```js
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
```

- [ ] **Step 2: Build frontend then start server**

```bash
npm run build && node server.js
```

Expected:
```
Claude Analyse running at http://localhost:4242
```
Browser at `http://localhost:4242` shows the stub frontend ("Claude Analyse — loading...").

- [ ] **Step 3: Verify WebSocket in browser console**

Open browser devtools → Console, run:
```js
const ws = new WebSocket('ws://localhost:4242/ws')
ws.onmessage = e => console.log(JSON.parse(e.data).sessions.length + ' sessions')
```

Expected: a number logged (your actual session count).

- [ ] **Step 4: Commit**

```bash
git add server.js && git commit -m "feat: Express + WebSocket server broadcasting live state"
```

---

## Task 7: Frontend Scaffold — App Shell + WebSocket Hook

**Files:**
- Create: `frontend/src/hooks/useStore.js`
- Create: `frontend/src/utils/format.js`
- Modify: `frontend/src/App.jsx`

**Interfaces:**
- Produces: `useStore()` hook returning `{ sessions, turns, stats, connected }`
- Produces: `formatCost(usd)`, `formatTokens(n)`, `formatDate(iso)` from `format.js`

- [ ] **Step 1: Create `frontend/src/utils/format.js`**

```js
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
```

- [ ] **Step 2: Create `frontend/src/hooks/useStore.js`**

```js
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
        const msg = JSON.parse(event.data)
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
```

- [ ] **Step 3: Replace `frontend/src/App.jsx` with full shell**

```jsx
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
```

- [ ] **Step 4: Create stub views so the app builds**

Create `frontend/src/views/Overview.jsx`:
```jsx
export default function Overview({ store }) {
  return <div className="text-gray-400">Overview — {store.sessions.length} sessions</div>
}
```

Create `frontend/src/views/Sessions.jsx`:
```jsx
export default function Sessions({ store }) {
  return <div className="text-gray-400">Sessions — {store.sessions.length} total</div>
}
```

Create `frontend/src/views/SessionDetail.jsx`:
```jsx
export default function SessionDetail({ store }) {
  return <div className="text-gray-400">Session Detail</div>
}
```

Create `frontend/src/views/MessageInspector.jsx`:
```jsx
export default function MessageInspector({ store }) {
  return <div className="text-gray-400">Message Inspector</div>
}
```

Create `frontend/src/views/Tools.jsx`:
```jsx
export default function Tools({ store }) {
  return <div className="text-gray-400">Tools</div>
}
```

Create `frontend/src/views/Monthly.jsx`:
```jsx
export default function Monthly({ store }) {
  return <div className="text-gray-400">Monthly</div>
}
```

- [ ] **Step 5: Build and verify the shell renders with live connection**

```bash
npm run build && node server.js
```

Open `http://localhost:4242` — should see nav bar with `● live` indicator and session counts in stubs.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/ && git commit -m "feat: App shell with nav, routing, WebSocket hook, format utils"
```

---

## Task 8: Overview View

**Files:**
- Modify: `frontend/src/views/Overview.jsx`

- [ ] **Step 1: Replace Overview stub with full implementation**

```jsx
import { useMemo } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts'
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
```

- [ ] **Step 2: Build and verify Overview renders with data**

```bash
npm run build && node server.js
```

Open `http://localhost:4242` — should see stat cards, two charts, and recent turns.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/views/Overview.jsx && git commit -m "feat: Overview view — stats bar, daily cost chart, recent activity"
```

---

## Task 9: Sessions + Session Detail Views

**Files:**
- Modify: `frontend/src/views/Sessions.jsx`
- Modify: `frontend/src/views/SessionDetail.jsx`

- [ ] **Step 1: Replace Sessions stub**

```jsx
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
```

- [ ] **Step 2: Replace SessionDetail stub**

```jsx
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
```

- [ ] **Step 3: Build and test navigation**

```bash
npm run build && node server.js
```

Verify: Sessions tab shows table sorted by cost, clicking a row opens Session Detail with turn timeline and loop warnings.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/views/Sessions.jsx frontend/src/views/SessionDetail.jsx && git commit -m "feat: Sessions table + Session Detail with turn timeline and loop badges"
```

---

## Task 10: Message Inspector

**Files:**
- Modify: `frontend/src/views/MessageInspector.jsx`

The inspector shows the full content of a single assistant turn: thinking blocks, text, tool calls with inputs, and the conversation context leading up to this turn.

- [ ] **Step 1: Replace MessageInspector stub**

```jsx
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
    let cur = turn.parentUuid ? byUuid[turn.parentUuid] : null
    while (cur) {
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
```

- [ ] **Step 2: Build and verify**

```bash
npm run build && node server.js
```

Navigate: Sessions → click session → click a turn → Message Inspector. Should see token breakdown, metadata, and collapsible content blocks with full tool inputs.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/views/MessageInspector.jsx && git commit -m "feat: Message Inspector — full LLM response with collapsible blocks"
```

---

## Task 11: Tools View

**Files:**
- Modify: `frontend/src/views/Tools.jsx`

- [ ] **Step 1: Replace Tools stub**

```jsx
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
```

- [ ] **Step 2: Build and verify**

```bash
npm run build && node server.js
```

Tools view should show two bar charts and a full table with call counts, token attribution, and cost.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/views/Tools.jsx && git commit -m "feat: Tools view — call count + token attribution charts and table"
```

---

## Task 12: Monthly View

**Files:**
- Modify: `frontend/src/views/Monthly.jsx`

- [ ] **Step 1: Replace Monthly stub**

```jsx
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
```

- [ ] **Step 2: Build and verify**

```bash
npm run build && node server.js
```

Monthly view should show month picker, daily cost chart, token split, and per-project table.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/views/Monthly.jsx && git commit -m "feat: Monthly view — daily cost chart, token split, per-project table"
```

---

## Task 13: Integration Polish

**Files:**
- Modify: `server.js` (auto-open browser)
- Create: `README.md`

- [ ] **Step 1: Add browser auto-open to `server.js`**

Add at the bottom of the `server.listen` callback:

```js
const { exec } = require('node:child_process')

server.listen(PORT, () => {
  console.log(`Claude Analyse running at http://localhost:${PORT}`)
  // Auto-open browser
  const url = `http://localhost:${PORT}`
  const cmd = process.platform === 'darwin' ? `open ${url}`
            : process.platform === 'win32'  ? `start ${url}`
            : `xdg-open ${url}`
  exec(cmd, err => { if (err) console.log(`Open browser manually: ${url}`) })
})
```

- [ ] **Step 2: Final build + smoke test**

```bash
npm run build && npm start
```

Expected: browser opens automatically to `http://localhost:4242` showing real session data.

- [ ] **Step 3: Verify all views work end-to-end**

- Overview: stats cards show real numbers, charts render
- Sessions: table populated, click a row → Session Detail
- Session Detail: turns listed, click a turn → Message Inspector
- Message Inspector: token breakdown + response content visible
- Tools: charts + table with real tool names
- Monthly: current month with real data

- [ ] **Step 4: Final commit**

```bash
git add -A && git commit -m "feat: auto-open browser on start + complete integration"
```
