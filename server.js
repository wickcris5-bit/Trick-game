const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, "public")));

const rooms = new Map();

function makeCode() {
  return Math.random().toString(36).substring(2, 7).toUpperCase();
}

io.on("connection", (socket) => {
  socket.on("create-room", ({ name }) => {
    const code = makeCode();
    rooms.set(code, {
      code,
      players: [{ id: socket.id, name: name || "Player 1", seat: 0 }],
    });
    socket.join(code);
    socket.emit("room-joined", { code, seat: 0, players: rooms.get(code).players });
  });

  socket.on("join-room", ({ code, name }) => {
    const key = (code || "").trim().toUpperCase();
    const room = rooms.get(key);
    if (!room) return socket.emit("room-error", "Room not found.");
    if (room.players.length >= 4) return socket.emit("room-error", "Room is full (4/4).");
    const seat = room.players.length;
    room.players.push({ id: socket.id, name: name || `Player ${seat + 1}`, seat });
    socket.join(key);
    io.to(key).emit("room-updated", { code: key, players: room.players });
    socket.emit("room-joined", { code: key, seat, players: room.players });
  });

  socket.on("chat-reaction", ({ code, text }) => {
    const key = (code || "").trim().toUpperCase();
    const room = rooms.get(key);
    if (!room) return;
    const player = room.players.find((p) => p.id === socket.id);
    io.to(key).emit("chat-reaction", {
      sender: player ? player.name : "Player",
      text: String(text || "").slice(0, 40),
    });
  });

  socket.on("disconnect", () => {
    for (const [code, room] of rooms.entries()) {
      const idx = room.players.findIndex((p) => p.id === socket.id);
      if (idx !== -1) {
        room.players.splice(idx, 1);
        if (room.players.length === 0) rooms.delete(code);
        else io.to(code).emit("room-updated", { code, players: room.players });
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Trick Set server running on http://localhost:${PORT}`));
