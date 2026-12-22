import fs from 'node:fs';
import path from 'node:path';
import {
  CONFIG,
  ROOM_SIZE_RANK,
  inferRoomInfo,
  loadRuntimeRules,
} from './config.js';
import { parseBookingComment } from './comments.js';
import { analyzeMessage } from './messages.js';
import { formatMinutes, parseHotelMinutes } from './time.js';

function unwrapList(payload, preferredKeys = []) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];
  for (const key of preferredKeys) {
    if (Array.isArray(payload[key])) return payload[key];
  }
  for (const val of Object.values(payload)) {
    if (Array.isArray(val)) return val;
  }
  return [];
}

function getRoomCode(roomObj) {
  return String(roomObj.room ?? roomObj.room_number ?? roomObj.id);
}

function getBookingId(booking) {
  return booking.booking_id ?? booking.id;
}

function isBookingOccupied(booking) {
  const s = String(booking.status || '').toLowerCase();
  return s === 'checked_in' || s === 'staying' || s === 'occupied' || s === 'in_house';
}

function isBookingCancelled(booking) {
  const s = String(booking.status || '').toLowerCase();
  return s === 'cancelled' || s === 'canceled' || s === 'no_show';
}

function isBookingCheckedOut(booking) {
  const s = String(booking.status || '').toLowerCase();
  return s === 'checked_out' || s === 'completed' || s === 'departed';
}

export class HotelController {
  constructor({ api, logger }) {
    this.api = api;
    this.logger = logger;

    this.hotelTimeStr = null;
    this.hotelTimeMin = null;
    this.dayFinished = false;

    this.rooms = new Map();
    this.bookings = new Map();
    this.seenEventIds = new Set();
    this.nextAfter = 0;

    this.arrivedUnassigned = new Map(); // booking_id -> { bookingId, arrivedAtMin, lastAttemptAt }
    this.pendingMessages = []; // [{ messageId, bookingId, text, receivedAtMin, analysis }]
    this.repliedMessageIds = new Set();

    this.dirtyRooms = new Map(); // room -> { dirtySinceMin }
    this.activeCleaners = new Set(); // rooms currently being cleaned by our calls / server state
    this.cleaningRequestedAt = new Map(); // room -> real timestamp ms

    this.repairQueue = new Map(); // room -> { room, requestedAtMin, reason, bookingId }
    this.activeRepairRoom = null;
    this.repairStartedAtMin = null;
    this.repairRequestedRealAt = 0;

    this.notices = [];
    this.runtimeRules = loadRuntimeRules();

    this.lastRoomsRefresh = 0;
    this.lastBookingsRefresh = 0;
    this.lastSummaryAt = 0;
    this.lastStateSaveAt = 0;
  }

  _updateHotelTime(candidate) {
    if (!candidate) return;
    const min = parseHotelMinutes(candidate);
    if (min !== null) {
      if (this.hotelTimeMin === null || min >= this.hotelTimeMin) {
        this.hotelTimeMin = min;
        this.hotelTimeStr = String(candidate);
      }
    }
  }

  async initialize() {
    this.runtimeRules = loadRuntimeRules();
    const status = await this.api.getStatus();
    this._applyStatus(status);
    await this.refreshRooms();
    await this.refreshBookings();
    await this.pollEvents();
    this.logger.info(
      this.hotelTimeStr,
      `Initialized: ${this.rooms.size} rooms, ${this.bookings.size} bookings, nextAfter=${this.nextAfter}`
    );
    this.saveState();
  }

  _applyStatus(status) {
    if (!status || typeof status !== 'object') return;
    if (status.hotel_time) this._updateHotelTime(status.hotel_time);
    const finished =
      status.finished === true ||
      status.day_finished === true ||
      status.done === true ||
      String(status.status || '').toLowerCase() === 'finished' ||
      String(status.status || '').toLowerCase() === 'completed' ||
      String(status.status || '').toLowerCase() === 'ended';
    if (finished) {
      this.dayFinished = true;
    }
  }

