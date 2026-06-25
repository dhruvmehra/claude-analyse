'use strict'

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const chokidar = require('chokidar')
const { parseTurn } = require('./parser.js')
const { applyTurn, getSnapshot } = require('./aggregator.js')

const PROJECTS_DIR = process.env.CLAUDE_PROJECTS_DIR || path.join(os.homedir(), '.claude', 'projects')

// Track how many bytes we've read from each file
const fileOffsets = new Map()

function readNewLines(filePath, store, onUpdate) {
  const offset = fileOffsets.get(filePath) || 0
  let stat
  try { stat = fs.statSync(filePath) } catch { return }

  if (stat.size <= offset) return

  let buffer
  try {
    buffer = Buffer.alloc(stat.size - offset)
    const fd = fs.openSync(filePath, 'r')
    fs.readSync(fd, buffer, 0, buffer.length, offset)
    fs.closeSync(fd)
  } catch {
    return
  }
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
