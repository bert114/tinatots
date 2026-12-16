import { TOGETHER_INVITE_TTL_MS } from '@photostudio/shared';

/** Ephemeral in-memory store for Together Booth rooms (no persisted media or invite secrets). */
export function createTogetherStore({
  now = () => Date.now(),
  endedRetentionMs = TOGETHER_INVITE_TTL_MS,
} = {}) {
  const roomsById = new Map();
  const roomIdsByToken = new Map();

  function pruneExpired() {
    const currentMs = now();
    for (const [roomId, room] of roomsById.entries()) {
      const isExpiredOpen =
        room.inviteStatus === 'open' &&
        !room.guest &&
        currentMs >= room.inviteExpiresAtMs + endedRetentionMs;
      const isStaleEnded =
        room.status === 'ended' &&
        typeof room.endedAtMs === 'number' &&
        currentMs >= room.endedAtMs + endedRetentionMs;

      if (isExpiredOpen || isStaleEnded) {
        roomsById.delete(roomId);
        if (room.inviteToken) {
          roomIdsByToken.delete(room.inviteToken);
        }
      }
    }
  }

  return {
    createRoom(room) {
      pruneExpired();
      roomsById.set(room.id, room);
      if (room.inviteToken) {
        roomIdsByToken.set(room.inviteToken, room.id);
      }
      return room;
    },

    getRoomById(roomId) {
      pruneExpired();
      return roomsById.get(roomId) ?? null;
    },

    getRoomByInviteToken(inviteToken) {
      pruneExpired();
      const roomId = roomIdsByToken.get(inviteToken);
      if (!roomId) {
        return null;
      }
      return roomsById.get(roomId) ?? null;
    },

    saveRoom(room) {
      roomsById.set(room.id, room);
      if (room.inviteToken) {
        roomIdsByToken.set(room.inviteToken, room.id);
      }
      return room;
    },

    pruneExpired,

    clear() {
      roomsById.clear();
      roomIdsByToken.clear();
    },
  };
}
