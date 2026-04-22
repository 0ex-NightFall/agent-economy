'use strict';

const fs = require('fs');
const path = require('path');

const logsDir = path.join(__dirname, '..', 'logs');
const logFile = path.join(logsDir, 'run.jsonl');

// Ensure logs directory exists
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

// ANSI colors
const C = {
  reset:   '\x1b[0m',
  bold:    '\x1b[1m',
  dim:     '\x1b[2m',
  cyan:    '\x1b[36m',
  yellow:  '\x1b[33m',
  green:   '\x1b[32m',
  red:     '\x1b[31m',
  magenta: '\x1b[35m',
  blue:    '\x1b[34m',
  white:   '\x1b[37m',
  gray:    '\x1b[90m',
};

const TYPE_COLORS = {
  decision:   C.cyan,
  payment:    C.yellow,
  execution:  C.green,
  rejection:  C.red,
  info:       C.blue,
  summary:    C.magenta,
  error:      C.red,
};

const TYPE_ICONS = {
  decision:   '🧠',
  payment:    '💸',
  execution:  '⚡',
  rejection:  '🚫',
  info:       'ℹ️ ',
  summary:    '📊',
  error:      '❌',
};

function log(type, agent, message, data = {}) {
  const entry = {
    ts: new Date().toISOString(),
    type,
    agent,
    message,
    ...data,
  };

  // Write to JSONL
  fs.appendFileSync(logFile, JSON.stringify(entry) + '\n');

  // Console output
  const color = TYPE_COLORS[type] || C.white;
  const icon  = TYPE_ICONS[type]  || '•';
  const agentTag = agent ? `${C.gray}[${agent}]${C.reset}` : '';
  const costStr  = data.cost != null ? ` ${C.yellow}(-$${data.cost.toFixed(4)} USDC)${C.reset}` : '';
  const balStr   = data.balance != null ? ` ${C.gray}bal: $${data.balance.toFixed(4)}${C.reset}` : '';

  console.log(
    `${icon} ${color}${C.bold}${type.toUpperCase().padEnd(10)}${C.reset} ` +
    `${agentTag} ${color}${message}${C.reset}${costStr}${balStr}`
  );

  if (data.reasoning) {
    console.log(`${C.dim}           → ${data.reasoning}${C.reset}`);
  }
}

function divider(label = '') {
  const line = '─'.repeat(60);
  if (label) {
    const pad = Math.max(0, Math.floor((58 - label.length) / 2));
    console.log(`\n${C.gray}┌${line}┐${C.reset}`);
    console.log(`${C.gray}│${' '.repeat(pad)}${C.bold}${C.white}${label}${C.reset}${C.gray}${' '.repeat(60 - pad - label.length)}│${C.reset}`);
    console.log(`${C.gray}└${line}┘${C.reset}\n`);
  } else {
    console.log(`${C.gray}${line}${C.reset}`);
  }
}

function banner() {
  console.log(`
${C.cyan}${C.bold}
  ╔═══════════════════════════════════════════════════╗
  ║     🤖  AI AGENT ECONOMY  //  USDC nano-payments  ║
  ║        Budget-Aware Autonomous API Selection       ║
  ╚═══════════════════════════════════════════════════╝
${C.reset}`);
}

module.exports = { log, divider, banner, C };
