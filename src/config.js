import fs from 'node:fs';
import path from 'node:path';

function loadDotEnv(filePath = path.resolve(process.cwd(), '.env')) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadDotEnv();

export const CONFIG = {
  apiBase: (process.env.HOTEL_API_BASE || 'https://ai-interview.azzurrohotels.com/api/hotel/v1').replace(/\/+$/, ''),
  apiKey: process.env.HOTEL_API_KEY || '',
  pollIntervalMs: Number(process.env.POLL_INTERVAL_MS || 2500),
  roomsRefreshEveryMs: Number(process.env.ROOMS_REFRESH_EVERY_MS || 5000),
  bookingsRefreshEveryMs: Number(process.env.BOOKINGS_REFRESH_EVERY_MS || 30000),
  minRequestGapMs: Number(process.env.MIN_REQUEST_GAP_MS || 320),
  requestTimeoutMs: Number(process.env.REQUEST_TIMEOUT_MS || 10000),
  maxRetries: Number(process.env.MAX_RETRIES || 4),
  maxCleaners: 2,
  maxRepairWorkers: 1,
  cleaningDurationMin: 30,
  cleaningSlaMin: 240,
  repairDurationMin: 45,
  repairSlaMin: 120,
  replySlaMin: 120,
  safetyReplySlaMin: 30,
  arrivalWaitLimitMin: 30,
  runtimeRulesPath: path.resolve(process.cwd(), 'runtime-rules.json'),
  logsDir: path.resolve(process.cwd(), 'logs'),
};

export const ROOM_SIZE_RANK = {
  single: 1,
  double: 2,
  family: 3,
};

export const VALID_TOPICS = [
  'room_problem',
  'noise',
  'late_arrival',
  'early_checkin',
  'refund',
  'lost_property',
  'safety',
  'question',
];

export function inferRoomInfo(roomCode) {
  const s = String(roomCode);
  const num = Number(s);
  const floor = Math.floor(num / 100);
  const last = num % 10;
  let type = 'single';
  if (last === 3 || last === 4) type = 'double';
  else if (last === 5) type = 'family';
  return { room: s, floor, type };
}

export function loadRuntimeRules() {
  const defaults = {
    blockedRooms: [],
    blockedFloors: [],
    pauseAutoAssign: false,
    pauseAutoClean: false,
    pauseAutoRepair: false,
    pauseAutoReply: false,
    roomNotes: {},
  };
  if (!fs.existsSync(CONFIG.runtimeRulesPath)) return defaults;
  try {
    const parsed = JSON.parse(fs.readFileSync(CONFIG.runtimeRulesPath, 'utf8'));
    return {
      ...defaults,
      ...parsed,
      blockedRooms: (parsed.blockedRooms || []).map(String),
      blockedFloors: (parsed.blockedFloors || []).map(Number),
    };
  } catch {
    return defaults;
  }
}

export function saveRuntimeRules(rules) {
  fs.writeFileSync(CONFIG.runtimeRulesPath, JSON.stringify(rules, null, 2) + '\n', 'utf8');
}
