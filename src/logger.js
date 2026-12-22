import fs from 'node:fs';
import path from 'node:path';
import { CONFIG } from './config.js';

function ensureLogsDir() {
  if (!fs.existsSync(CONFIG.logsDir)) {
    fs.mkdirSync(CONFIG.logsDir, { recursive: true });
  }
}

function makeTimestamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

export class Logger {
  constructor() {
    ensureLogsDir();
    this.sessionFile = path.join(CONFIG.logsDir, `run-${makeTimestamp()}.jsonl`);
    this.latestFile = path.join(CONFIG.logsDir, 'latest.jsonl');
    fs.writeFileSync(this.latestFile, '', 'utf8');
  }

  record(category, payload) {
    const entry = {
      ts: new Date().toISOString(),
      category,
      ...payload,
    };
    const line = JSON.stringify(entry) + '\n';
    try {
      fs.appendFileSync(this.sessionFile, line, 'utf8');
      fs.appendFileSync(this.latestFile, line, 'utf8');
    } catch {
      // Logging should never crash the hotel loop.
    }
  }

  info(hotelTime, msg, extra) {
    const prefix = hotelTime ? `[${hotelTime}]` : '[--:--]';
    console.log(`${prefix} ${msg}`);
    this.record('info', { hotelTime, msg, ...(extra ? { extra } : {}) });
  }

  warn(hotelTime, msg, extra) {
    const prefix = hotelTime ? `[${hotelTime}]` : '[--:--]';
    console.warn(`${prefix} WARN: ${msg}`);
    this.record('warn', { hotelTime, msg, ...(extra ? { extra } : {}) });
  }

  error(hotelTime, msg, extra) {
    const prefix = hotelTime ? `[${hotelTime}]` : '[--:--]';
    console.error(`${prefix} ERROR: ${msg}`);
    this.record('error', { hotelTime, msg, ...(extra ? { extra } : {}) });
  }

  notice(hotelTime, text, rawEvent) {
    const bar = '!'.repeat(72);
    console.log('\n' + bar);
    console.log(`!!! MID-DAY NOTICE RECEIVED at hotel time ${hotelTime || 'unknown'} !!!`);
    console.log(text);
    console.log(bar + '\n\x07');
    this.record('NOTICE', { hotelTime, text, rawEvent });
  }
}
