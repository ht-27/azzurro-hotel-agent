import { loadRuntimeRules, saveRuntimeRules } from './config.js';
import { HotelApiClient } from './api.js';

function usage() {
  console.log(`
Usage:
  node src/override.js status
  node src/override.js rooms
  node src/override.js bookings
  node src/override.js events [after]
  node src/override.js assign <booking_id> <room>
  node src/override.js clean <room>
  node src/override.js repair <room>
  node src/override.js reply <message_id> <topics_csv> <true|false> <text...>
  node src/override.js block-room <room>
  node src/override.js unblock-room <room>
  node src/override.js block-floor <1-4>
  node src/override.js unblock-floor <1-4>
  node src/override.js rules
`);
}

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  if (!cmd) {
    usage();
    return;
  }

  if (cmd === 'rules') {
    console.log(JSON.stringify(loadRuntimeRules(), null, 2));
    return;
  }
  if (cmd === 'block-room' || cmd === 'unblock-room') {
    const room = String(args[0] || '');
    if (!room) throw new Error('Specify room number');
    const rules = loadRuntimeRules();
    const set = new Set(rules.blockedRooms.map(String));
    if (cmd === 'block-room') set.add(room);
    else set.delete(room);
    rules.blockedRooms = [...set];
    saveRuntimeRules(rules);
    console.log('Updated runtime-rules.json:', rules);
    return;
  }
  if (cmd === 'block-floor' || cmd === 'unblock-floor') {
    const floor = Number(args[0]);
    if (!floor) throw new Error('Specify floor number (1-4)');
    const rules = loadRuntimeRules();
    const set = new Set(rules.blockedFloors.map(Number));
    if (cmd === 'block-floor') set.add(floor);
    else set.delete(floor);
    rules.blockedFloors = [...set];
    saveRuntimeRules(rules);
    console.log('Updated runtime-rules.json:', rules);
    return;
  }

  const api = new HotelApiClient();

  switch (cmd) {
    case 'status':
      console.log(JSON.stringify(await api.getStatus(), null, 2));
      break;
    case 'rooms':
      console.log(JSON.stringify(await api.getRooms(), null, 2));
      break;
    case 'bookings':
      console.log(JSON.stringify(await api.getBookings(), null, 2));
      break;
    case 'events':
      console.log(JSON.stringify(await api.getEvents(Number(args[0] || 0)), null, 2));
      break;
    case 'assign':
      if (!args[0] || !args[1]) throw new Error('Usage: assign <booking_id> <room>');
      console.log(JSON.stringify(await api.assignRoom(args[0], args[1]), null, 2));
      break;
    case 'clean':
      if (!args[0]) throw new Error('Usage: clean <room>');
      console.log(JSON.stringify(await api.cleanRoom(args[0]), null, 2));
      break;
    case 'repair':
      if (!args[0]) throw new Error('Usage: repair <room>');
      console.log(JSON.stringify(await api.repairRoom(args[0]), null, 2));
      break;
    case 'reply': {
      const [messageId, topicsCsv, escalateStr, ...textParts] = args;
      if (!messageId || !topicsCsv || !escalateStr || textParts.length === 0) {
        throw new Error('Usage: reply <message_id> <topics_csv> <true|false> <text...>');
      }
      const topics = topicsCsv.split(',').map((t) => t.trim()).filter(Boolean);
      const escalate = escalateStr.toLowerCase() === 'true';
      const text = textParts.join(' ');
      console.log(JSON.stringify(await api.replyMessage({ messageId, text, topics, escalate }), null, 2));
      break;
    }
    default:
      usage();
  }
}

main().catch((err) => {
  console.error('Override error:', err.message);
  process.exit(1);
});