  async refreshRooms() {
    const res = await this.api.getRooms();
    this.lastRoomsRefresh = Date.now();
    if (res?.hotel_time) this._updateHotelTime(res.hotel_time);

    const list = unwrapList(res, ['rooms', 'data']);
    for (const raw of list) {
      const code = getRoomCode(raw);
      const inferred = inferRoomInfo(code);
      const prev = this.rooms.get(code) || {};
      const roomObj = {
        ...prev,
        room: code,
        floor: Number(raw.floor ?? inferred.floor),
        type: String(raw.type ?? inferred.type).toLowerCase(),
        occupied_by: raw.occupied_by ?? null,
        clean: raw.clean !== undefined ? Boolean(raw.clean) : prev.clean ?? true,
        cleaner_inside: Boolean(raw.cleaner_inside),
      };
      this.rooms.set(code, roomObj);

      if (roomObj.cleaner_inside) {
        this.activeCleaners.add(code);
      } else if (
        this.activeCleaners.has(code) &&
        roomObj.clean &&
        Date.now() - (this.cleaningRequestedAt.get(code) || 0) > 2000
      ) {
        this.activeCleaners.delete(code);
      }

      if (!roomObj.clean) {
        if (!this.dirtyRooms.has(code)) {
          this.dirtyRooms.set(code, { dirtySinceMin: this.hotelTimeMin ?? 0 });
        }
      } else {
        this.dirtyRooms.delete(code);
      }
    }
  }

  async refreshBookings() {
    let page = 1;
    let totalPages = 1;

    while (page <= totalPages && page <= 25) {
      const res = await this.api.getBookings(page);
      this.lastBookingsRefresh = Date.now();
      if (res?.hotel_time) this._updateHotelTime(res.hotel_time);

      if (res && Number.isFinite(Number(res.pages))) {
        totalPages = Number(res.pages);
      }

      const list = unwrapList(res, ['bookings', 'data']);
      for (const raw of list) {
        const id = getBookingId(raw);
        if (!id) continue;
        // IMPORTANT: /bookings is refreshed only once per hotel hour!
        // Only seed fields we don't already have newer event-driven data for.
        const prev = this.bookings.get(id);
        if (!prev) {
          this._upsertBooking(raw, 'snapshot');
        } else {
          // Fill missing metadata without overwriting newer status/room/comment changes from events.
          for (const [k, v] of Object.entries(raw)) {
            if (v !== undefined && v !== null && prev[k] === undefined) {
              prev[k] = v;
            }
          }
          // Keep parsed comment in sync if comment was missing before
          if (!prev.comment && raw.comment) {
            prev.comment = raw.comment;
          }
          prev._prefs = parseBookingComment(prev.comment, prev);
        }
      }

      if (list.length === 0) break;
      page += 1;
    }
  }

  _upsertBooking(raw, source = 'event') {
    const id = getBookingId(raw);
    if (!id) return null;
    const prev = this.bookings.get(id) || {};
    const merged = {
      ...prev,
      ...raw,
      booking_id: id,
      _source: source,
      _updatedAtMin: this.hotelTimeMin,
    };
    if (merged.room !== undefined && merged.room !== null) {
      merged.room = String(merged.room);
    }
    merged._prefs = parseBookingComment(merged.comment, merged);
    this.bookings.set(id, merged);
    return merged;
  }

  async pollEvents() {
    let keepFetching = true;
    let safetyPages = 0;

    while (keepFetching && safetyPages < 10) {
      safetyPages += 1;
      const res = await this.api.getEvents(this.nextAfter);
      if (res?.hotel_time) this._updateHotelTime(res.hotel_time);

      const events = unwrapList(res, ['events', 'data']);
      for (const evt of events) {
        const eid = evt.event_id ?? evt.id;
        if (eid !== undefined && eid !== null) {
          if (this.seenEventIds.has(eid)) continue;
          this.seenEventIds.add(eid);
        }
        this._handleEvent(evt);
      }

      if (res && res.next !== undefined && res.next !== null) {
        const nextNum = Number(res.next);
        if (Number.isFinite(nextNum)) {
          if (nextNum === this.nextAfter || events.length === 0) {
            keepFetching = false;
          }
          this.nextAfter = nextNum;
        } else {
          this.nextAfter = res.next;
          keepFetching = events.length >= 50;
        }
      } else {
        keepFetching = events.length >= 50;
        if (events.length > 0) {
          const last = events[events.length - 1];
          if (last.event_id !== undefined) {
            this.nextAfter = last.event_id;
          }
        }
      }

      if (events.length < 50) {
        keepFetching = false;
      }
    }
  }

