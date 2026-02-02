import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';

import { GameManager } from './managers/GameManager';
import { RoomManager } from './managers/RoomManager';
import type { Room } from './types/game';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:3000',
    methods: ['GET', 'POST'],
  },
});

const roomManager = new RoomManager();
const gameManager = new GameManager();

const toPublicGameState = (room: Room) => {
  if (!room.gameState) {
    return undefined;
  }

  return {
    ...room.gameState,
    playedCards: [],
    bullets: [],
  };
};

const toPublicRoom = (room: Room): Room => ({
  ...room,
  players: room.players.map((player) => ({ ...player, cards: [] })),
  gameState: toPublicGameState(room),
});

const emitTurnChanged = (room: Room) => {
  const currentPlayer = room.players[room.gameState?.currentPlayerIndex ?? 0];
  io.to(room.id).emit('turn-changed', { currentPlayer });
};

io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);

  socket.on('create-room', ({ nickname, settings }) => {
    const room = roomManager.createRoom(socket.id, nickname, settings ?? {});
    socket.join(room.id);
    socket.emit('room-created', { roomId: room.id, room: toPublicRoom(room) });
  });

  socket.on('join-room', ({ roomId, nickname }) => {
    try {
      const room = roomManager.joinRoom(roomId, socket.id, nickname);
      socket.join(roomId);
      socket.emit('room-joined', { room: toPublicRoom(room) });
      io.to(roomId).emit('player-joined', {
        player: room.players.find((player) => player.userId === socket.id),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : '未知错误';
      socket.emit('error', { message });
    }
  });

  socket.on('leave-room', () => {
    const { room, roomDeleted } = roomManager.removePlayer(socket.id);
    if (!room) {
      return;
    }

    socket.leave(room.id);

    if (roomDeleted) {
      return;
    }

    io.to(room.id).emit('player-left', { playerId: socket.id });
    io.to(room.id).emit('room-updated', { room: toPublicRoom(room) });
  });

  socket.on('start-game', () => {
    const room = roomManager.getRoomByPlayerId(socket.id);
    if (room && room.hostId === socket.id) {
      const gameState = gameManager.startGame(room);
      room.status = 'playing';
      room.gameState = gameState;
      io.to(room.id).emit('game-started', { gameState: toPublicGameState(room) });
      emitTurnChanged(room);
      room.players.forEach((player) => {
        io.to(player.userId).emit('hand-updated', { cards: player.cards });
      });
    }
  });

  socket.on('play-cards', ({ cardIds }) => {
    const room = roomManager.getRoomByPlayerId(socket.id);
    if (room && room.gameState) {
      try {
        gameManager.playCards(room, socket.id, cardIds);
        io.to(room.id).emit('game-state-update', { gameState: toPublicGameState(room) });
        const player = room.players.find((p) => p.userId === socket.id);
        if (player) {
          io.to(player.userId).emit('hand-updated', { cards: player.cards });
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : '未知错误';
        socket.emit('error', { message });
      }
    }
  });

  socket.on('accept-cards', () => {
    const room = roomManager.getRoomByPlayerId(socket.id);
    if (room && room.gameState) {
      try {
        gameManager.acceptCards(room, socket.id);
        io.to(room.id).emit('game-state-update', { gameState: toPublicGameState(room) });
        emitTurnChanged(room);
      } catch (error) {
        const message = error instanceof Error ? error.message : '未知错误';
        socket.emit('error', { message });
      }
    }
  });

  socket.on('challenge-player', () => {
    const room = roomManager.getRoomByPlayerId(socket.id);
    if (room && room.gameState) {
      try {
        const result = gameManager.handleChallenge(room, socket.id);
        io.to(room.id).emit('challenge-result', result);
        io.to(room.id).emit('game-state-update', { gameState: toPublicGameState(room) });
      } catch (error) {
        const message = error instanceof Error ? error.message : '未知错误';
        socket.emit('error', { message });
      }
    }
  });

  socket.on('pull-trigger', () => {
    const room = roomManager.getRoomByPlayerId(socket.id);
    if (room && room.gameState) {
      try {
        const result = gameManager.pullTrigger(room, socket.id);
        io.to(room.id).emit('room-updated', { room: toPublicRoom(room) });
        io.to(room.id).emit('roulette-result', result);
        if (result.gameOver) {
          io.to(room.id).emit('game-over', { winner: result.winner });
        } else {
          io.to(room.id).emit('game-state-update', { gameState: toPublicGameState(room) });
          emitTurnChanged(room);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : '未知错误';
        socket.emit('error', { message });
      }
    }
  });

  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
    const { room, roomDeleted } = roomManager.removePlayer(socket.id);
    if (!room || roomDeleted) {
      return;
    }
    io.to(room.id).emit('player-left', { playerId: socket.id });
    io.to(room.id).emit('room-updated', { room: toPublicRoom(room) });
  });
});

const PORT = process.env.PORT ? Number(process.env.PORT) : 3001;
httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
