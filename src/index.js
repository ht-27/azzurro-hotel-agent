import { CONFIG } from './config.js';
import { Logger } from './logger.js';
import { HotelApiClient } from './api.js';
import { HotelController } from './hotel.js';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const logger = new Logger();
  const api = new HotelApiClient({ logger });
  const hotel = new HotelController({ api, logger });

  let stopping = false;
  process.on('SIGINT', () => {
    stopping = true;
    logger.info(hotel.hotelTimeStr, 'Stopping gracefully...');
  });
  process.on('SIGTERM', () => {
    stopping = true;
  });

  logger.info(null, `Starting Azzurro Hotel Agent -> ${CONFIG.apiBase}`);
  logger.info(null, `Logs saved to: ${logger.sessionFile}`);

  await hotel.initialize();
  hotel.printSummary();

  while (!stopping && !hotel.dayFinished) {
    const start = Date.now();
    try {
      await hotel.tick();
    } catch (err) {
      if (err.status === 410 || /hotel day is over/i.test(String(err.message))) {
        hotel.dayFinished = true;
        break;
      }
      logger.error(hotel.hotelTimeStr, `Tick error: ${err.message}`);
    }
    const elapsed = Date.now() - start;
    const waitMs = Math.max(250, CONFIG.pollIntervalMs - elapsed);
    await sleep(waitMs);
  }

  hotel.saveState();
  if (hotel.dayFinished) {
    logger.info(hotel.hotelTimeStr, 'Hotel day has FINISHED! Check your browser for your score.');
  }
}

main().catch((err) => {
  console.error('Fatal startup error:', err.message);
  process.exit(1);
});