  _handleEvent(evt) {
    const type = String(evt.type || '');
    const data = evt.data || {};
    const occurredAt = evt.occurred_at || this.hotelTimeStr;
    const occurredMin = parseHotelMinutes(occurredAt) ?? this.hotelTimeMin ?? 0;

    this._updateHotelTime(occurredAt);
    this.logger.record('event', { event: evt });

    switch (type) {
      case 'booking.created': {
        const booking = this._upsertBooking(data, 'booking.created');
        this.logger.info(
          occurredAt,
          `NEW booking ${booking?.booking_id}: ${booking?.guest || '?'} (${booking?.room_type}, step_free=${Boolean(booking?.step_free)}, children=${booking?.children || 0})${booking?.comment ? ` | "${booking.comment}"` : ''}`
        );
        break;
      }

      case 'booking.changed': {
        const id = data.booking_id ?? data.id;
        const changes = data.changes && typeof data.changes === 'object' ? data.changes : data;
        const prev = this.bookings.get(id) || { booking_id: id };
        const merged = this._upsertBooking({ ...prev, ...changes, booking_id: id }, 'booking.changed');
        this.logger.info(
          occurredAt,
          `CHANGED booking ${id}: ${JSON.stringify(changes)} | tags=[${merged?._prefs?.tags?.join(',') || ''}]`
        );
        break;
      }

      case 'booking.cancelled': {
        const id = data.booking_id ?? data.id;
        const prev = this.bookings.get(id) || { booking_id: id };
        this._upsertBooking({ ...prev, status: 'cancelled', booking_id: id }, 'booking.cancelled');
        this.arrivedUnassigned.delete(id);
        this.logger.info(occurredAt, `CANCELLED booking ${id}`);
        break;
      }

      case 'guest.arrived': {
        const id = data.booking_id ?? data.id;
        const prev = this.bookings.get(id) || { booking_id: id };
        const updated = this._upsertBooking({ ...prev, ...data, booking_id: id, status: 'arrived' }, 'guest.arrived');
        if (!updated.room && !this.arrivedUnassigned.has(id)) {
          this.arrivedUnassigned.set(id, {
            bookingId: id,
            arrivedAtMin: occurredMin,
            lastAttemptAt: 0,
          });
        }
        this.logger.info(
          occurredAt,
          `ARRIVED guest ${updated.guest || id} (booking ${id}, type=${updated.room_type}, step_free=${Boolean(updated.step_free)})${updated.comment ? ` | "${updated.comment}"` : ''}`
        );
        break;
      }

      case 'guest.checked_out': {
        const id = data.booking_id ?? data.id;
        const roomCode = data.room !== undefined && data.room !== null ? String(data.room) : null;
        const prev = this.bookings.get(id) || { booking_id: id };
        this._upsertBooking({ ...prev, status: 'checked_out', booking_id: id }, 'guest.checked_out');
        this.arrivedUnassigned.delete(id);

        if (roomCode) {
          const r = this.rooms.get(roomCode);
          if (r) {
            r.occupied_by = null;
            r.clean = false;
          }
          if (!this.dirtyRooms.has(roomCode)) {
            this.dirtyRooms.set(roomCode, { dirtySinceMin: occurredMin });
          }
        }
        this.logger.info(occurredAt, `CHECKED OUT booking ${id} from room ${roomCode || '?'}`);
        break;
      }

      case 'message.received': {
        const messageId = data.message_id ?? data.id;
        const bookingId = data.booking_id;
        const text = String(data.text || '');
        if (!messageId || this.repliedMessageIds.has(messageId)) break;
        if (this.pendingMessages.some((m) => m.messageId === messageId)) break;

        const analysis = analyzeMessage(text);
        this.pendingMessages.push({
          messageId,
          bookingId,
          text,
          receivedAtMin: occurredMin,
          analysis,
        });
        this.logger.info(
          occurredAt,
          `MESSAGE ${messageId} (booking ${bookingId}): "${text}" -> topics=[${analysis.topics.join(',')}] escalate=${analysis.escalate} repair=${analysis.needsRepair}`
        );
        break;
      }

      case 'cleaning.finished': {
        const roomCode = String(data.room);
        this.activeCleaners.delete(roomCode);
        this.cleaningRequestedAt.delete(roomCode);
        this.dirtyRooms.delete(roomCode);
        const r = this.rooms.get(roomCode);
        if (r) {
          r.clean = true;
          r.cleaner_inside = false;
        }
        this.logger.info(occurredAt, `CLEANING FINISHED room ${roomCode}`);
        break;
      }

      case 'repair.finished': {
        const roomCode = String(data.room);
        if (this.activeRepairRoom === roomCode) {
          this.activeRepairRoom = null;
          this.repairStartedAtMin = null;
        }
        this.repairQueue.delete(roomCode);
        this.logger.info(occurredAt, `REPAIR FINISHED room ${roomCode}`);
        break;
      }

      case 'notice': {
        const text = String(data.text || JSON.stringify(data));
        this.notices.push({ occurredAt, occurredMin, text, raw: evt });
        this.logger.notice(occurredAt, text, evt);
        break;
      }

      default: {
        this.logger.info(occurredAt, `EVENT ${type}: ${JSON.stringify(data)}`);
      }
    }
  }

