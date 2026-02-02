import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { useSocket } from './hooks/useSocket';
import { createSfx, setAudioEnabled } from './lib/audio';
import { useGameStore } from './store/gameStore';
import type { Player, Room } from './types/game';

const DEFAULT_SERVER_URL = 'http://localhost:3001';

type PendingAction = 'create' | 'join' | 'start' | null;

type SfxKey = keyof ReturnType<typeof createSfx>;

const App = () => {
  const [serverUrl] = useState(DEFAULT_SERVER_URL);
  const { socket, isConnected } = useSocket(serverUrl);
  const room = useGameStore((state) => state.room);
  const setRoom = useGameStore((state) => state.setRoom);
  const clearRoom = useGameStore((state) => state.clearRoom);
  const setCurrentUser = useGameStore((state) => state.setCurrentUser);
  const addPlayer = useGameStore((state) => state.addPlayer);
  const removePlayer = useGameStore((state) => state.removePlayer);
  const gameState = useGameStore((state) => state.gameState);
  const updateGameState = useGameStore((state) => state.updateGameState);
  const currentUser = useGameStore((state) => state.currentUser);
  const hand = useGameStore((state) => state.hand);
  const setHand = useGameStore((state) => state.setHand);

  const [nickname, setNickname] = useState('');
  const [roomIdInput, setRoomIdInput] = useState('');
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [showPlayOverlay, setShowPlayOverlay] = useState(false);

  const sfx = useMemo(() => createSfx(), []);

  const playSfx = useCallback(
    (key: SfxKey) => {
      const sound = sfx[key];
      if (sound) {
        sound.play();
      }
    },
    [sfx]
  );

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


  useEffect(() => {
    if (!socket) {
      return undefined;
    }

    const handleRoomCreated = ({ room: createdRoom }: { room: Room }) => {
      setRoom(createdRoom);
      setCurrentUser({
        id: socket.id,
        nickname: nickname.trim(),
        isOnline: true,
      });
      setPendingAction(null);
      setErrorMessage(null);
      playSfx('success');
    };

    const handleRoomJoined = ({ room: joinedRoom }: { room: Room }) => {
      setRoom(joinedRoom);
      setCurrentUser({
        id: socket.id,
        nickname: nickname.trim(),
        isOnline: true,
      });
      setPendingAction(null);
      setErrorMessage(null);
      playSfx('success');
    };

    const handlePlayerJoined = ({ player }: { player: Player }) => {
      addPlayer(player);
    };

    const handlePlayerLeft = ({ playerId }: { playerId: string }) => {
      removePlayer(playerId);
    };

    const handleRoomUpdated = ({ room: updatedRoom }: { room: Room }) => {
      setRoom(updatedRoom);
    };

    const handleGameStateUpdate = ({ gameState: nextState }: { gameState: Room['gameState'] }) => {
      if (nextState) {
        updateGameState(nextState);
      }
      setPendingAction(null);
    };

    const handleHandUpdated = ({ cards }: { cards: Room['players'][number]['cards'] }) => {
      setHand(cards);
      setSelectedCardIds([]);
    };

    const handleRouletteResult = ({
      playerId,
      fired,
      eliminated,
      gameOver,
    }: {
      playerId: string;
      fired: boolean;
      eliminated: boolean;
      gameOver: boolean;
    }) => {
      const status = fired ? (eliminated ? '实弹，玩家淘汰' : '实弹') : '空枪';
      setInfoMessage(`轮盘结果：${playerId} ${status}${gameOver ? '，游戏结束' : ''}`);
      playSfx(fired ? 'shot' : 'blank');
    };

    const handleGameOver = ({ winner }: { winner: Player | null }) => {
      if (winner) {
        setInfoMessage(`游戏结束，胜者：${winner.nickname}`);
      } else {
        setInfoMessage('游戏结束');
      }
    };

    const handleError = ({ message }: { message: string }) => {
      setErrorMessage(message);
      setPendingAction(null);
    };

    socket.on('room-created', handleRoomCreated);
    socket.on('room-joined', handleRoomJoined);
    socket.on('player-joined', handlePlayerJoined);
    socket.on('player-left', handlePlayerLeft);
    socket.on('room-updated', handleRoomUpdated);
    socket.on('game-state-update', handleGameStateUpdate);
    socket.on('game-started', handleGameStateUpdate);
    socket.on('hand-updated', handleHandUpdated);
    socket.on('roulette-result', handleRouletteResult);
    socket.on('game-over', handleGameOver);
    socket.on('error', handleError);

    return () => {
      socket.off('room-created', handleRoomCreated);
      socket.off('room-joined', handleRoomJoined);
      socket.off('player-joined', handlePlayerJoined);
      socket.off('player-left', handlePlayerLeft);
      socket.off('room-updated', handleRoomUpdated);
      socket.off('game-state-update', handleGameStateUpdate);
      socket.off('game-started', handleGameStateUpdate);
      socket.off('hand-updated', handleHandUpdated);
      socket.off('roulette-result', handleRouletteResult);
      socket.off('game-over', handleGameOver);
      socket.off('error', handleError);
    };
  }, [
    socket,
    nickname,
    setRoom,
    setCurrentUser,
    addPlayer,
    removePlayer,
    updateGameState,
    setHand,
    playSfx,
  ]);

  const handleCreateRoom = () => {
    if (!socket || !isConnected) {
      setErrorMessage('Socket 未连接');
      return;
    }

    const trimmedNickname = nickname.trim();
    if (!trimmedNickname) {
      setErrorMessage('请输入昵称');
      return;
    }

    setPendingAction('create');
    playSfx('click');
    socket.emit('create-room', { nickname: trimmedNickname, settings: { maxPlayers } });
  };

  const handleJoinRoom = () => {
    if (!socket || !isConnected) {
      setErrorMessage('Socket 未连接');
      return;
    }

    const trimmedNickname = nickname.trim();
    const trimmedRoomId = roomIdInput.trim().toUpperCase();

    if (!trimmedNickname) {
      setErrorMessage('请输入昵称');
      return;
    }

    if (!trimmedRoomId) {
      setErrorMessage('请输入房间号');
      return;
    }

    setPendingAction('join');
    playSfx('click');
    socket.emit('join-room', { roomId: trimmedRoomId, nickname: trimmedNickname });
  };

  const handleLeaveRoom = () => {
    if (socket) {
      playSfx('click');
      socket.emit('leave-room');
    }
    clearRoom();
  };

  const handleStartGame = () => {
    if (!socket) {
      return;
    }
    setPendingAction('start');
    playSfx('click');
    socket.emit('start-game');
  };

  const handlePlayCards = () => {
    if (!socket) {
      return;
    }
    if (selectedCardIds.length === 0) {
      setErrorMessage('请选择要出的牌');
      return;
    }
    if (selectedCardIds.length > 3) {
      setErrorMessage('每次最多出3张牌');
      return;
    }
    playSfx('card');
    socket.emit('play-cards', { cardIds: selectedCardIds });
  };

  const handleChallenge = () => {
    if (!socket) {
      return;
    }
    playSfx('click');
    socket.emit('challenge-player');
  };

  const handleAccept = () => {
    if (!socket) {
      return;
    }
    playSfx('click');
    socket.emit('accept-cards');
  };

  const handlePullTrigger = () => {
    if (!socket) {
      return;
    }
    playSfx('click');
    socket.emit('pull-trigger');
  };

  const statusLabel = isConnected ? 'connected' : 'offline';
  const pendingLabel =
    pendingAction === 'create' ? '创建房间' : pendingAction === 'join' ? '加入房间' : pendingAction === 'start' ? '开始游戏' : '';
  const isHost = room && currentUser && room.hostId === currentUser.id;
  const isYourTurn =
    room && gameState && currentUser && room.players[gameState.currentPlayerIndex]?.userId === currentUser.id;
  const currentPlayer = room && gameState ? room.players[gameState.currentPlayerIndex] : null;
  const pendingPunishPlayer = room?.players.find(
    (player) => player.userId === gameState?.pendingPunishmentUserId
  );
  const totalPlayed = gameState
    ? Object.values(gameState.playedCounts).reduce((sum, count) => sum + count, 0)
    : 0;

  const nextPlayerId = (() => {
    if (!room || !gameState) {
      return null;
    }
    const totalPlayers = room.players.length;
    if (totalPlayers === 0) {
      return null;
    }
    let index = gameState.currentPlayerIndex;
    for (let i = 0; i < totalPlayers; i += 1) {
      index = (index + 1) % totalPlayers;
      if (room.players[index].isAlive) {
        return room.players[index].userId;
      }
    }
    return null;
  })();

  const canPlay = isYourTurn && gameState?.turnPhase === 'play';
  const canReact =
    !isYourTurn && gameState?.turnPhase === 'challenge' && !!currentUser && currentUser.id === nextPlayerId;
  const canPunish = gameState?.turnPhase === 'punish' && currentUser?.id === gameState.pendingPunishmentUserId;
  const actionLabel = canPunish
    ? '轮到你扣扳机'
    : canPlay
      ? '轮到你出牌'
      : canReact
        ? '你是下家，请选择质疑或相信'
    : gameState
      ? '等待其他玩家操作'
      : '等待房主开始游戏';

  useEffect(() => {
    if (!canPlay) {
      return undefined;
    }

    setShowPlayOverlay(true);
    const timeout = window.setTimeout(() => setShowPlayOverlay(false), 1400);
    return () => window.clearTimeout(timeout);
  }, [canPlay]);

  return (
    <div className="app-shell">
      <div className="relative z-10 mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-10">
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
        <header className="flex flex-col gap-6 rounded-3xl border border-slate-800/60 bg-slate-950/60 px-6 py-8 shadow-2xl shadow-black/40 backdrop-blur-sm lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-3">
            <p className="status-pill">
              <span
                className="status-dot"
                style={{ backgroundColor: isConnected ? 'var(--accent)' : '#475569' }}
              />
              {statusLabel}
            </p>
            <h1 className="text-4xl font-semibold text-slate-100 sm:text-5xl">Liar&apos;s Bar</h1>
            <p className="max-w-xl text-sm text-slate-400">
              社交欺诈与俄罗斯轮盘的混合对局。记住真牌，演好你的戏。
            </p>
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

        <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
          <div className="flex flex-col gap-6">
            <section className="glass-panel rounded-3xl p-6">
              <h2 className="text-2xl font-semibold text-slate-100">进入酒馆</h2>
              <p className="mt-1 text-sm text-slate-400">输入昵称并选择加入或创建房间。</p>
              <div className="mt-6 grid gap-4 md:grid-cols-[1fr_140px]">
                <label className="flex flex-col gap-2 text-xs uppercase tracking-[0.2em] text-slate-400">
                  昵称
                  <input
                    className="rounded-2xl border border-slate-800 bg-slate-950/70 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-amber-400"
                    value={nickname}
                    onChange={(event) => setNickname(event.target.value)}
                    placeholder="ShadowFox"
                  />
                </label>
                <label className="flex flex-col gap-2 text-xs uppercase tracking-[0.2em] text-slate-400">
                  房间人数
                  <input
                    type="number"
                    min={2}
                    max={6}
                    className="rounded-2xl border border-slate-800 bg-slate-950/70 px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-amber-400"
                    value={maxPlayers}
                    onChange={(event) => setMaxPlayers(Number(event.target.value))}
                  />
                </label>
              </div>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  className="glow-ring rounded-2xl bg-amber-400/90 px-4 py-3 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-60"
                  onClick={handleCreateRoom}
                  disabled={pendingAction === 'create'}
                >
                  {pendingAction === 'create' ? '创建中...' : '创建房间'}
                </button>
                <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                  <label className="text-xs uppercase tracking-[0.2em] text-slate-400">房间号</label>
                  <input
                    className="mt-2 w-full rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-400"
                    value={roomIdInput}
                    onChange={(event) => setRoomIdInput(event.target.value)}
                    placeholder="E.g. AX7K2Q"
                  />
                  <button
                    type="button"
                    className="mt-3 w-full rounded-xl border border-slate-700 px-3 py-2 text-sm font-semibold text-slate-200 transition hover:border-amber-300 disabled:cursor-not-allowed disabled:opacity-60"
                    onClick={handleJoinRoom}
                    disabled={pendingAction === 'join'}
                  >
                    {pendingAction === 'join' ? '加入中...' : '加入房间'}
                  </button>
                </div>
              </div>
            </section>

            <section className="glass-panel rounded-3xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-semibold">房间状态</h2>
                  <p className="mt-1 text-sm text-slate-400">
                    {room ? `已加入房间 ${room.id}` : '当前未加入房间'}
                  </p>
                </div>
                {room ? (
                  <button
                    type="button"
                    className="rounded-full border border-slate-700 px-4 py-2 text-xs uppercase tracking-[0.2em] text-slate-200 transition hover:border-amber-300"
                    onClick={handleLeaveRoom}
                  >
                    离开房间
                  </button>
                ) : null}
              </div>

              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {room?.players.map((player) => {
                  const isCurrent = currentPlayer?.userId === player.userId;
                  const isEliminated = !player.isAlive;
                  return (
                    <motion.div
                      key={player.userId}
                      layout
                      className={`rounded-2xl border px-4 py-3 text-sm transition ${
                        isCurrent
                          ? 'border-amber-300/70 bg-amber-400/10'
                          : 'border-slate-800 bg-slate-950/60'
                      } ${isEliminated ? 'opacity-50' : ''}`}
                    >
                      <div className="flex items-center justify-between">
                        <p className="font-semibold text-slate-100">{player.nickname}</p>
                        {room.hostId === player.userId ? (
                          <span className="rounded-full border border-emerald-400/50 px-2 py-0.5 text-[0.6rem] uppercase tracking-[0.2em] text-emerald-200">
                            Host
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">座位 {player.position + 1}</p>
                      {gameState ? (
                        <p className="mt-2 text-xs text-slate-400">
                          本回合出牌 {gameState.playedCounts[player.userId] ?? 0} 张
                        </p>
                      ) : null}
                      {isEliminated ? <p className="mt-2 text-xs text-rose-300">已淘汰</p> : null}
                    </motion.div>
                  );
                })}
              </div>
            </section>
          </div>

          <div className="flex flex-col gap-6">
            <section className="glass-panel rounded-3xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-semibold">牌桌</h2>
                  <p className="mt-1 text-sm text-slate-400">
                    {gameState ? `第 ${gameState.currentRound} 回合` : '等待房主开始游戏'}
                  </p>
                </div>
                {room && !gameState && isHost ? (
                  <button
                    type="button"
                    className="rounded-2xl bg-emerald-400/90 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-60"
                    onClick={handleStartGame}
                    disabled={pendingAction === 'start'}
                  >
                    {pendingAction === 'start' ? '启动中...' : '开始游戏'}
                  </button>
                ) : null}
              </div>

              <div className="relative mt-6 overflow-hidden rounded-2xl px-5 py-4 action-callout">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-[0.3em] text-amber-200/80">行动提示</p>
                    <p className="mt-2 text-xl font-semibold text-slate-100">{actionLabel}</p>
                  </div>
                  {(canPlay || canReact || canPunish) && (
                    <div className="relative">
                      <span className="pulse-ring" />
                      <span className="inline-flex items-center rounded-full bg-amber-300/20 px-4 py-2 text-xs uppercase tracking-[0.25em] text-amber-100">
                        ACTION
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-6 grid gap-4 md:grid-cols-[1.1fr_0.9fr]">
                <div className={`rounded-2xl border border-slate-800 bg-slate-950/60 p-4 ${currentPlayer ? 'spotlight' : ''}`}>
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-400">当前回合</p>
                  <p className="mt-2 text-lg font-semibold text-slate-100">{currentPlayer?.nickname ?? '—'}</p>
                  <p className="mt-2 text-xs text-slate-500">阶段：{gameState?.turnPhase ?? '—'}</p>
                  {gameState ? (
                    <p className="mt-2 text-xs text-amber-200">本局真牌：{gameState.trueCardType}</p>
                  ) : null}
                  {gameState?.turnPhase === 'punish' && pendingPunishPlayer ? (
                    <p className="mt-2 text-xs text-rose-300">待惩罚玩家：{pendingPunishPlayer.nickname}</p>
                  ) : null}
                </div>
                <div className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-400">桌面牌堆</p>
                  <div className="mt-4 flex items-center gap-4">
                    <div className="relative h-20 w-14">
                      {[0, 1, 2].map((layer) => (
                        <motion.div
                          key={layer}
                          className="absolute left-0 top-0 h-20 w-14 rounded-xl border border-slate-700 bg-gradient-to-br from-slate-800 to-slate-900"
                          style={{
                            transform: `translate(${layer * 6}px, ${layer * -4}px)`,
                            opacity: totalPlayed > 0 ? 1 : 0.3,
                          }}
                          animate={{
                            y: totalPlayed > 0 ? 0 : 6,
                            opacity: totalPlayed > 0 ? 1 : 0.2,
                          }}
                          transition={{ duration: 0.4, delay: layer * 0.05 }}
                        />
                      ))}
                    </div>
                    <div>
                      <p className="text-sm text-slate-100">本回合已出</p>
                      <p className="text-2xl font-semibold text-amber-200">{totalPlayed} 张</p>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section className="glass-panel rounded-3xl p-6">
              <h2 className="text-2xl font-semibold">你的手牌</h2>
              <p className="mt-1 text-sm text-slate-400">每回合最多出 3 张。</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <AnimatePresence>
                  {hand.length === 0 ? (
                    <motion.span
                      key="empty"
                      className="text-xs text-slate-500"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                    >
                      暂无手牌
                    </motion.span>
                  ) : (
                    hand.map((card, index) => {
                      const selected = selectedCardIds.includes(card.id);
                      return (
                        <motion.button
                          layout
                          key={card.id}
                          type="button"
                          className={`rounded-2xl border px-4 py-3 text-sm transition ${
                            selected
                              ? 'border-amber-300 bg-amber-400/10 text-amber-100'
                              : 'border-slate-700 bg-slate-950/70 text-slate-200'
                          }`}
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.3, delay: index * 0.03 }}
                          whileHover={canPlay ? { y: -6, scale: 1.03 } : undefined}
                          whileTap={canPlay ? { scale: 0.97 } : undefined}
                          onClick={() => {
                            if (!canPlay) {
                              return;
                            }
                            setSelectedCardIds((prev) => {
                              if (prev.includes(card.id)) {
                                return prev.filter((id) => id !== card.id);
                              }
                              if (prev.length >= 3) {
                                return prev;
                              }
                              return [...prev, card.id];
                            });
                          }}
                        >
                          {card.type}
                        </motion.button>
                      );
                    })
                  )}
                </AnimatePresence>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  className={`rounded-full px-5 py-2 text-sm font-semibold transition ${
                    canPlay
                      ? 'action-glow bg-amber-400 text-slate-950 hover:-translate-y-0.5'
                      : 'bg-slate-800 text-slate-500'
                  }`}
                  onClick={handlePlayCards}
                  disabled={!canPlay}
                >
                  出牌
                </button>
                <button
                  type="button"
                  className={`rounded-full border px-5 py-2 text-sm transition ${
                    canReact
                      ? 'action-glow border-rose-400 text-rose-200 hover:-translate-y-0.5'
                      : 'border-slate-800 text-slate-500'
                  }`}
                  onClick={handleChallenge}
                  disabled={!canReact}
                >
                  质疑
                </button>
                <button
                  type="button"
                  className={`rounded-full border px-5 py-2 text-sm transition ${
                    canReact
                      ? 'action-glow border-emerald-400 text-emerald-200 hover:-translate-y-0.5'
                      : 'border-slate-800 text-slate-500'
                  }`}
                  onClick={handleAccept}
                  disabled={!canReact}
                >
                  相信
                </button>
                <button
                  type="button"
                  className={`rounded-full border px-5 py-2 text-sm transition ${
                    canPunish
                      ? 'action-glow border-amber-300 text-amber-100 hover:-translate-y-0.5'
                      : 'border-slate-800 text-slate-500'
                  }`}
                  onClick={handlePullTrigger}
                  disabled={!canPunish}
                >
                  扣扳机
                </button>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;
