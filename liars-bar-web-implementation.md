# Web版Liar's Bar游戏实现指南

## 项目概述

本文档详细介绍如何使用Web技术栈实现一款类似Liar's Bar的多人在线社交欺诈游戏。游戏支持多人联机对战，包含卡牌游戏和俄罗斯轮盘等核心机制。

## 目录

- [技术架构](#技术架构)
- [技术选型](#技术选型)
- [核心功能模块](#核心功能模块)
- [实现细节](#实现细节)
- [部署方案](#部署方案)
- [开发流程](#开发流程)
- [常见问题](#常见问题)

---

## 技术架构

### 整体架构图

```
┌─────────────────┐         WebSocket          ┌─────────────────┐
│                 │◄──────────────────────────►│                 │
│  前端客户端      │                            │   游戏服务器     │
│  (React/Vue)    │         HTTP API           │  (Node.js)      │
│                 │◄──────────────────────────►│                 │
└─────────────────┘                            └────────┬────────┘
                                                        │
                                                        ▼
                                                ┌───────────────┐
                                                │     Redis     │
                                                │  (可选存储)    │
                                                └───────────────┘
```

### 架构说明

- **前端**: 负责游戏UI渲染、用户交互、状态展示
- **后端**: 作为权威服务器，处理游戏逻辑、状态同步、防作弊验证
- **WebSocket**: 实时双向通信，保证低延迟的游戏体验
- **存储层**: 可选的Redis用于房间状态持久化和跨服务器共享

---

## 技术选型

### 前端技术栈

| 技术 | 用途 | 推荐理由 |
|------|------|----------|
| **React** + TypeScript | UI框架 | 组件化开发、类型安全、生态丰富 |
| **Socket.io-client** | WebSocket客户端 | 自动重连、事件机制、跨浏览器兼容 |
| **Zustand / Redux** | 状态管理 | 管理全局游戏状态 |
| **Tailwind CSS** | 样式方案 | 快速开发、响应式设计 |
| **Framer Motion** | 动画库 | 卡牌翻转、过渡动画 |
| **Howler.js** | 音频处理 | 背景音乐、音效播放 |

**可选游戏引擎:**
- **Phaser.js**: 功能完整的2D游戏引擎
- **PixiJS**: 高性能2D渲染引擎
- **Three.js**: 如果需要3D效果

### 后端技术栈

| 技术 | 用途 | 推荐理由 |
|------|------|----------|
| **Node.js** + **Express** | Web框架 | 高并发、JavaScript全栈 |
| **Socket.io** | WebSocket服务 | 房间管理、广播机制 |
| **TypeScript** | 类型系统 | 提高代码质量和可维护性 |
| **Redis** (可选) | 缓存/存储 | 房间状态存储、Session管理 |
| **UUID** | ID生成 | 生成唯一房间ID |

---

## 核心功能模块

### 1. 用户系统

#### 功能需求
- 昵称设置（无需复杂注册）
- 用户唯一标识（Socket连接ID）
- 在线状态追踪

#### 数据结构
```typescript
interface User {
  id: string;          // Socket连接ID
  nickname: string;    // 玩家昵称
  avatar?: string;     // 头像（可选）
  isOnline: boolean;   // 在线状态
}
```

### 2. 房间系统

#### 功能需求
- 创建房间（生成唯一房间码）
- 加入房间（通过房间码）
- 房间列表展示
- 玩家准备状态
- 房间设置（人数上限、游戏规则）

#### 数据结构
```typescript
interface Room {
  id: string;                    // 房间ID
  hostId: string;                // 房主ID
  players: Player[];             // 玩家列表
  maxPlayers: number;            // 最大玩家数（2-6人）
  status: 'waiting' | 'playing' | 'finished';
  gameState?: GameState;         // 游戏状态
  createdAt: Date;
}

interface Player {
  userId: string;
  nickname: string;
  isReady: boolean;              // 准备状态
  isAlive: boolean;              // 存活状态
  cards: Card[];                 // 手牌
  position: number;              // 座位号
}
```

### 3. 游戏逻辑核心

#### 卡牌系统

```typescript
type CardType = 'King' | 'Queen' | 'Jack' | 'Ace' | 'Joker';

interface Card {
  id: string;
  type: CardType;
  isFaceUp: boolean;
}

interface Deck {
  cards: Card[];
  shuffle(): void;
  deal(count: number): Card[];
}
```

#### 游戏状态

```typescript
interface GameState {
  currentRound: number;          // 当前回合数
  currentPlayerIndex: number;    // 当前玩家索引
  declaredCardType: CardType | null;  // 声明的牌型
  playedCards: Card[];           // 本轮已出的牌
  turnPhase: 'declare' | 'play' | 'challenge';
  bullets: number[];             // 俄罗斯轮盘子弹位置
  currentBulletPosition: number; // 当前扳机位置
}
```

#### 核心游戏流程

1. **发牌阶段**: 服务器洗牌并分发给每位玩家
2. **声明阶段**: 当前玩家声明要出的牌型
3. **出牌阶段**: 玩家出牌（可以撒谎）
4. **质疑阶段**: 其他玩家可以选择质疑或相信
5. **验证阶段**: 如果被质疑，揭示真实牌型
6. **惩罚阶段**: 输家进行俄罗斯轮盘
7. **回合结束**: 继续下一轮或游戏结束

### 4. 实时通信事件设计

#### 客户端 → 服务器事件

```typescript
// 房间相关
socket.emit('create-room', { nickname, settings })
socket.emit('join-room', { roomId, nickname })
socket.emit('leave-room')
socket.emit('player-ready')
socket.emit('start-game')

// 游戏操作
socket.emit('declare-card', { cardType })
socket.emit('play-cards', { cardIds })
socket.emit('challenge-player')
socket.emit('accept-cards')
socket.emit('pull-trigger')
```

#### 服务器 → 客户端事件

```typescript
// 房间状态
socket.on('room-created', { roomId })
socket.on('room-joined', { room })
socket.on('player-joined', { player })
socket.on('player-left', { playerId })
socket.on('game-started', { gameState })

// 游戏状态同步
socket.on('game-state-update', { gameState })
socket.on('turn-changed', { currentPlayer })
socket.on('cards-played', { cards })
socket.on('challenge-result', { winner, loser, wasLying })
socket.on('player-eliminated', { playerId })
socket.on('game-over', { winner })

// 错误处理
socket.on('error', { message })
```

---

## 实现细节

### 前端实现要点

#### 1. Socket连接管理

```typescript
// hooks/useSocket.ts
import { useEffect, useState } from 'react';
import io, { Socket } from 'socket.io-client';

export const useSocket = (serverUrl: string) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    const socketInstance = io(serverUrl, {
      transports: ['websocket'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    socketInstance.on('connect', () => {
      setIsConnected(true);
    });

    socketInstance.on('disconnect', () => {
      setIsConnected(false);
    });

    setSocket(socketInstance);

    return () => {
      socketInstance.disconnect();
    };
  }, [serverUrl]);

  return { socket, isConnected };
};
```

#### 2. 游戏状态管理

```typescript
// store/gameStore.ts (使用Zustand)
import create from 'zustand';

interface GameStore {
  room: Room | null;
  gameState: GameState | null;
  currentUser: User | null;
  
  setRoom: (room: Room) => void;
  updateGameState: (state: GameState) => void;
  setCurrentUser: (user: User) => void;
}

export const useGameStore = create<GameStore>((set) => ({
  room: null,
  gameState: null,
  currentUser: null,
  
  setRoom: (room) => set({ room }),
  updateGameState: (state) => set({ gameState: state }),
  setCurrentUser: (user) => set({ currentUser: user }),
}));
```

#### 3. 卡牌组件示例

```typescript
// components/Card.tsx
import { motion } from 'framer-motion';

interface CardProps {
  card: Card;
  isPlayable: boolean;
  onPlay: (cardId: string) => void;
}

export const CardComponent: React.FC<CardProps> = ({ card, isPlayable, onPlay }) => {
  return (
    <motion.div
      className={`card ${isPlayable ? 'playable' : ''}`}
      whileHover={isPlayable ? { scale: 1.1, y: -10 } : {}}
      whileTap={isPlayable ? { scale: 0.95 } : {}}
      onClick={() => isPlayable && onPlay(card.id)}
    >
      {card.isFaceUp ? (
        <div className="card-face">
          <span className="card-type">{card.type}</span>
        </div>
      ) : (
        <div className="card-back" />
      )}
    </motion.div>
  );
};
```

### 后端实现要点

#### 1. Socket服务器设置

```typescript
// server.ts
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { RoomManager } from './managers/RoomManager';
import { GameManager } from './managers/GameManager';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:3000',
    methods: ['GET', 'POST']
  }
});

const roomManager = new RoomManager();
const gameManager = new GameManager();

io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);

  // 创建房间
  socket.on('create-room', ({ nickname, settings }) => {
    const room = roomManager.createRoom(socket.id, nickname, settings);
    socket.join(room.id);
    socket.emit('room-created', { roomId: room.id, room });
  });

  // 加入房间
  socket.on('join-room', ({ roomId, nickname }) => {
    try {
      const room = roomManager.joinRoom(roomId, socket.id, nickname);
      socket.join(roomId);
      socket.emit('room-joined', { room });
      io.to(roomId).emit('player-joined', { 
        player: room.players.find(p => p.userId === socket.id) 
      });
    } catch (error) {
      socket.emit('error', { message: error.message });
    }
  });

  // 开始游戏
  socket.on('start-game', () => {
    const room = roomManager.getRoomByPlayerId(socket.id);
    if (room && room.hostId === socket.id) {
      const gameState = gameManager.startGame(room);
      room.status = 'playing';
      room.gameState = gameState;
      io.to(room.id).emit('game-started', { gameState });
    }
  });

  // 出牌
  socket.on('play-cards', ({ cardIds }) => {
    const room = roomManager.getRoomByPlayerId(socket.id);
    if (room && room.gameState) {
      const result = gameManager.playCards(room, socket.id, cardIds);
      io.to(room.id).emit('game-state-update', { gameState: room.gameState });
    }
  });

  // 质疑
  socket.on('challenge-player', () => {
    const room = roomManager.getRoomByPlayerId(socket.id);
    if (room && room.gameState) {
      const result = gameManager.handleChallenge(room, socket.id);
      io.to(room.id).emit('challenge-result', result);
      io.to(room.id).emit('game-state-update', { gameState: room.gameState });
    }
  });

  // 断线处理
  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
    roomManager.handleDisconnect(socket.id, io);
  });
});

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
```

#### 2. 房间管理器

```typescript
// managers/RoomManager.ts
import { v4 as uuidv4 } from 'uuid';

export class RoomManager {
  private rooms: Map<string, Room> = new Map();

  createRoom(hostId: string, nickname: string, settings: any): Room {
    const roomId = this.generateRoomCode();
    const room: Room = {
      id: roomId,
      hostId,
      players: [{
        userId: hostId,
        nickname,
        isReady: false,
        isAlive: true,
        cards: [],
        position: 0
      }],
      maxPlayers: settings.maxPlayers || 4,
      status: 'waiting',
      createdAt: new Date()
    };
    
    this.rooms.set(roomId, room);
    return room;
  }

  joinRoom(roomId: string, userId: string, nickname: string): Room {
    const room = this.rooms.get(roomId);
    
    if (!room) {
      throw new Error('房间不存在');
    }
    
    if (room.status !== 'waiting') {
      throw new Error('游戏已开始');
    }
    
    if (room.players.length >= room.maxPlayers) {
      throw new Error('房间已满');
    }
    
    room.players.push({
      userId,
      nickname,
      isReady: false,
      isAlive: true,
      cards: [],
      position: room.players.length
    });
    
    return room;
  }

  getRoomByPlayerId(userId: string): Room | undefined {
    for (const room of this.rooms.values()) {
      if (room.players.some(p => p.userId === userId)) {
        return room;
      }
    }
    return undefined;
  }

  handleDisconnect(userId: string, io: any) {
    const room = this.getRoomByPlayerId(userId);
    if (room) {
      room.players = room.players.filter(p => p.userId !== userId);
      
      if (room.players.length === 0) {
        this.rooms.delete(room.id);
      } else {
        if (room.hostId === userId) {
          room.hostId = room.players[0].userId;
        }
        io.to(room.id).emit('player-left', { playerId: userId });
      }
    }
  }

  private generateRoomCode(): string {
    // 生成6位房间码
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  }
}
```

#### 3. 游戏管理器

```typescript
// managers/GameManager.ts
export class GameManager {
  startGame(room: Room): GameState {
    // 洗牌并发牌
    const deck = this.createAndShuffleDeck();
    const cardsPerPlayer = Math.floor(deck.cards.length / room.players.length);
    
    room.players.forEach((player, index) => {
      player.cards = deck.deal(cardsPerPlayer);
    });

    // 初始化游戏状态
    const gameState: GameState = {
      currentRound: 1,
      currentPlayerIndex: 0,
      declaredCardType: null,
      playedCards: [],
      turnPhase: 'declare',
      bullets: this.generateBulletPositions(),
      currentBulletPosition: 0
    };

    return gameState;
  }

  playCards(room: Room, userId: string, cardIds: string[]): void {
    const player = room.players.find(p => p.userId === userId);
    const gameState = room.gameState!;
    
    if (!player) return;
    
    // 验证是否是当前玩家
    if (room.players[gameState.currentPlayerIndex].userId !== userId) {
      throw new Error('不是你的回合');
    }

    // 移除手牌并添加到已出牌堆
    const playedCards = player.cards.filter(c => cardIds.includes(c.id));
    player.cards = player.cards.filter(c => !cardIds.includes(c.id));
    gameState.playedCards.push(...playedCards);
    
    // 切换到质疑阶段
    gameState.turnPhase = 'challenge';
  }

  handleChallenge(room: Room, challengerId: string) {
    const gameState = room.gameState!;
    const currentPlayer = room.players[gameState.currentPlayerIndex];
    const challenger = room.players.find(p => p.userId === challengerId);
    
    if (!challenger || !gameState.declaredCardType) {
      throw new Error('无效的质疑');
    }

    // 检查是否撒谎
    const playedCards = gameState.playedCards.slice(-1); // 最后出的牌
    const wasLying = playedCards.some(card => card.type !== gameState.declaredCardType);
    
    const loser = wasLying ? currentPlayer : challenger;
    
    return {
      winner: wasLying ? challenger : currentPlayer,
      loser,
      wasLying,
      revealedCards: playedCards
    };
  }

  private createAndShuffleDeck(): Deck {
    const cards: Card[] = [];
    const types: CardType[] = ['King', 'Queen', 'Jack', 'Ace'];
    
    // 每种牌6张
    types.forEach(type => {
      for (let i = 0; i < 6; i++) {
        cards.push({
          id: uuidv4(),
          type,
          isFaceUp: false
        });
      }
    });

    // 添加2张Joker
    for (let i = 0; i < 2; i++) {
      cards.push({
        id: uuidv4(),
        type: 'Joker',
        isFaceUp: false
      });
    }

    return {
      cards: this.shuffleArray(cards),
      shuffle: function() {
        this.cards = this.shuffleArray(this.cards);
      },
      deal: function(count: number) {
        return this.cards.splice(0, count);
      }
    };
  }

  private shuffleArray<T>(array: T[]): T[] {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  private generateBulletPositions(): number[] {
    // 6个位置中随机放置1-2颗子弹
    const positions = [0, 1, 2, 3, 4, 5];
    const bulletCount = Math.random() > 0.5 ? 2 : 1;
    const bullets: number[] = [];
    
    for (let i = 0; i < bulletCount; i++) {
      const index = Math.floor(Math.random() * positions.length);
      bullets.push(positions.splice(index, 1)[0]);
    }
    
    return bullets.sort((a, b) => a - b);
  }
}
```

---

## 部署方案

### 开发环境

#### 前端启动
```bash
cd client
npm install
npm run dev
# 运行在 http://localhost:3000
```

#### 后端启动
```bash
cd server
npm install
npm run dev
# 运行在 http://localhost:3001
```

### 生产环境部署

#### 方案一: Vercel (前端) + Railway (后端)

**前端部署 (Vercel):**
```bash
# 在client目录下
vercel --prod
```

**后端部署 (Railway):**
1. 连接GitHub仓库
2. 选择server目录
3. 配置环境变量:
   - `PORT=3001`
   - `CLIENT_URL=https://your-frontend.vercel.app`
4. 自动部署

#### 方案二: 单服务器部署 (VPS)

使用Nginx反向代理:

```nginx
# /etc/nginx/sites-available/liars-bar
server {
    listen 80;
    server_name yourdomain.com;

    # 前端静态文件
    location / {
        root /var/www/liars-bar/client/dist;
        try_files $uri $uri/ /index.html;
    }

    # API和WebSocket代理
    location /socket.io/ {
        proxy_pass http://localhost:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
    }
}
```

使用PM2管理Node进程:
```bash
pm2 start server/dist/server.js --name liars-bar-server
pm2 save
pm2 startup
```

#### Docker部署

```dockerfile
# Dockerfile (后端)
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY . .
RUN npm run build

EXPOSE 3001

CMD ["node", "dist/server.js"]
```

```yaml
# docker-compose.yml
version: '3.8'

services:
  server:
    build: ./server
    ports:
      - "3001:3001"
    environment:
      - NODE_ENV=production
      - CLIENT_URL=https://your-domain.com
    restart: unless-stopped

  client:
    build: ./client
    ports:
      - "3000:80"
    depends_on:
      - server
    restart: unless-stopped

  redis:
    image: redis:alpine
    ports:
      - "6379:6379"
    restart: unless-stopped
```

---

## 开发流程

### 第一阶段: 基础框架 (1-2周)

**目标**: 搭建项目基础，实现多人连接

- [ ] 初始化前后端项目
- [ ] 配置TypeScript和构建工具
- [ ] 实现基础的Socket连接
- [ ] 创建房间系统
- [ ] 实现玩家加入/离开

**验收标准**: 多个玩家可以创建并加入同一房间

### 第二阶段: 核心游戏逻辑 (2-3周)

**目标**: 实现完整的游戏流程

- [ ] 实现卡牌系统（洗牌、发牌）
- [ ] 实现回合制逻辑
- [ ] 实现声明和出牌机制
- [ ] 实现质疑验证逻辑
- [ ] 状态同步和广播

**验收标准**: 完整游戏流程可以正常进行

### 第三阶段: 俄罗斯轮盘机制 (1周)

**目标**: 实现惩罚机制

- [ ] 子弹位置随机生成
- [ ] 扳机动画效果
- [ ] 玩家淘汰逻辑
- [ ] 游戏结算

**验收标准**: 输家被正确惩罚，游戏能正常结束

### 第四阶段: UI/UX优化 (2-3周)

**目标**: 提升用户体验

- [ ] 卡牌动画（发牌、出牌、翻牌）
- [ ] 音效和背景音乐
- [ ] 响应式设计
- [ ] 加载状态和错误提示
- [ ] 聊天功能（可选）
- [ ] 表情和互动功能

**验收标准**: 游戏体验流畅，视觉效果良好

### 第五阶段: 测试和优化 (1-2周)

**目标**: 修复bug，优化性能

- [ ] 边界情况测试
- [ ] 断线重连测试
- [ ] 性能优化
- [ ] 安全性检查
- [ ] 跨浏览器测试

**验收标准**: 无重大bug，性能稳定

---

## 常见问题

### Q1: 如何防止作弊?

**答**: 
- 所有关键游戏逻辑在服务端执行
- 客户端只负责展示和发送操作指令
- 服务端验证每个操作的合法性
- 手牌数据只发送给对应玩家
- 使用HTTPS和WSS加密通信

### Q2: 如何处理网络延迟?

**答**:
- 实现乐观更新（本地先显示，再等服务器确认）
- 添加加载动画和操作反馈
- 设置合理的操作超时时间
- 显示网络延迟指示器

### Q3: 玩家断线后如何处理?

**答**:
- 短时间内（30秒）保留玩家状态，允许重连
- 超时后标记为"掉线"，由AI托管或跳过回合
- 房主可以选择踢出掉线玩家
- 游戏进行中如果所有玩家掉线，保存游戏状态

### Q4: 如何扩展到支持更多玩家?

**答**:
- 使用Redis存储房间状态，支持多服务器
- 实现负载均衡
- 使用Socket.io的Redis适配器
- 考虑使用消息队列处理高并发

### Q5: 如何添加语音聊天?

**答**:
- 集成WebRTC进行P2P语音通信
- 或使用第三方服务如Agora、Twilio
- 注意带宽和性能影响

### Q6: 移动端适配需要注意什么?

**答**:
- 使用响应式设计
- 触摸手势优化
- 考虑横竖屏切换
- 优化网络流量
- 测试低端设备性能

---

## 进阶功能建议

### 1. 排行榜系统
- 记录玩家胜率
- 全局排名
- 成就系统

### 2. 好友系统
- 好友列表
- 私聊功能
- 好友邀请

### 3. 自定义房间规则
- 子弹数量设置
- 时间限制
- 特殊卡牌规则

### 4. 回放系统
- 录制游戏过程
- 回看精彩时刻
- 分享到社交媒体

### 5. AI对手
- 单机模式
- 人机对战
- 难度分级

---

## 参考资源

### 官方文档
- [Socket.io Documentation](https://socket.io/docs/)
- [React Documentation](https://react.dev/)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/)

### 游戏开发
- [Phaser 3 Examples](https://phaser.io/examples)
- [WebRTC Documentation](https://webrtc.org/)

### 部署相关
- [Vercel Documentation](https://vercel.com/docs)
- [Railway Documentation](https://docs.railway.app/)
- [Docker Documentation](https://docs.docker.com/)

---

## 项目结构示例

```
liars-bar-web/
├── client/                  # 前端项目
│   ├── public/
│   ├── src/
│   │   ├── components/     # React组件
│   │   │   ├── Card/
│   │   │   ├── GameBoard/
│   │   │   ├── PlayerList/
│   │   │   └── RoomLobby/
│   │   ├── hooks/          # 自定义Hooks
│   │   │   ├── useSocket.ts
│   │   │   └── useGame.ts
│   │   ├── store/          # 状态管理
│   │   │   └── gameStore.ts
│   │   ├── types/          # TypeScript类型
│   │   ├── utils/          # 工具函数
│   │   ├── assets/         # 静态资源
│   │   │   ├── images/
│   │   │   └── sounds/
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── package.json
│   └── tsconfig.json
│
├── server/                  # 后端项目
│   ├── src/
│   │   ├── managers/       # 业务逻辑
│   │   │   ├── RoomManager.ts
│   │   │   └── GameManager.ts
│   │   ├── types/          # TypeScript类型
│   │   ├── utils/          # 工具函数
│   │   └── server.ts       # 入口文件
│   ├── package.json
│   └── tsconfig.json
│
├── shared/                  # 共享代码
│   └── types/              # 前后端共享类型
│
├── docker-compose.yml
└── README.md
```

---

## 总结

本文档提供了一个完整的Web版Liar's Bar游戏实现方案。通过合理的技术选型、清晰的架构设计和详细的实现步骤，你可以逐步构建出一个功能完整、体验良好的多人在线游戏。

记住以下关键点:
1. **服务端权威**: 所有关键逻辑在服务端验证
2. **状态同步**: 确保所有客户端状态一致
3. **用户体验**: 注重动画、音效和反馈
4. **错误处理**: 妥善处理网络异常和边界情况
5. **持续迭代**: 先实现核心功能，再逐步优化

祝你开发顺利！🎮