  _isRoomBlocked(roomObj) {
    const blockedRooms = new Set((this.runtimeRules.blockedRooms || []).map(String));
    const blockedFloors = new Set((this.runtimeRules.blockedFloors || []).map(Number));
    return blockedRooms.has(roomObj.room) || blockedFloors.has(roomObj.floor);
  }

  _getBookingRoom(booking) {
    if (booking.room) return String(booking.room);
    for (const r of this.rooms.values()) {
      if (r.occupied_by && String(r.occupied_by) === String(booking.booking_id)) {
        return r.room;
      }
    }
    return null;
  }

  _isRoomOccupied(roomObj) {
    if (roomObj.occupied_by) return true;
    for (const b of this.bookings.values()) {
      if (isBookingCancelled(b) || isBookingCheckedOut(b)) continue;
      if (isBookingOccupied(b) && b.room && String(b.room) === roomObj.room) {
        return true;
      }
    }
    return false;
  }

  _isRoomReservedByOther(roomObj, forBookingId) {
    if (roomObj.occupied_by && String(roomObj.occupied_by) !== String(forBookingId)) {
      return true;
    }
    for (const b of this.bookings.values()) {
      if (String(b.booking_id) === String(forBookingId)) continue;
      if (isBookingCancelled(b) || isBookingCheckedOut(b)) continue;
      if (b.room && String(b.room) === roomObj.room) {
        return true;
      }
    }
    return false;
  }

  _getUpcomingArrivals(windowMin = 90) {
    const now = this.hotelTimeMin ?? 0;
    const list = [];
    for (const b of this.bookings.values()) {
      if (isBookingCancelled(b) || isBookingCheckedOut(b) || isBookingOccupied(b)) continue;
      if (b.room) continue;
      const arr = parseHotelMinutes(b.arrival_time);
      if (arr !== null && arr >= now - 35 && arr <= now + windowMin) {
        list.push(b);
      }
    }
    return list;
  }

