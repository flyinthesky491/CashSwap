import type { Server, Socket } from 'socket.io';
import { store } from '../db/store';
import { verifyAuthToken } from '../middleware/auth';
import type { Match } from '../types';

let ioInstance: Server | null = null;

export function getIO(): Server | null {
  return ioInstance;
}

export function emitMatchUpdate(match: Match, event = 'match:updated'): void {
  if (!ioInstance) return;
  ioInstance.to(`user:${match.cashHolderId}`).emit(event, {
    matchId: match.id,
    data: store.enrichMatch(match, match.cashHolderId),
  });
  ioInstance.to(`user:${match.upiHolderId}`).emit(event, {
    matchId: match.id,
    data: store.enrichMatch(match, match.upiHolderId),
  });
}

export function emitBoardRefresh(): void {
  ioInstance?.emit('board:refresh', { at: new Date().toISOString() });
}

export function setupSocketHandlers(io: Server): void {
  ioInstance = io;

  io.use((socket, next) => {
    const token =
      (socket.handshake.auth?.token as string | undefined) ||
      (socket.handshake.headers.authorization?.replace('Bearer ', '') ?? undefined);
    if (!token) return next(); // Allow anonymous radar viewers to see aggregate refreshes
    try {
      const payload = verifyAuthToken(token);
      socket.data.userId = payload.sub;
    } catch {
      // Continue as unauthenticated viewer
    }
    next();
  });

  io.on('connection', (socket: Socket) => {
    const userId = socket.data.userId as string | undefined;
    if (userId) {
      void socket.join(`user:${userId}`);
    }

    socket.on('match:join', (matchId: string) => {
      if (!userId || typeof matchId !== 'string') return;
      const match = store.getMatchById(matchId);
      if (match && (match.cashHolderId === userId || match.upiHolderId === userId)) {
        void socket.join(`match:${matchId}`);
      }
    });

    socket.on('chat:send', (payload: { matchId: string; body: string }) => {
      if (!userId || !payload?.matchId || !payload?.body?.trim()) return;
      const match = store.getMatchById(payload.matchId);
      if (!match) return;
      if (match.cashHolderId !== userId && match.upiHolderId !== userId) return;
      const user = store.getUserById(userId);
      if (!user) return;

      const message = store.addChatMessage(match.id, user.id, user.displayName, payload.body, 'USER');
      io.to(`match:${match.id}`).emit('chat:message', message);
      io.to(`user:${match.cashHolderId}`).emit('chat:message', message);
      io.to(`user:${match.upiHolderId}`).emit('chat:message', message);

      // Gentle simulated reply when chatting with a demo peer
      const counterpartyId = userId === match.cashHolderId ? match.upiHolderId : match.cashHolderId;
      const counterparty = store.getUserById(counterpartyId);
      if (counterparty?.isSimulated && match.status !== 'COMPLETED' && match.status !== 'CANCELLED') {
        setTimeout(() => {
          const reply = store.addChatMessage(
            match.id,
            counterparty.id,
            counterparty.displayName,
            `Got it! I'm right by ${match.safeZone.name}. Our PIN is verified in person — zero fees.`,
            'USER'
          );
          io.to(`match:${match.id}`).emit('chat:message', reply);
        }, 900);
      }
    });
  });
}
