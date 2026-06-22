# Claude Token Analytics — Design Spec

**Date:** 2026-06-22  
**Status:** Approved

---

## Overview

A local web dashboard for deeply understanding how Claude Code works at the LLM level — what exact context is sent to the model on every turn, what the model responded, and where tokens are going. Secondary goals: token consumption analytics, cost estimates by session/project/month, tool usage breakdown, and loop detection. The dashboard runs as a Node.js server on `localhost:4242`. The user runs Claude Code normally in one terminal and opens the dashboard in a browser window alongside it.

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
  projectName: string,        // last hyphen-segment of folder name (e.g. "-Users-…-claude-analyse" → "claude-analyse"); falls back to full folder name if parsing fails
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
  primaryTool: string | null, // first tool called in this turn; all turn tokens attributed here
  rawContent: object[],       // full message content blocks for inspector
}
```

### Aggregate Stats (computed live)
Token attribution rule: all tokens in a turn are attributed to the first tool called in that turn (`primaryTool`). Turns with no tool calls are attributed to `"<text>"`. This is a simplification — a turn with multiple tool calls only credits the first — but it's consistent and avoids double-counting.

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

A sequence of 3 or more consecutive turns calling the same tool name within a session is flagged as a loop candidate. "Identical" is defined as same tool name only — inputs are not compared. Displayed as a warning badge in Session Detail (e.g. `Bash × 5 consecutive`). Not an error — just a callout to draw attention.

---

## Dashboard Views

### 1. Overview (default)
- Stats bar: total cost today / this week / all time, total tokens, sessions with activity today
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
The primary view for understanding what Claude Code is actually doing at the LLM level.

- **Request side**: exact system prompt (full text), full conversation history sent for this turn, all tool definitions provided, any injected context (hooks, memory files, skill content)
- **Response side**: full assistant response — thinking blocks, text output, every tool call with its exact input arguments
- **Tool results**: what each tool returned (file contents, bash output, search results, etc.)
- Raw token breakdown for the turn (input / output / cache create / cache read)
- Syntax-highlighted JSON for tool inputs/outputs, markdown rendering for text
- Scrollable, with section collapsing for large content blocks

### 5. Tools
- Bar chart: top tools by call count + by tokens consumed
- Table: tool name, total calls, avg tokens/call, total cost attributed

### 6. Monthly
- Month picker (current month default)
- Daily cost bar chart — stacked bars by model per day
- Monthly totals: total cost, total tokens, sessions, most expensive project
- Per-project breakdown table: sessions, turns, tokens, cost
- Token type split: input vs output vs cache create vs cache read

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