  _chooseBestRoom(booking) {
    const prefs = booking._prefs || parseBookingComment(booking.comment, booking);
    const minRank = ROOM_SIZE_RANK[prefs.minRoomType] || 1;
    const upcoming = this._getUpcomingArrivals(90).filter(
      (b) => String(b.booking_id) !== String(booking.booking_id)
    );

    const upcomingStepFreeCount = upcoming.filter((b) => {
      const p = b._prefs || parseBookingComment(b.comment, b);
      return p.stepFree;
    }).length;
    const upcomingFamilyCount = upcoming.filter((b) => {
      const p = b._prefs || parseBookingComment(b.comment, b);
      return p.minRoomType === 'family';
    }).length;

    const freeFloor1Count = [...this.rooms.values()].filter(
      (r) =>
        r.floor === 1 &&
        r.clean &&
        !r.cleaner_inside &&
        !this._isRoomBlocked(r) &&
        !this._isRoomReservedByOther(r, booking.booking_id)
    ).length;

    const freeFamilyCount = [...this.rooms.values()].filter(
      (r) =>
        r.type === 'family' &&
        r.clean &&
        !r.cleaner_inside &&
        !this._isRoomBlocked(r) &&
        !this._isRoomReservedByOther(r, booking.booking_id)
    ).length;

    const candidates = [];
    for (const r of this.rooms.values()) {
      if (this._isRoomBlocked(r)) continue;
      if (!r.clean) continue;
      if (r.cleaner_inside) continue;
      if (this.activeCleaners.has(r.room)) continue;
      if (this._isRoomReservedByOther(r, booking.booking_id)) continue;

      // Hard rule: never smaller than required size
      const rank = ROOM_SIZE_RANK[r.type] || 1;
      if (rank < minRank) continue;

      // Hard rule: step_free must be on floor 1
      if (prefs.stepFree && r.floor !== 1) continue;

      // Start scoring
      let score = 100;

      // Exact size match strongly preferred to preserve larger rooms
      const sizeDelta = rank - minRank;
      if (sizeDelta === 0) score += 25;
      else if (prefs.preferBiggerRoom && sizeDelta === 1) score += 10;
      else score -= sizeDelta * 18;

      // Preserve family rooms if family guests arrive soon
      if (r.type === 'family' && prefs.minRoomType !== 'family') {
        score -= upcomingFamilyCount >= freeFamilyCount ? 45 : 15;
      }

      // Preserve floor 1 for upcoming step_free guests
      if (r.floor === 1 && !prefs.stepFree) {
        score -= upcomingStepFreeCount >= freeFloor1Count ? 60 : 22;
      }

      // Explicit required/preferred/avoided floors + hard min/max bounds
      if (prefs.minFloor !== null && r.floor < prefs.minFloor) {
        score -= 220;
      }
      if (prefs.maxFloor !== null && r.floor > prefs.maxFloor) {
        score -= 220;
      }
      if (prefs.requiredFloors.size > 0) {
        if (prefs.requiredFloors.has(r.floor)) score += 80;
        else score -= 120;
      }
      if (prefs.preferredFloors.size > 0) {
        if (prefs.preferredFloors.has(r.floor)) score += 45;
        else score -= 15;
      }
      if (prefs.avoidFloors.has(r.floor)) {
        score -= 90;
      }

      // High / low floor preferences
      if (prefs.preferHighFloor) {
        score += r.floor * 12;
      }
      if (prefs.preferLowFloor) {
        score += (5 - r.floor) * 10;
      }

      // Specific / avoided rooms
      if (prefs.avoidRooms.has(r.room)) {
        score -= 150;
      }
      if (prefs.preferredRooms.has(r.room)) {
        score += 100;
      }
      if (prefs.nearRoom) {
        const nearFloor = Number(prefs.nearRoom[0]);
        const nearNum = Number(prefs.nearRoom);
        if (r.floor === nearFloor) {
          score += 40 - Math.abs(Number(r.room) - nearNum) * 4;
        }
      }

      // Quiet preference: prefer higher floors & away from lower floor traffic
      if (prefs.preferQuiet) {
        score += r.floor * 8;
        // Slightly favor end rooms (02/04/05) over 01 if lifts are typically near 01
        if (r.room.endsWith('4') || r.room.endsWith('5')) score += 6;
        else if (r.room.endsWith('3')) score += 3;
        else if (r.room.endsWith('1')) score -= 5;
      }

      // Avoid putting a guest into a room with an unresolved repair
      if (this.repairQueue.has(r.room) || this.activeRepairRoom === r.room) {
        score -= 200;
      }

      candidates.push({ room: r, score });
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.score - a.score || Number(a.room.room) - Number(b.room.room));
    return candidates[0].room;
  }

