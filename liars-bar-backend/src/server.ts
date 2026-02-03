import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';

import { GameManager } from './modules/game/gameManager';
import { RoomManager } from './modules/room/roomManager';
import { registerSocketHandlers } from './modules/socket/handlers';
import type { ClientToServerEvents, ServerToClientEvents } from './modules/socket/types';

const app = express();
const httpServer = createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:3000',
    methods: ['GET', 'POST'],
  },
});

const roomManager = new RoomManager();
const gameManager = new GameManager();

registerSocketHandlers(io, roomManager, gameManager);

const PORT = process.env.PORT ? Number(process.env.PORT) : 3001;
httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
