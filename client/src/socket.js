import { io } from "socket.io-client";

// Connect to backend server running on http://localhost:3001
export const socket = io("http://localhost:3001", {
  autoConnect: true,
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1000
});
