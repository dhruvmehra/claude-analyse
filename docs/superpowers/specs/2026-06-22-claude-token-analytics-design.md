# Claude Token Analytics — Design Spec

**Date:** 2026-06-22  
**Status:** Approved

---

## Overview

A local web dashboard that reads Claude Code's JSONL session files and shows live token consumption, cost estimates, tool usage, sub-agent activity, and full message content. The dashboard runs as a Node.js server on `localhost:4242`. The user runs Claude Code normally in one terminal and opens the dashboard in a browser window alongside it.

---

## Architecture

```
Terminal A: claude (normal)         Terminal B: node server.js
     │                                      │
     └── writes ──► ~/.claude/projects/  ◄──┤ chokidar watches **/*.jsonl
                        *.jsonl            │
                                           ├── parses new lines (tail)
                                           ├── updates in-memory state
                                           └── WebSocket push to browser
                                                      │
                                              localhost:4242 (React SPA)
```

**Components:**

| File | Responsibility |
|------|---------------|
| `server.js` | Express HTTP server (serves frontend) + WebSocket server |
| `watcher.js` | chokidar watching `~/.claude/projects/**/*.jsonl`; tails new lines; calls parser |
| `parser.js` | Converts raw JSONL entries into Turn, Session, aggregate stats |
| `cost.js` | Per-model pricing table; computes cost for each token bucket |
| `frontend/` | React + Vite SPA; connects to WebSocket; renders all views |

**Startup behaviour:** On launch, scan all existing JSONL files to build full historical state. On file change, parse only new lines appended since last read (tail), push incremental state patch via WebSocket.

---

## Data Model

### Session
```js
{
  sessionId: string,
  projectName: string,        // derived from folder name (e.g. "claude-analyse")
  projectPath: string,        // full ~/.claude/projects/<hash> path
  startTime: ISO8601,
  lastActivity: ISO8601,
  totalInputTokens: number,
  totalOutputTokens: number,
  totalCacheCreateTokens: number,
  totalCacheReadTokens: number,
  totalCostUsd: number,
  turnCount: number,
  modelsUsed: string[],
}
```

### Turn
```js
{
  uuid: string,
  sessionId: string,
  timestamp: ISO8601,
  model: string,
  isSidechain: boolean,       // true = sub-agent turn
  parentUuid: string | null,
  attributionSkill: string | null,
  inputTokens: number,
  outputTokens: number,
  cacheCreateTokens: number,
  cacheReadTokens: number,
  costUsd: number,
  toolCalls: [{ name: string, inputKeys: string[] }],
  rawContent: object[],       // full message content blocks for inspector
}
```

### Aggregate Stats (computed live)
```js
{
  tokensByTool: { [toolName]: number },
  costByProject: { [projectName]: number },
  costByModel: { [model]: number },
  dailyCost: { [YYYY-MM-DD]: number },
  loopCandidates: [{ sessionId, toolName, consecutiveCount, startUuid }],
}
```

---

## Cost Estimation

Separate per-MTok rates for each token bucket:

| Model | Input | Output | Cache Create | Cache Read |
|-------|-------|--------|-------------|------------|
| claude-opus-4-8 | $15 | $75 | $18.75 | $1.50 |
| claude-sonnet-4-6 | $3 | $15 | $3.75 | $0.30 |
| claude-haiku-4-5 | $0.80 | $4 | $1.00 | $0.08 |

Unknown models fall back to Sonnet rates and display cost with a `~` prefix.

---

## Loop Detection

A sequence of 3 or more consecutive identical tool calls within a session is flagged as a loop candidate. Displayed as a warning badge in Session Detail (e.g. `Bash × 5 consecutive`). Not an error — just a callout to draw attention.

---

## Dashboard Views

### 1. Overview (default)
- Stats bar: total cost today / this week / all time, total tokens, active session count
- Cost breakdown chart: stacked by model + by token type (input / output / cache create / cache read)
- Recent activity feed: last 10 turns across all sessions, live-updating via WebSocket

### 2. Sessions
- Table ranked by total cost descending
- Columns: project name, session start, turns, tokens (input + output), cost, models used
- Click row → Session Detail

### 3. Session Detail
- Turn timeline: timestamp, model, token counts, cost, tools called
- Sub-agent turns visually indented under their parent
- Loop warnings inline as badge
- Click any turn → Message Inspector

### 4. Message Inspector
- Full content of a single turn: user message, assistant response, tool inputs/outputs, system context size
- Raw token breakdown for the turn
- Syntax-highlighted, scrollable

### 5. Tools
- Bar chart: top tools by call count + by tokens consumed
- Table: tool name, total calls, avg tokens/call, total cost attributed

### 6. Monthly
- Month picker (current month default)
- Daily cost bar chart — stacked bars by model per day
- Monthly totals: total cost, total tokens, sessions, most expensive project
- Per-project breakdown table: sessions, turns, tokens, cost
- Token type split: input vs output vs cache create vs cache read
- Compare toggle: overlay previous month

---

## Tech Stack

| Layer | Choice | Reason |
|-------|--------|--------|
| Server | Node.js + Express | Simple, no dependencies on user's system beyond Node |
| File watching | chokidar | Reliable cross-platform JSONL tail |
| WebSocket | ws | Lightweight, no socket.io overhead |
| Frontend | React + Vite | Fast dev iteration, good ecosystem |
| Charts | Recharts | React-native, good for time-series + bar charts |
| Styling | Tailwind CSS | Utility-first, quick to build dense data UIs |

---

## Running the App

```bash
npm install
npm start          # starts server on localhost:4242, opens browser
```

No wrapping of `claude` — user runs Claude Code as normal in another terminal. The watcher picks up changes automatically.

---

## Out of Scope

- No data is sent anywhere; everything stays local
- No authentication (localhost only)
- No editing or deleting session data
- No alerting / notification system
