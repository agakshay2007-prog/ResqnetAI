export function emitToRooms(io, { roles = [], userIds = [], warehouseIds = [] }, event, payload) {
  if (!io) return;

  const rooms = new Set();
  for (const role of roles) {
    if (role) rooms.add(`role:${role}`);
  }
  for (const uid of userIds) {
    if (uid) rooms.add(`user:${String(uid)}`);
  }
  for (const wid of warehouseIds) {
    if (wid) rooms.add(`warehouse:${String(wid)}`);
  }

  if (rooms.size === 0) return;
  io.to([...rooms]).emit(event, payload);
}
