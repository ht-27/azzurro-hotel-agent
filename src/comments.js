import { ROOM_SIZE_RANK } from './config.js';

function bumpSize(current, target) {
  const curRank = ROOM_SIZE_RANK[current] || 1;
  const tgtRank = ROOM_SIZE_RANK[target] || 1;
  return tgtRank > curRank ? target : current;
}

const FLOOR_WORD_MAP = {
  ground: 1,
  first: 1,
  '1st': 1,
  one: 1,
  '1': 1,
  second: 2,
  '2nd': 2,
  two: 2,
  '2': 2,
  third: 3,
  '3rd': 3,
  three: 3,
  '3': 3,
  fourth: 4,
  '4th': 4,
  four: 4,
  '4': 4,
  top: 4,
};

const FLOOR_TOKEN = '(?:ground|first|second|third|fourth|top|1st|2nd|3rd|4th|one|two|three|four|[1-4])';

function toFloorNum(token) {
  if (!token) return null;
  const n = FLOOR_WORD_MAP[String(token).toLowerCase()];
  return n >= 1 && n <= 4 ? n : null;
}

/**
 * Extracts structured room constraints and preferences from a booking comment.
 */
export function parseBookingComment(comment = '', booking = {}) {
  const raw = String(comment || '').trim();
  const text = raw.toLowerCase();

  const result = {
    raw,
    stepFree: Boolean(booking.step_free),
    requiredFloors: new Set(),
    preferredFloors: new Set(),
    avoidFloors: new Set(),
    minFloor: null,
    maxFloor: null,
    preferHighFloor: false,
    preferLowFloor: false,
    preferQuiet: false,
    preferConnecting: false,
    nearRoom: null,
    preferredRooms: new Set(),
    avoidRooms: new Set(),
    minRoomType: (booking.room_type || 'single').toLowerCase(),
    preferBiggerRoom: false,
    earlyCheckin: false,
    lateArrival: false,
    tags: [],
  };

  if (result.stepFree) {
    result.requiredFloors.add(1);
    result.minFloor = 1;
    result.maxFloor = 1;
    result.tags.push('step_free');
  }

  // Children constraint safety check
  const children = Number(booking.children || 0);
  if (children > 0) {
    if (result.minRoomType === 'single') {
      result.minRoomType = 'double';
      result.tags.push('children->min_double');
    }
    if (children >= 2) {
      result.minRoomType = bumpSize(result.minRoomType, 'family');
      result.tags.push('children>=2->family');
    } else {
      result.preferBiggerRoom = true;
    }
  }

  if (!text) return result;

  // Check if guest explicitly retracts/negates prior mobility/stair concerns
  const mobilityRetracted =
    /\b(?:ignore\s+what\s+i\s+said|fine\s+again|completely\s+fine|no\s+longer\s+(?:need|use)|don'?t\s+need\s+(?:step[- ]?free|ground\s+floor|floor\s*1)|can\s+(?:do|use|manage)\s+stairs\s+(?:again|now|fine))\b/.test(text);

  // Step-free / ground-floor mobility needs (English + multilingual)
  const stepFreePatterns = [
    /\bstep[- ]?free\b/,
    /\bwheelchair\b/,
    /\bmobility\b/,
    /\bdisab(?:led|ility)\b/,
    /\b(?:no|avoid|cannot do|can't do|unable to use|hard to use|struggle with|bad|trouble with|hate|difficulty with)\s+(?:the\s+)?stairs\b/,
    /\bstairs\b.*\b(?:hard|difficult|problem|issue|pain|cannot|can't|unable|avoid|no)\b/,
    /\b(?:can'?t|cannot|unable\s+to)\s+(?:manage|do|climb)\s+(?:even\s+)?(?:a\s+single\s+|any\s+|the\s+)?steps?\b/,
    /\bcrutch(?:es)?\b/,
    /\bwalker\b/,
    /\bknee(?:s)?\b/,
    /\bhip\b/,
    /\bpram\b/,
    /\bstroller\b/,
    /\bbuggy\b/,
    /\bpushchair\b/,
    /\bground\s+floor\b/,
    /\bno\s+lift\b/,
    /\bno\s+elevator\b/,
    /\bheavy\s+luggage\b/,
    /\bcan'?t\s+climb\b/,
    /\bcannot\s+climb\b/,
    /\bsilla\s+de\s+ruedas\b|\bplanta\s+baja\b|\bsin\s+escaleras\b/,
    /\bfauteuil\s+roulant\b|\brez-de-chauss[eé]e\b|\bsans\s+escaliers\b/,
    /\brollstuhl\b|\berdgeschoss\b|\bohne\s+treppen\b/,
  ];
  const avoidGround = /\b(?:not|no|avoid|hate|away from)\s+(?:on\s+)?(?:the\s+)?ground\s+floor\b/.test(text);
  if (!avoidGround && !mobilityRetracted && stepFreePatterns.some((re) => re.test(text))) {
    result.stepFree = true;
    result.requiredFloors.add(1);
    result.minFloor = 1;
    result.maxFloor = 1;
    result.tags.push('comment:step_free');
  }

  // Scared of heights / vertigo / two lowest levels -> max floor 2
  if (
    /\b(?:scared|afraid|fear)\s+of\s+heights\b|\bvertigo\b|\bdon'?t\s+like\s+heights\b|\bpanics?\s+(?:when|if)\s+.*looks?\s+down\b|\btwo\s+lowest\s+(?:levels|floors)\b|\blowest\s+two\s+(?:levels|floors)\b|\b(?:first|1st)\s+or\s+(?:second|2nd)\s+(?:floor|level)\b/.test(text)
  ) {
    result.maxFloor = result.maxFloor === null ? 2 : Math.min(result.maxFloor, 2);
    result.avoidFloors.add(3);
    result.avoidFloors.add(4);
    result.preferLowFloor = true;
    result.tags.push('max_floor:2(heights/low)');
  }

  // Max floor constraints:
  // "nothing above the second floor", "no higher than floor 2", "floor 2 or lower", "below floor 3"
  const maxRe1 = new RegExp(`\\b(?:nothing|not|no)\\s+(?:above|higher\\s+than|over)\\s+(?:the\\s+)?(?:floor\\s*(${FLOOR_TOKEN})|(${FLOOR_TOKEN})\\s*(?:floor|level))\\b`, 'g');
  for (const m of text.matchAll(maxRe1)) {
    const fl = toFloorNum(m[1] || m[2]);
    if (fl) {
      result.maxFloor = result.maxFloor === null ? fl : Math.min(result.maxFloor, fl);
      for (let f = fl + 1; f <= 4; f++) result.avoidFloors.add(f);
      result.tags.push(`max_floor:${fl}`);
    }
  }
  const maxRe2 = new RegExp(`\\b(?:floor\\s*(${FLOOR_TOKEN})|(${FLOOR_TOKEN})\\s*floor)\\s+or\\s+(?:lower|below|under)\\b`, 'g');
  for (const m of text.matchAll(maxRe2)) {
    const fl = toFloorNum(m[1] || m[2]);
    if (fl) {
      result.maxFloor = result.maxFloor === null ? fl : Math.min(result.maxFloor, fl);
      for (let f = fl + 1; f <= 4; f++) result.avoidFloors.add(f);
      result.tags.push(`max_floor:${fl}`);
    }
  }
  const maxRe3 = new RegExp(`\\b(?:below|under)\\s+(?:the\\s+)?(?:floor\\s*(${FLOOR_TOKEN})|(${FLOOR_TOKEN})\\s*floor)\\b`, 'g');
  for (const m of text.matchAll(maxRe3)) {
    const fl = toFloorNum(m[1] || m[2]);
    if (fl && fl > 1) {
      const cap = fl - 1;
      result.maxFloor = result.maxFloor === null ? cap : Math.min(result.maxFloor, cap);
      for (let f = fl; f <= 4; f++) result.avoidFloors.add(f);
      result.tags.push(`max_floor:${cap}`);
    }
  }

  // Min floor constraints:
  // "floor 3 or higher", "at least floor 3", "nothing below floor 3", "above floor 2"
  const minRe1 = new RegExp(`\\b(?:floor\\s*(${FLOOR_TOKEN})|(${FLOOR_TOKEN})\\s*floor)\\s+or\\s+(?:higher|above|up)\\b`, 'g');
  for (const m of text.matchAll(minRe1)) {
    const fl = toFloorNum(m[1] || m[2]);
    if (fl) {
      result.minFloor = result.minFloor === null ? fl : Math.max(result.minFloor, fl);
      for (let f = 1; f < fl; f++) result.avoidFloors.add(f);
      result.tags.push(`min_floor:${fl}`);
    }
  }
  const minRe2 = new RegExp(`\\b(?:at\\s+least|nothing\\s+below|no\\s+lower\\s+than|not\\s+below)\\s+(?:the\\s+)?(?:floor\\s*(${FLOOR_TOKEN})|(${FLOOR_TOKEN})\\s*floor)\\b`, 'g');
  for (const m of text.matchAll(minRe2)) {
    const fl = toFloorNum(m[1] || m[2]);
    if (fl) {
      result.minFloor = result.minFloor === null ? fl : Math.max(result.minFloor, fl);
      for (let f = 1; f < fl; f++) result.avoidFloors.add(f);
      result.tags.push(`min_floor:${fl}`);
    }
  }
  const minRe3 = new RegExp(`\\b(?:above|higher\\s+than)\\s+(?:the\\s+)?(?:floor\\s*(${FLOOR_TOKEN})|(${FLOOR_TOKEN})\\s*floor)\\b`, 'g');
  for (const m of text.matchAll(minRe3)) {
    const fl = toFloorNum(m[1] || m[2]);
    const idx = m.index || 0;
    const before = text.slice(Math.max(0, idx - 12), idx);
    if (/\b(?:nothing|not|no)\s+$/.test(before)) continue;
    if (fl && fl < 4) {
      const floorMin = fl + 1;
      result.minFloor = result.minFloor === null ? floorMin : Math.max(result.minFloor, floorMin);
      for (let f = 1; f <= fl; f++) result.avoidFloors.add(f);
      result.tags.push(`min_floor:${floorMin}`);
    }
  }

  // Negated specific floors
  if (avoidGround) {
    result.avoidFloors.add(1);
    result.tags.push('avoid_floor:1');
  }
  const avoidRe = new RegExp(`\\b(?:not|no|avoid|away\\s+from|skip|never)\\s+(?:on\\s+)?(?:the\\s+)?(?:floor\\s*(${FLOOR_TOKEN})|(${FLOOR_TOKEN})\\s*floor)\\b`, 'g');
  for (const m of text.matchAll(avoidRe)) {
    const fl = toFloorNum(m[1] || m[2]);
    if (fl) {
      result.avoidFloors.add(fl);
      result.tags.push(`avoid_floor:${fl}`);
    }
  }

  // Explicit preferred/required floor
  const explicitFloorRe = new RegExp(`\\b(?:floor|level)\\s*(${FLOOR_TOKEN})\\b|\\b(${FLOOR_TOKEN})\\s*floor\\b`, 'g');
  for (const m of text.matchAll(explicitFloorRe)) {
    const fl = toFloorNum(m[1] || m[2]);
    if (!fl) continue;
    const idx = m.index || 0;
    const before = text.slice(Math.max(0, idx - 22), idx);
    const after = text.slice(idx + m[0].length, idx + m[0].length + 14);
    if (/\b(?:not|no|avoid|away from|skip|above|higher than|below|under|lower than)\s+(?:on\s+)?(?:the\s+)?$/.test(before)) {
      continue;
    }
    if (/^\s+or\s+(?:higher|above|lower|below|under|up)\b/.test(after)) {
      continue;
    }
    result.preferredFloors.add(fl);
    if (/\b(?:must|need|only|require)\b/.test(before) || (fl === 1 && /\b(?:stairs|mobility|wheelchair|knee|stroller|pram|buggy)\b/.test(text))) {
      result.requiredFloors.add(fl);
    }
    result.tags.push(`floor:${fl}`);
  }

  // High / low floor preferences
  if (/\b(?:high|top|upper|highest)\s+floor\b/.test(text) && !result.stepFree && result.maxFloor === null) {
    result.preferHighFloor = true;
    result.tags.push('high_floor');
  }
  if (/\b(?:low|lower|lowest|bottom)\s+floor\b/.test(text) && result.minFloor === null) {
    result.preferLowFloor = true;
    result.tags.push('low_floor');
  }

  // Avoid specific rooms
  for (const m of text.matchAll(/\b(?:not|no|avoid|never|don'?t put (?:me|us) in)\s+(?:room\s*)?([1-4]0[1-5])\b/g)) {
    result.avoidRooms.add(m[1]);
    result.tags.push(`avoid_room:${m[1]}`);
  }

  // Near another room
  const nearMatch = text.match(/\b(?:near|next to|beside|close to|same floor as|with)\s+(?:room\s*)?([1-4]0[1-5])\b/);
  if (nearMatch) {
    result.nearRoom = nearMatch[1];
    result.preferredFloors.add(Number(nearMatch[1][0]));
    result.tags.push(`near_room:${nearMatch[1]}`);
  }

  // Specific requested room
  for (const m of text.matchAll(/\broom\s*([1-4]0[1-5])\b/g)) {
    const room = m[1];
    if (!result.avoidRooms.has(room) && result.nearRoom !== room) {
      result.preferredRooms.add(room);
      result.tags.push(`prefer_room:${room}`);
    }
  }

  // Quiet / street noise
  if (/\b(?:street|road|traffic)\s+noise\b|\bnoisy\s+(?:street|road)\b/.test(text) && !result.stepFree) {
    result.preferQuiet = true;
    result.preferHighFloor = true;
    if (result.minFloor === null) {
      result.avoidFloors.add(1);
    }
    result.tags.push('quiet:street_noise');
  } else if (
    /\b(?:quiet|silent|peaceful|light sleeper|noise[- ]sensitive|keeps? (?:me|us) awake|away from (?:the )?(?:lift|elevator|stairs|street|road|reception|lobby|bar)|not near (?:the )?(?:lift|elevator|stairs|street|road|reception|lobby|bar)|end of (?:the )?(?:corridor|hall)|corner room|no noise)\b/.test(text)
  ) {
    result.preferQuiet = true;
    result.tags.push('quiet');
  }

  // Room size upgrades mentioned in comment
  if (/\b(?:family room|need(?:s)? a family|3 adults|4 adults|3 guests|4 guests|two kids|2 kids|two children|2 children|extra bed|rollaway|sofa bed|cot and|crib and|bunk)\b/.test(text)) {
    result.minRoomType = bumpSize(result.minRoomType, 'family');
    result.tags.push('upgrade:family');
  } else if (/\b(?:double room|double bed|bigger (?:room|bed|one)|larger (?:room|bed|one)|bigger than|larger than|joining (?:me|us)|two of us|2 of us|upgrade|spacious|two beds|twin|separate beds|cot|crib|baby|toddler|infant|couple|2 adults|two adults|partner|wife|husband|sister|brother|friend is coming|more space)\b/.test(text)) {
    result.minRoomType = bumpSize(result.minRoomType, 'double');
    result.preferBiggerRoom = true;
    result.tags.push('upgrade:double_or_bigger');
  }

  // Timing hints
  if (/\b(?:early check[- ]?in|arriv(?:e|ing) early|drop (?:off )?(?:my |our )?(?:bags|luggage))\b/.test(text)) {
    result.earlyCheckin = true;
    result.tags.push('early_checkin');
  }
  if (/\b(?:late arrival|arriv(?:e|ing) late|delayed|after (?:20|21|22|23|midnight|9\s*pm|10\s*pm|11\s*pm))\b/.test(text)) {
    result.lateArrival = true;
    result.tags.push('late_arrival');
  }

  // Safety note: step_free always wins floor 1.
  if (result.stepFree) {
    result.avoidFloors.delete(1);
    result.preferHighFloor = false;
    result.minFloor = 1;
    result.maxFloor = 1;
  }

  return result;
}
