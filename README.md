# QuickRuit Real-Time Collaborative Editor

A lightweight, clean, real-time collaborative text editor built with **React**, **Node.js**, **Express**, and **Socket.IO**. Designed for live machine-coding interview demonstrations with room isolation, connection state monitoring, and server-authoritative version control.

---

## Overview

During a QuickRuit live coding interview:
- Candidate types code in a browser window.
- Interviewer watches and edits the code simultaneously.
- Both participants see changes immediately in real time.

This project delivers a simple, understandable implementation demonstrating core real-time web socket concepts without complex external dependencies.

---

## Features

- **Real-Time Code Synchronization**: Sub-second text synchronization between multiple connected clients.
- **Session-Based Rooms**: URL-driven session rooms (e.g. `/session/ABC123`).
- **Connection Monitoring**: Real-time visual status badges: `🟢 Connected`, `🔴 Disconnected`, `🟡 Reconnecting...`.
- **Live User Count**: Tracks connected participants in each individual room.
- **Server-Authoritative Conflict Handling**: Deterministic, version-based update ordering.
- **Automatic Reconnection**: Seamlessly rejoins sessions and restores latest document state after network dropouts.

---

## Tech Stack

### Frontend
- **React** (v18)
- **Vite**
- **JavaScript (ES6+)**
- **Socket.IO Client**
- **Plain HTML/CSS** (Vanilla `<textarea>`)

### Backend
- **Node.js**
- **Express**
- **Socket.IO** (v4)
- **JavaScript (CommonJS)**
- In-memory `Map` state storage (No database required)

---

## Architecture

```text
┌─────────────────────────┐               ┌─────────────────────────┐
│     Client A (Browser)  │               │   Client B (Browser)    │
│  React <textarea> Input │               │ React <textarea> Output │
└────────────┬────────────┘               └────────────▲────────────┘
             │                                         │
             │ socket.emit('text-change')              │ socket.on('text-update')
             ▼                                         │
┌──────────────────────────────────────────────────────┴────────────┐
│                    Node.js + Express + Socket.IO                  │
│                                                                   │
│  In-Memory Sessions Map:                                          │
│  "ABC123" => { text: "const x = 10;", version: 5 }               │
│                                                                   │
│  1. Check version equality (client.version === server.version)    │
│  2. Increment server version (version + 1)                        │
│  3. Update stored text state                                      │
│  4. Broadcast `socket.to(sessionId).emit('text-update')`          │
└───────────────────────────────────────────────────────────────────┘
```

---

## Project Structure

```text
quickruit-realtime-editor/
│
├── client/
│   ├── src/
│   │   ├── App.jsx        # Main React component & state logic
│   │   ├── main.jsx       # React DOM entrypoint
│   │   ├── socket.js      # Socket.IO client initialization
│   │   └── styles.css     # Clean vanilla CSS styles
│   │
│   ├── index.html         # Single Page App HTML template
│   ├── vite.config.js     # Vite configuration
│   └── package.json       # Client dependencies & scripts
│
├── server/
│   ├── server.js          # Node.js Express & Socket.IO server
│   └── package.json       # Server dependencies & scripts
│
├── .gitignore             # Standard git ignore rules
└── README.md              # Project documentation
```

---

## How It Works

### 1. Rooms
Each session ID (e.g. `ABC123`) corresponds to a dedicated Socket.IO room created on the server via `socket.join("ABC123")`. Edits in `ABC123` are strictly isolated from `XYZ789`.

### 2. Text Synchronization
When a user types in the `<textarea>`, React updates local state instantly for fast typing feedback, then emits a `text-change` event containing the `{ sessionId, text, version }`. The server validates the version, updates memory, and broadcasts the changes to all other room participants via `socket.to(sessionId).emit(...)`.

### 3. Version Numbers
Every session tracks an integer `version` initialized at `0`. Each accepted edit increments `version` by `1`.

### 4. Conflict Resolution
When two users edit concurrently, updates arrive at the backend sequentially. The server's arrival order determines the accepted sequence:
- Arrival 1: Version 5 -> Accepted -> Server version becomes 6 -> Broadcasted.
- Arrival 2: Version 5 -> Stale (Server is now version 6) -> Rejected -> Server sends full state (Version 6) back to client 2 to resync.

### 5. Disconnection & Reconnection
When a client loses connection, Socket.IO automatically attempts reconnection (`🟡 Reconnecting...`). Upon successful reconnect, the client re-emits `join-session` to re-enter the room and pull the latest session document state (`session-state`).

---

## WebSocket Events

| Event Name | Direction | Payload | Description |
|---|---|---|---|
| `join-session` | Client -> Server | `sessionId` | Joins a room & requests initial document state |
| `text-change` | Client -> Server | `{ sessionId, text, version }` | Sends local edit to server with base version |
| `request-state` | Client -> Server | `sessionId` | Requests full session document & version |
| `session-state` | Server -> Client | `{ text, version }` | Sends full current document state to client |
| `text-update` | Server -> Client | `{ text, version }` | Broadcasts updated text to other room members |
| `user-count` | Server -> Client | `{ count }` | Updates connected user count for room |

---

## Concurrent Edit Handling

This implementation deliberately uses a **simple server-authoritative last-accepted-update-wins approach**.

When multiple updates arrive close together:
1. The server processes them in strict arrival order.
2. Each accepted update increments the document `version`.
3. The newest accepted version becomes the current authoritative state.
4. Clients receiving a newer version replace their local state.
5. Stale updates (where `clientVersion < serverVersion`) are rejected and the client receives the latest server state.

> [!NOTE]
> This is a simplified conflict-resolution strategy and does not merge concurrent character-level operations like a CRDT-based or Operational Transformation (OT) editor would.

---

## Limitations

- **No Character-Level Merging**: Concurrent typing in the exact same millisecond overwrites stale edits rather than inserting characters side-by-side.
- **In-Memory State**: Restarting the Node server resets active session states (no persistent storage).
- **Single Page Document**: Designed for a single shared code file per session.

---

## Installation

### Prerequisites
- Node.js (v18 or higher recommended)
- npm

### 1. Install Backend Dependencies
```bash
cd server
npm install
```

### 2. Install Frontend Dependencies
```bash
cd ../client
npm install
```

---

## Running the Application

### Step 1: Start Backend Server
From the `server` directory:
```bash
npm run dev
```
*(Backend starts on `http://localhost:3001`)*

### Step 2: Start Frontend Development Server
From the `client` directory in a separate terminal:
```bash
npm run dev
```
*(Frontend starts on `http://localhost:5173`)*

---

## Testing

1. **Single User**: Open `http://localhost:5173/session/ABC123`. Type code in the textarea.
2. **Two Users (Sync)**: Open `http://localhost:5173/session/ABC123` in two browser windows side-by-side. Type in Window 1; observe instant sync in Window 2.
3. **Session Isolation**: Open `http://localhost:5173/session/ABC123` in Window 1 and `http://localhost:5173/session/XYZ789` in Window 2. Verify edits do not cross over.
4. **User Count**: Close Window 2 and verify "Users connected: 1" updates in Window 1.
5. **Reconnection**: Stop the server, observe status change to `🟡 Reconnecting...`, restart server, and verify automatic reconnection (`🟢 Connected`).