  async processMessages() {
    if (this.runtimeRules.pauseAutoReply) return;
    if (this.pendingMessages.length === 0) return;

    // Sort: safety (30-min SLA) FIRST, then oldest receivedAtMin
    this.pendingMessages.sort((a, b) => {
      if (a.analysis.urgent !== b.analysis.urgent) return a.analysis.urgent ? -1 : 1;
      return a.receivedAtMin - b.receivedAtMin;
    });

    const remaining = [];
    for (const msg of this.pendingMessages) {
      if (this.repliedMessageIds.has(msg.messageId)) continue;

      // Queue repair if message indicates something broken in their room
      if (msg.analysis.needsRepair) {
        const booking = this.bookings.get(msg.bookingId);
        const roomCode = booking ? this._getBookingRoom(booking) : null;
        if (roomCode && !this.repairQueue.has(roomCode) && this.activeRepairRoom !== roomCode) {
          this.repairQueue.set(roomCode, {
            room: roomCode,
            requestedAtMin: msg.receivedAtMin,
            reason: msg.text,
            bookingId: msg.bookingId,
          });
          this.logger.info(
            this.hotelTimeStr,
            `QUEUED REPAIR for room ${roomCode} (from message ${msg.messageId})`
          );
        } else if (!roomCode) {
          this.logger.warn(
            this.hotelTimeStr,
            `Message ${msg.messageId} needs repair, but booking ${msg.bookingId} has no room yet!`
          );
        }
      }

      try {
        await this.api.replyMessage({
          messageId: msg.messageId,
          text: msg.analysis.replyText,
          topics: msg.analysis.topics,
          escalate: msg.analysis.escalate,
        });
        this.repliedMessageIds.add(msg.messageId);
        this.logger.info(
          this.hotelTimeStr,
          `REPLIED ${msg.messageId} topics=[${msg.analysis.topics.join(',')}] escalate=${msg.analysis.escalate}`
        );
      } catch (err) {
        if (err.status === 400 || err.status === 409 || err.status === 422) {
          // Probably already replied or invalid payload; don't spin forever
          this.logger.error(this.hotelTimeStr, `Non-retryable reply error for ${msg.messageId}: ${err.message}`);
          this.repliedMessageIds.add(msg.messageId);
        } else {
          this.logger.warn(this.hotelTimeStr, `Reply failed for ${msg.messageId}, will retry: ${err.message}`);
          remaining.push(msg);
        }
      }
    }

    this.pendingMessages = remaining;
  }

  async processArrivals() {
    if (this.runtimeRules.pauseAutoAssign) return;
    if (this.arrivedUnassigned.size === 0) return;

    // Sort waiting guests: step_free & family first, then longest waiting
    const waiting = [...this.arrivedUnassigned.values()].map((item) => ({
      ...item,
      booking: this.bookings.get(item.bookingId),
    }));

    waiting.sort((a, b) => {
      const pa = a.booking?._prefs;
      const pb = b.booking?._prefs;
      const aUrgent = pa?.stepFree ? 2 : pa?.minRoomType === 'family' ? 1 : 0;
      const bUrgent = pb?.stepFree ? 2 : pb?.minRoomType === 'family' ? 1 : 0;
      if (aUrgent !== bUrgent) return bUrgent - aUrgent;
      return a.arrivedAtMin - b.arrivedAtMin;
    });

    for (const item of waiting) {
      const booking = item.booking;
      if (!booking || isBookingCancelled(booking) || isBookingCheckedOut(booking)) {
        this.arrivedUnassigned.delete(item.bookingId);
        continue;
      }
      if (booking.room) {
        this.arrivedUnassigned.delete(item.bookingId);
        continue;
      }

      const waitMin = (this.hotelTimeMin ?? 0) - item.arrivedAtMin;
      if (waitMin > CONFIG.arrivalWaitLimitMin + 5) {
        this.logger.warn(
          this.hotelTimeStr,
          `Giving up on booking ${item.bookingId} (waited ${waitMin} hotel min)`
        );
        this.arrivedUnassigned.delete(item.bookingId);
        continue;
      }

      const chosen = this._chooseBestRoom(booking);
      if (!chosen) {
        if (Date.now() - item.lastAttemptAt > 10000) {
          this.logger.warn(
            this.hotelTimeStr,
            `No clean suitable room for arriving booking ${item.bookingId} (${booking.room_type}, step_free=${Boolean(booking._prefs?.stepFree)}, wait=${waitMin}m)`
          );
          item.lastAttemptAt = Date.now();
          this.arrivedUnassigned.set(item.bookingId, {
            bookingId: item.bookingId,
            arrivedAtMin: item.arrivedAtMin,
            lastAttemptAt: item.lastAttemptAt,
          });
        }
        continue;
      }

      try {
        await this.api.assignRoom(item.bookingId, chosen.room);
        booking.room = chosen.room;
        booking.status = 'checked_in';
        chosen.occupied_by = item.bookingId;
        this.arrivedUnassigned.delete(item.bookingId);
        this.logger.info(
          this.hotelTimeStr,
          `ASSIGNED booking ${item.bookingId} (${booking.room_type}, step_free=${Boolean(booking._prefs?.stepFree)}) -> room ${chosen.room} (${chosen.type}, floor ${chosen.floor}) [wait=${waitMin}m]`
        );
      } catch (err) {
        this.logger.error(
          this.hotelTimeStr,
          `Failed to assign booking ${item.bookingId} -> ${chosen.room}: ${err.message}`
        );
      }
    }
  }

