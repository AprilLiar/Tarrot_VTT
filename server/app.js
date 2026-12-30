import { deleteChatImages } from './images.js';
import express from 'express';
import compression from 'compression';
import http from 'node:http';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { registerHandlers, GM_ROOM, CHAT_ROOM } from './handlers.js';
import { listPcs } from './roster.js';
import { createChat } from './chat.js';
import { listLocks } from './locks.js';
import { draw } from './tape.js';
import { bodyDice } from '../shared/body.js';
import { redactMessage } from '../shared/locks.js';
import { loadFights } from './fights.js';
import { lookAround, masksFor, unnamed } from './unseen.js';
import { getImage } from './images.js';
import { createPlayer } from './audio.js';
import { createSceneMusic } from './sceneMusic.js';
import { AUDIO_ROOM } from './audioHandlers.js';

const clientDist = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'client',
  'dist',
);

// Builds the HTTP + Socket.io server without listening, so tests can bind it
// to an ephemeral port.
// `fetchTitle` can be replaced in tests so they never touch the network.
export function createServer({ db, fetchTitle } = {}) {
  const app = express();
  app.use(compression());
  app.use(express.json());

  app.get('/api/health', async (_req, res) => {
    try {
      await db.execute('SELECT 1');
      res.json({ ok: true, db: true });
    } catch (err) {
      res.status(503).json({ ok: false, db: false });
    }
  });

  // Public list for the identity picker: PCs only, never NPCs.
  app.get('/api/pcs', async (_req, res) => {
    try {
      res.json(await listPcs(db));
    } catch (err) {
      res.status(503).json({ error: 'unavailable' });
    }
  });

  // Images are immutable and their ids are random, so they can be cached for good.
  app.get('/api/images/:id', async (req, res) => {
    try {
      const img = await getImage(db, req.params.id);
      if (!img) return res.status(404).end();
      res.set('Content-Type', img.mime);
      res.set('Cache-Control', 'public, max-age=31536000, immutable');
      res.send(img.data);
    } catch (err) {
      res.status(503).end();
    }
  });

  if (existsSync(clientDist)) {
    // The built files in /assets carry a hash of their content in their names, so a browser keeps them for good; index.html (which
    // names them) is always asked for again, so a new deploy is picked up at once.
    app.use(
      express.static(clientDist, {
        setHeaders: (res, file) => res.set('Cache-Control', file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache'),
      }),
    );
    // SPA fallback: any non-API route serves the client.
    app.get(/^(?!\/(api|socket\.io)\/).*/, (_req, res) => {
      res.set('Cache-Control', 'no-cache');
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  // Uploads travel over the socket (so the sender's identity is checked): allow a few MB.
  const io = new Server(httpServer, { maxHttpBufferSize: 64 * 1024 * 1024 }); // full-resolution maps travel over the socket

  // Per-instance state that is deliberately not in the database: the chat log
  // (clears on restart), pending trade offers and what is playing (stops on restart).
  const shared = {
    chat: createChat({ onDrop: (gone) => deleteChatImages(db, gone.filter((m) => m.imageId).map((m) => m.imageId)).catch(() => {}) }), offers: new Map(), audio: createPlayer(), fetchTitle, targets: new Map(), areaPicks: new Map() };
  shared.sceneMusic = createSceneMusic({ db, player: shared.audio, broadcast: () => io.to(AUDIO_ROOM).emit('audio:state', shared.audio.snapshot()) });
  // Where hits land and which wounds open go through the tape too (server/tape.js), so a redone card lands them the same way.
  if (!bodyDice.taped) {
    const base = bodyDice.rng;
    bodyDice.rng = () => draw(() => base());
    bodyDice.taped = true;
  }
  // Chat messages go to the GM whole and to the players with what the GM hides blurred (shared/locks.js redactMessage).
  shared.locks = [];
  listLocks(db)
    .then((l) => (shared.locks = l))
    .catch(() => {});
  // Names of unseen creatures are changed, and what only the GM may see is left out (`gmOnly`; null for a whole message).
  shared.chat.forPlayers = (m) => {
    if (m.gmOnly) return null;
    const shown = m.blocks?.some((b) => b.gmOnly) ? { ...m, text: '', blocks: m.blocks.filter((b) => !b.gmOnly) } : m;
    return redactMessage(unnamed(shown), shared.locks);
  };
  const { add } = shared.chat;
  shared.chat.add = (m) => {
    const masks = masksFor(shared, m);
    return add(masks ? { ...m, masks } : m);
  };
  shared.chat.send = (message, event = 'chat:message') => {
    const players = shared.chat.forPlayers(message);
    if (!players) return io.to(GM_ROOM).emit(event, message);
    if (players === message) return io.to(CHAT_ROOM).emit(event, message);
    io.to(GM_ROOM).emit(event, message);
    io.to(CHAT_ROOM).except(GM_ROOM).emit(event, players);
  };
  // The fights and targets of before a restart. Nothing is answered until they are read.
  shared.ready = loadFights(db, shared)
    .then(() => lookAround(db, shared))
    .catch((err) => console.error('Reading the saved fights failed:', err));
  io.on('connection', (socket) => registerHandlers(io, socket, db, shared));

  return { app, httpServer, io, shared };
}
