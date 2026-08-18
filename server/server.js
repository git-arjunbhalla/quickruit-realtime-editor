const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// In-memory data store for active sessions
// Map Key: sessionId (string)
// Map Value: { text: string, version: number }
const sessions = new Map();

/**
 * Returns the number of clients currently connected to a Socket.IO room.
 */
function getRoomUserCount(sessionId) {
  const room = io.sockets.adapter.rooms.get(sessionId);
  return room ? room.size : 0;
}

io.on("connection", (socket) => {
  console.log(`Client connected: ${socket.id}`);
  let currentSessionId = null;

  // Event 1: Client joins a session
  socket.on("join-session", (sessionId) => {
    if (!sessionId) return;

    // If client was in a previous room, leave it first
    if (currentSessionId && currentSessionId !== sessionId) {
      socket.leave(currentSessionId);
      const prevCount = getRoomUserCount(currentSessionId);
      io.to(currentSessionId).emit("user-count", { count: prevCount });
    }

    currentSessionId = sessionId;
    socket.join(sessionId);

    // Initialize session state in memory if it does not exist
    if (!sessions.has(sessionId)) {
      sessions.set(sessionId, {
        text: "",
        version: 0
      });
    }

    const session = sessions.get(sessionId);

    // Send full current session state to newly connected client
    socket.emit("session-state", {
      text: session.text,
      version: session.version
    });

    // Broadcast updated user count to all clients in the room
    const count = getRoomUserCount(sessionId);
    io.to(sessionId).emit("user-count", { count });
  });

  // Event 2: Client broadcasts a text change
  socket.on("text-change", ({ sessionId, text, version }) => {
    if (!sessionId || !sessions.has(sessionId)) return;

    const session = sessions.get(sessionId);

    // Server-Authoritative Version Checking:
    // Accept change only if the client's base version matches the current server version
    if (version === session.version) {
      session.text = text;
      session.version += 1;

      // Broadcast update to all other clients in the room
      socket.to(sessionId).emit("text-update", {
        text: session.text,
        version: session.version
      });
    } else {
      // Stale update: Client is behind server state.
      // Reject change and send latest server state back to client to resync.
      socket.emit("session-state", {
        text: session.text,
        version: session.version
      });
    }
  });

  // Event 3: Client requests current session state
  socket.on("request-state", (sessionId) => {
    if (!sessionId || !sessions.has(sessionId)) return;
    const session = sessions.get(sessionId);
    socket.emit("session-state", {
      text: session.text,
      version: session.version
    });
  });

  // Event 4: Disconnect handling for user count updates
  socket.on("disconnecting", () => {
    for (const room of socket.rooms) {
      if (room !== socket.id) {
        const count = Math.max(0, getRoomUserCount(room) - 1);
        io.to(room).emit("user-count", { count });
      }
    }
  });

  socket.on("disconnect", () => {
    console.log(`Client disconnected: ${socket.id}`);
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`QuickRuit Backend Server running on http://localhost:${PORT}`);
});