  async processCleaning() {
    if (this.runtimeRules.pauseAutoClean) return;

    // Clean up stale local activeCleaners if more than 45 hotel min passed without event
    if (this.activeCleaners.size >= CONFIG.maxCleaners) {
      return;
    }

    const upcoming = this._getUpcomingArrivals(90);
    const needFloor1 = upcoming.some((b) => b._prefs?.stepFree);
    const needFamily = upcoming.some((b) => b._prefs?.minRoomType === 'family');
    const needDouble = upcoming.some((b) => b._prefs?.minRoomType === 'double');
    const waitingNow = [...this.arrivedUnassigned.values()]
      .map((w) => this.bookings.get(w.bookingId))
      .filter(Boolean);

    const candidates = [];
    for (const [roomCode, info] of this.dirtyRooms.entries()) {
      const r = this.rooms.get(roomCode);
      if (!r) continue;
      if (r.clean) {
        this.dirtyRooms.delete(roomCode);
        continue;
      }
      // Still clean blocked rooms if empty (e.g. notice requires room empty & clean!)
      // unless explicitly paused via runtimeRules.noCleanRooms.
      if (this.runtimeRules.noCleanRooms?.map(String).includes(roomCode)) continue;
      // CRITICAL RULE: NEVER send a cleaner into an occupied room!
      if (this._isRoomOccupied(r)) continue;
      if (r.cleaner_inside || this.activeCleaners.has(roomCode)) continue;

      const dirtyAgeMin = (this.hotelTimeMin ?? 0) - (info.dirtySinceMin ?? 0);
      let priority = dirtyAgeMin;

      // Boost rooms needed RIGHT NOW by waiting guests!
      for (const wb of waitingNow) {
        const minRank = ROOM_SIZE_RANK[wb._prefs?.minRoomType || wb.room_type || 'single'] || 1;
        const rRank = ROOM_SIZE_RANK[r.type] || 1;
        if (rRank >= minRank && (!wb._prefs?.stepFree || r.floor === 1)) {
          priority += 300;
        }
      }

      // Boost rooms nearing 4-hour SLA (240 min)
      if (dirtyAgeMin >= 150) priority += 200;
      else if (dirtyAgeMin >= 110) priority += 100;

      // Boost rooms matching upcoming arrival demand
      if (needFloor1 && r.floor === 1) priority += 60;
      if (needFamily && r.type === 'family') priority += 50;
      if (needDouble && r.type === 'double') priority += 25;

      candidates.push({ room: r, priority, dirtyAgeMin });
    }

    candidates.sort((a, b) => b.priority - a.priority);

    for (const item of candidates) {
      if (this.activeCleaners.size >= CONFIG.maxCleaners) break;
      const roomCode = item.room.room;

      try {
        await this.api.cleanRoom(roomCode);
        this.activeCleaners.add(roomCode);
        this.cleaningRequestedAt.set(roomCode, Date.now());
        item.room.cleaner_inside = true;
        this.logger.info(
          this.hotelTimeStr,
          `CLEAN started room ${roomCode} (dirty for ${item.dirtyAgeMin}m, active=${this.activeCleaners.size}/${CONFIG.maxCleaners})`
        );
      } catch (err) {
        this.logger.warn(this.hotelTimeStr, `Failed to clean room ${roomCode}: ${err.message}`);
        if (/busy|cleaner/i.test(err.message)) {
          break;
        }
      }
    }
  }

