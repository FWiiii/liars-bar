import type { Card, GameState } from '../../features/game/types';
import type { Player, Room } from '../../features/room/types';
import { ClientToServerEvent, ServerToClientEvent } from './events';

export interface CreateRoomPayload {
  nickname: string;
  settings?: { maxPlayers?: number };
}

export interface JoinRoomPayload {
  roomId: string;
  nickname: string;
}

export interface PlayCardsPayload {
  cardIds: string[];
}

export interface RoomCreatedPayload {
  roomId: string;
  room: Room;
}

export interface RoomJoinedPayload {
  room: Room;
}

export interface RoomUpdatedPayload {
  room: Room;
}

export interface PlayerJoinedPayload {
  player: Player;
}

export interface PlayerLeftPayload {
  playerId: string;
}

export interface GameStatePayload {
  gameState: GameState | undefined;
}

export interface HandUpdatedPayload {
  cards: Card[];
}

export interface ChallengeResultPayload {
  winner: Player;
  loser: Player;
  wasLying: boolean;
  revealedCards: Card[];
}

export interface RouletteResultPayload {
  fired: boolean;
  eliminated: boolean;
  playerId: string;
  gameOver: boolean;
  winner: Player | null;
}

export interface GameOverPayload {
  winner: Player | null;
}

export interface TurnChangedPayload {
  currentPlayer: Player | undefined;
}

export interface ErrorPayload {
  message: string;
}

export interface ClientToServerEvents {
  [ClientToServerEvent.ROOM_CREATE]: (payload: CreateRoomPayload) => void;
  [ClientToServerEvent.ROOM_JOIN]: (payload: JoinRoomPayload) => void;
  [ClientToServerEvent.ROOM_LEAVE]: () => void;
  [ClientToServerEvent.GAME_START]: () => void;
  [ClientToServerEvent.GAME_RESTART]: () => void;
  [ClientToServerEvent.GAME_PLAY]: (payload: PlayCardsPayload) => void;
  [ClientToServerEvent.GAME_ACCEPT]: () => void;
  [ClientToServerEvent.GAME_CHALLENGE]: () => void;
  [ClientToServerEvent.GAME_PUNISH]: () => void;
}

export interface ServerToClientEvents {
  [ServerToClientEvent.ROOM_CREATED]: (payload: RoomCreatedPayload) => void;
  [ServerToClientEvent.ROOM_JOINED]: (payload: RoomJoinedPayload) => void;
  [ServerToClientEvent.ROOM_UPDATED]: (payload: RoomUpdatedPayload) => void;
  [ServerToClientEvent.ROOM_PLAYER_JOINED]: (payload: PlayerJoinedPayload) => void;
  [ServerToClientEvent.ROOM_PLAYER_LEFT]: (payload: PlayerLeftPayload) => void;
  [ServerToClientEvent.GAME_STARTED]: (payload: GameStatePayload) => void;
  [ServerToClientEvent.GAME_STATE]: (payload: GameStatePayload) => void;
  [ServerToClientEvent.GAME_HAND]: (payload: HandUpdatedPayload) => void;
  [ServerToClientEvent.GAME_CHALLENGE_RESULT]: (payload: ChallengeResultPayload) => void;
  [ServerToClientEvent.GAME_ROULETTE]: (payload: RouletteResultPayload) => void;
  [ServerToClientEvent.GAME_OVER]: (payload: GameOverPayload) => void;
  [ServerToClientEvent.GAME_TURN]: (payload: TurnChangedPayload) => void;
  [ServerToClientEvent.SYSTEM_ERROR]: (payload: ErrorPayload) => void;
}
