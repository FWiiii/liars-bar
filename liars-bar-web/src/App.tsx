import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';

import GamePage from './features/game/GamePage';
import LobbyPage from './features/room/LobbyPage';
import { useSocket } from './modules/socket/useSocket';
import { createSfx, setAudioEnabled } from './lib/audio';
import { useGameStore } from './store/gameStore';
import { useGameSocket, type GameSocketHandlers } from './modules/socket/useGameSocket';

const DEFAULT_SERVER_URL = 'http://localhost:3001';

type PendingAction = 'create' | 'join' | null;

type SfxKey = keyof ReturnType<typeof createSfx>;

const App = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [serverUrl] = useState(DEFAULT_SERVER_URL);
  const { socket, isConnected } = useSocket(serverUrl);
  const room = useGameStore((state) => state.room);
  const gameState = useGameStore((state) => state.gameState);
  const currentUser = useGameStore((state) => state.currentUser);
  const setRoom = useGameStore((state) => state.setRoom);
  const clearRoom = useGameStore((state) => state.clearRoom);
  const setCurrentUser = useGameStore((state) => state.setCurrentUser);
  const addPlayer = useGameStore((state) => state.addPlayer);
  const removePlayer = useGameStore((state) => state.removePlayer);
  const updateGameState = useGameStore((state) => state.updateGameState);
  const setHand = useGameStore((state) => state.setHand);
  const setRouletteOutcome = useGameStore((state) => state.setRouletteOutcome);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [pendingNickname, setPendingNickname] = useState('');
  const [showPlayOverlay, setShowPlayOverlay] = useState(false);

  const sfx = useMemo(() => createSfx(), []);

  const playSfx = useCallback((key: SfxKey) => {
    const sound = sfx[key];
    if (sound) {
      sound.play();
    }
  }, [sfx]);

  useEffect(() => {
    setAudioEnabled(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    if (!errorMessage) {
      return undefined;
    }
    const timeout = window.setTimeout(() => setErrorMessage(null), 4000);
    return () => window.clearTimeout(timeout);
  }, [errorMessage]);

  useEffect(() => {
    if (!infoMessage) {
      return undefined;
    }
    const timeout = window.setTimeout(() => setInfoMessage(null), 4500);
    return () => window.clearTimeout(timeout);
  }, [infoMessage]);

  const isYourTurn =
    room && gameState && currentUser && room.players[gameState.currentPlayerIndex]?.userId === currentUser.id;
  const canPlay = !!isYourTurn && gameState?.turnPhase === 'play';

  useEffect(() => {
    if (!canPlay) {
      return undefined;
    }
    setShowPlayOverlay(true);
    const timeout = window.setTimeout(() => setShowPlayOverlay(false), 1400);
    return () => window.clearTimeout(timeout);
  }, [canPlay]);

  const handlers = useMemo<GameSocketHandlers>(
    () => ({
      onRoomCreated: ({ room: createdRoom }) => {
        setRoom(createdRoom);
        if (socket?.id) {
          setCurrentUser({
            id: socket.id,
            nickname: pendingNickname,
            isOnline: true,
          });
        }
        setPendingAction(null);
        setErrorMessage(null);
        setRouletteOutcome(null);
        playSfx('success');
        navigate('/game');
      },
      onRoomJoined: ({ room: joinedRoom }) => {
        setRoom(joinedRoom);
        if (socket?.id) {
          setCurrentUser({
            id: socket.id,
            nickname: pendingNickname,
            isOnline: true,
          });
        }
        setPendingAction(null);
        setErrorMessage(null);
        setRouletteOutcome(null);
        playSfx('success');
        navigate('/game');
      },
      onPlayerJoined: ({ player }) => {
        addPlayer(player);
      },
      onPlayerLeft: ({ playerId }) => {
        removePlayer(playerId);
      },
      onRoomUpdated: ({ room: updatedRoom }) => {
        setRoom(updatedRoom);
      },
      onGameState: ({ gameState: nextState }) => {
        if (nextState) {
          updateGameState(nextState);
        }
        setPendingAction(null);
      },
      onGameStarted: ({ gameState: nextState }) => {
        if (nextState) {
          updateGameState(nextState);
        }
        setRouletteOutcome(null);
        setPendingAction(null);
      },
      onHandUpdated: ({ cards }) => {
        setHand(cards);
      },
      onChallengeResult: () => {},
      onRouletteResult: ({ playerId, fired, eliminated, gameOver }) => {
        const status = fired ? (eliminated ? '实弹，玩家淘汰' : '实弹') : '空包弹';
        setRouletteOutcome(fired ? 'fired' : 'blank');
        setInfoMessage(`轮盘结果：${playerId} ${status}${gameOver ? '，游戏结束' : ''}`);
        playSfx(fired ? 'shot' : 'blank');
      },
      onGameOver: ({ winner }) => {
        if (winner) {
          setInfoMessage(`游戏结束，胜者：${winner.nickname}`);
        } else {
          setInfoMessage('游戏结束');
        }
      },
      onTurnChanged: () => {},
      onError: ({ message }) => {
        setErrorMessage(message);
        setPendingAction(null);
      },
    }),
    [
      addPlayer,
      navigate,
      pendingNickname,
      playSfx,
      removePlayer,
      setCurrentUser,
      setErrorMessage,
      setHand,
      setInfoMessage,
      setPendingAction,
      setRoom,
      setRouletteOutcome,
      socket?.id,
      updateGameState,
    ],
  );

  const actions = useGameSocket({ socket, handlers });

  const handleCreateRoom = (nickname: string, maxPlayers: number) => {
    if (!socket || !isConnected) {
      setErrorMessage('Socket 未连接');
      return;
    }
    setPendingNickname(nickname);
    setPendingAction('create');
    playSfx('click');
    actions.createRoom({ nickname, settings: { maxPlayers } });
  };

  const handleJoinRoom = (nickname: string, roomId: string) => {
    if (!socket || !isConnected) {
      setErrorMessage('Socket 未连接');
      return;
    }
    setPendingNickname(nickname);
    setPendingAction('join');
    playSfx('click');
    actions.joinRoom({ roomId, nickname });
  };

  const handleLeaveRoom = () => {
    if (socket) {
      playSfx('click');
      actions.leaveRoom();
    }
    clearRoom();
    navigate('/room');
  };

  const statusLabel = isConnected ? 'connected' : 'offline';
  const pendingLabel = pendingAction === 'create' ? '创建房间' : pendingAction === 'join' ? '加入房间' : '';

  const isGameRoute = location.pathname.startsWith('/game');

  return (
    <div className="app-shell">
      <div
        className={`relative z-10 mx-auto flex w-full max-w-[1400px] flex-col px-3 sm:px-4 lg:px-6 ${
          isGameRoute ? 'gap-5 py-4' : 'gap-8 py-6'
        }`}
      >
        <header
          className={`flex flex-wrap items-center justify-between border border-slate-800/60 bg-slate-950/60 backdrop-blur-sm ${
            isGameRoute
              ? 'rounded-2xl px-4 py-3 shadow-lg shadow-black/30'
              : 'rounded-3xl px-6 py-8 shadow-2xl shadow-black/40'
          }`}
        >
          <div className={`flex flex-wrap items-center ${isGameRoute ? 'gap-3' : 'gap-6'} lg:items-center`}>
            <p className="status-pill">
              <span
                className="status-dot"
                style={{ backgroundColor: isConnected ? 'var(--accent)' : '#475569' }}
              />
              {statusLabel}
            </p>
            <div className={isGameRoute ? 'flex items-center gap-3' : 'space-y-2'}>
              <h1
                className={
                  isGameRoute ? 'text-xl font-semibold text-slate-100' : 'text-4xl font-semibold text-slate-100 sm:text-5xl'
                }
              >
                Liar&apos;s Bar
              </h1>
              {!isGameRoute ? (
                <p className="max-w-xl text-sm text-slate-400">
                  社交欺诈与俄罗斯轮盘的混合对局。记住真牌，演好你的戏。
                </p>
              ) : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className={`rounded-full border px-4 py-2 text-xs uppercase tracking-[0.2em] transition ${
                soundEnabled
                  ? 'border-amber-300/60 text-amber-200'
                  : 'border-slate-700 text-slate-500'
              }`}
              onClick={() => setSoundEnabled((prev) => !prev)}
            >
              {soundEnabled ? 'Sound On' : 'Sound Off'}
            </button>
            <span className="status-pill">Server {DEFAULT_SERVER_URL}</span>
          </div>
        </header>

        <AnimatePresence>
          {showPlayOverlay ? (
            <motion.div
              key="play-overlay"
              className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 px-6 text-center backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <motion.div
                className="rounded-3xl border border-amber-300/40 bg-amber-400/10 px-8 py-6 text-2xl font-semibold text-amber-100 shadow-2xl"
                initial={{ scale: 0.9 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0.95 }}
              >
                轮到你出牌
              </motion.div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <AnimatePresence>
          {errorMessage ? (
            <motion.div
              key="error"
              className="glass-panel rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
            >
              {errorMessage}
            </motion.div>
          ) : null}
        </AnimatePresence>
        <AnimatePresence>
          {infoMessage ? (
            <motion.div
              key="info"
              className="glass-panel rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100"
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
            >
              {infoMessage}
            </motion.div>
          ) : null}
        </AnimatePresence>
        <AnimatePresence>
          {pendingAction ? (
            <motion.div
              key="pending"
              className="glass-panel flex items-center justify-between gap-4 rounded-2xl border border-slate-800/60 px-4 py-3 text-sm text-slate-200"
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
            >
              <span>正在处理：{pendingLabel}</span>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-amber-300 border-t-transparent" />
            </motion.div>
          ) : null}
        </AnimatePresence>

        <Routes>
          <Route
            path="/room"
            element={
              <LobbyPage
                isConnected={isConnected}
                pendingAction={pendingAction}
                onCreate={handleCreateRoom}
                onJoin={handleJoinRoom}
                setError={setErrorMessage}
              />
            }
          />
          <Route
            path="/game"
            element={
              <GamePage
                isConnected={isConnected}
                onLeaveRoom={handleLeaveRoom}
                onStartGame={actions.startGame}
                onRestartGame={actions.restartGame}
                onPlayCards={(cardIds) => actions.playCards({ cardIds })}
                onChallenge={actions.challengePlayer}
                onAccept={actions.acceptCards}
                onPullTrigger={actions.pullTrigger}
                setError={setErrorMessage}
              />
            }
          />
          <Route path="/" element={<Navigate to="/room" replace />} />
          <Route path="*" element={<Navigate to="/room" replace />} />
        </Routes>
      </div>
    </div>
  );
};

export default App;