  async processRepairs() {
    if (this.runtimeRules.pauseAutoRepair) return;
    if (this.activeRepairRoom) return;
    if (this.repairQueue.size === 0) return;

    const jobs = [...this.repairQueue.values()].sort(
      (a, b) => a.requestedAtMin - b.requestedAtMin
    );

    const job = jobs[0];
    const r = this.rooms.get(job.room);
    if (r && this._isRoomBlocked(r) && !this.runtimeRules.allowBlockedRepair) {
      return;
    }

    try {
      await this.api.repairRoom(job.room);
      this.activeRepairRoom = job.room;
      this.repairStartedAtMin = this.hotelTimeMin ?? 0;
      this.repairRequestedRealAt = Date.now();
      this.logger.info(
        this.hotelTimeStr,
        `REPAIR started room ${job.room} (reason: "${job.reason.slice(0, 80)}")`
      );
    } catch (err) {
      this.logger.warn(this.hotelTimeStr, `Failed to start repair for room ${job.room}: ${err.message}`);
    }
  }

  async tick() {
    // Hot-reload runtime rules so live overrides work immediately during final run
    this.runtimeRules = loadRuntimeRules();

    const now = Date.now();
    await this.pollEvents();

    if (now - this.lastRoomsRefresh >= CONFIG.roomsRefreshEveryMs) {
      await this.refreshRooms();
    }
    if (now - this.lastBookingsRefresh >= CONFIG.bookingsRefreshEveryMs) {
      await this.refreshBookings();
    }

    // Priority order: safety/messages -> arriving guests -> repairs -> cleaning
    await this.processMessages();
    await this.processArrivals();
    await this.processRepairs();
    await this.processCleaning();

    // Check status periodically
    if (now - this.lastSummaryAt >= 15000) {
      const status = await this.api.getStatus();
      this._applyStatus(status);
      this.printSummary();
      this.lastSummaryAt = now;
    }

    if (now - this.lastStateSaveAt >= 10000) {
      this.saveState();
      this.lastStateSaveAt = now;
    }
  }

  printSummary() {
    const rooms = [...this.rooms.values()];
    const cleanFree = rooms.filter((r) => r.clean && !this._isRoomOccupied(r) && !this._isRoomBlocked(r)).length;
    const occupied = rooms.filter((r) => this._isRoomOccupied(r)).length;
    const dirty = this.dirtyRooms.size;
    const blocked = rooms.filter((r) => this._isRoomBlocked(r)).length;

    this.logger.info(
      this.hotelTimeStr || formatMinutes(this.hotelTimeMin),
      `SUMMARY | freeClean=${cleanFree} occupied=${occupied} dirty=${dirty} blocked=${blocked} | cleaners=${this.activeCleaners.size}/${CONFIG.maxCleaners} repair=${this.activeRepairRoom || 'idle'} (q=${this.repairQueue.size}) | waiting=${this.arrivedUnassigned.size} msgsQ=${this.pendingMessages.length} notices=${this.notices.length}`
    );
  }

  saveState() {
    const snapshot = {
      savedAt: new Date().toISOString(),
      hotelTime: this.hotelTimeStr,
      nextAfter: this.nextAfter,
      dayFinished: this.dayFinished,
      notices: this.notices,
      waitingGuests: [...this.arrivedUnassigned.values()],
      activeCleaners: [...this.activeCleaners],
      activeRepairRoom: this.activeRepairRoom,
      repairQueue: [...this.repairQueue.values()],
      dirtyRooms: [...this.dirtyRooms.entries()],
      pendingMessages: this.pendingMessages,
      repliedMessageCount: this.repliedMessageIds.size,
      runtimeRules: this.runtimeRules,
    };
    try {
      fs.writeFileSync(
        path.join(CONFIG.logsDir, 'state.json'),
        JSON.stringify(snapshot, null, 2) + '\n',
        'utf8'
      );
    } catch {
      // Non-fatal
    }
  }
}
