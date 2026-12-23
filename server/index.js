import { createDb, initSchema } from './db.js';
import { createServer } from './app.js';
import { sweepChatImages } from './images.js';
import { clearPreBalanceSpells } from './sheet.js';
import { lockEtherOnce } from './locks.js';

const db = createDb();
await initSchema(db);
await sweepChatImages(db); // the chat starts empty, so the pictures posted in it before are gone too
await lockEtherOnce(db); // once: Stone Balancing starts locked
await clearPreBalanceSpells(db); // once: the drafts and Created Spells made before Fine Tuning balance

const { httpServer } = createServer({ db });
const port = Number(process.env.PORT) || 3001;
httpServer.listen(port, () => {
  console.log(`Tarrot VTT listening on :${port}`);
});
