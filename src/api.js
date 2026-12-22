import { CONFIG } from './config.js';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class ApiError extends Error {
  constructor(message, { status, body, method, path } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
    this.method = method;
    this.path = path;
  }
}

export class HotelApiClient {
  constructor({ apiBase = CONFIG.apiBase, apiKey = CONFIG.apiKey, logger = null } = {}) {
    if (!apiKey) {
      throw new Error('Missing HOTEL_API_KEY. Set it in .env before starting.');
    }
    this.apiBase = apiBase.replace(/\/+$/, '');
    this.apiKey = apiKey;
    this.logger = logger;
    this.lastRequestAt = 0;
    this.queue = Promise.resolve();
    this.lastHotelTime = null;
  }

  async _throttle() {
    const now = Date.now();
    const waitMs = Math.max(0, CONFIG.minRequestGapMs - (now - this.lastRequestAt));
    if (waitMs > 0) {
      await sleep(waitMs);
    }
    this.lastRequestAt = Date.now();
  }

  request(method, apiPath, body = undefined) {
    const run = async () => {
      const url = `${this.apiBase}${apiPath.startsWith('/') ? apiPath : '/' + apiPath}`;
      let attempt = 0;

      while (true) {
        attempt += 1;
        await this._throttle();

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), CONFIG.requestTimeoutMs);

        try {
          const headers = {
            Authorization: `Bearer ${this.apiKey}`,
            Accept: 'application/json',
          };
          const init = {
            method,
            headers,
            signal: controller.signal,
          };
          if (body !== undefined) {
            headers['Content-Type'] = 'application/json';
            init.body = JSON.stringify(body);
          }

          const res = await fetch(url, init);
          clearTimeout(timer);

          const text = await res.text();
          let json = null;
          if (text) {
            try {
              json = JSON.parse(text);
            } catch {
              json = { raw: text };
            }
          }

          if (json && typeof json === 'object' && json.hotel_time) {
            this.lastHotelTime = json.hotel_time;
          }

          if (this.logger) {
            this.logger.record('api', {
              method,
              path: apiPath,
              status: res.status,
              attempt,
              ...(body !== undefined ? { requestBody: body } : {}),
              response: json,
            });
          }

          if (res.ok) {
            return json;
          }

          const shouldRetry = res.status === 429 || res.status === 408 || res.status >= 500;
          if (shouldRetry && attempt <= CONFIG.maxRetries) {
            const retryAfterHeader = res.headers.get('retry-after');
            const retryAfterMs = retryAfterHeader && Number.isFinite(Number(retryAfterHeader))
              ? Number(retryAfterHeader) * 1000
              : Math.min(4000, 400 * 2 ** (attempt - 1));
            await sleep(retryAfterMs);
            continue;
          }

          throw new ApiError(
            `${method} ${apiPath} failed with HTTP ${res.status}: ${text.slice(0, 300)}`,
            { status: res.status, body: json, method, path: apiPath }
          );
        } catch (err) {
          clearTimeout(timer);
          if (err instanceof ApiError) throw err;

          const isRetryableNetwork =
            err.name === 'AbortError' ||
            err.name === 'TypeError' ||
            /fetch|network|timeout|ECONNRESET|ETIMEDOUT|UND_ERR/i.test(String(err.message));

          if (isRetryableNetwork && attempt <= CONFIG.maxRetries) {
            await sleep(Math.min(4000, 400 * 2 ** (attempt - 1)));
            continue;
          }

          throw new ApiError(`${method} ${apiPath} network error: ${err.message}`, {
            status: 0,
            body: null,
            method,
            path: apiPath,
          });
        }
      }
    };

    const next = this.queue.then(run, run);
    this.queue = next.catch(() => {});
    return next;
  }

  getStatus() {
    return this.request('GET', '/status');
  }

  getRooms() {
    return this.request('GET', '/rooms');
  }

  getBookings(page = 1) {
    const query = page > 1 ? `?page=${encodeURIComponent(page)}` : '';
    return this.request('GET', `/bookings${query}`);
  }

  getEvents(after = 0) {
    return this.request('GET', `/events?after=${encodeURIComponent(after)}`);
  }

  assignRoom(bookingId, room) {
    return this.request('POST', '/assign', {
      booking_id: bookingId,
      room: String(room),
    });
  }

  cleanRoom(room) {
    return this.request('POST', '/clean', {
      room: String(room),
    });
  }

  repairRoom(room) {
    return this.request('POST', '/repair', {
      room: String(room),
    });
  }

  replyMessage({ messageId, text, topics, escalate }) {
    return this.request('POST', '/reply', {
      message_id: messageId,
      text,
      topics,
      escalate: Boolean(escalate),
    });
  }
}
