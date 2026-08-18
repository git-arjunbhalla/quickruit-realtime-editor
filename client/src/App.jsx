import React, { useState, useEffect, useRef } from 'react';
import { socket } from './socket';

export default function App() {
  const [sessionId, setSessionId] = useState('');
  const [inputSessionId, setInputSessionId] = useState('');
  const [joined, setJoined] = useState(false);
  const [text, setText] = useState('');
  const [version, setVersion] = useState(0);
  const [userCount, setUserCount] = useState(1);
  const [connectionStatus, setConnectionStatus] = useState(
    socket.connected ? 'connected' : 'disconnected'
  );
  const [errorMsg, setErrorMsg] = useState('');

  // Ref to always access latest version synchronously inside event callbacks
  const versionRef = useRef(version);
  useEffect(() => {
    versionRef.current = version;
  }, [version]);

  // Parse session ID from URL path on load (/session/ABC123)
  useEffect(() => {
    const path = window.location.pathname;
    const match = path.match(/\/session\/([a-zA-Z0-9_-]+)/);
    if (match && match[1]) {
      const id = match[1];
      setSessionId(id);
      setJoined(true);
    }
  }, []);

  // Socket setup & event listeners
  useEffect(() => {
    const onConnect = () => {
      setConnectionStatus('connected');
      setErrorMsg('');

      // Auto rejoin session upon connection / reconnection
      const currentPath = window.location.pathname;
      const match = currentPath.match(/\/session\/([a-zA-Z0-9_-]+)/);
      if (match && match[1]) {
        socket.emit('join-session', match[1]);
      }
    };

    const onDisconnect = () => {
      setConnectionStatus('disconnected');
    };

    const onReconnectAttempt = () => {
      setConnectionStatus('reconnecting');
    };

    const onConnectError = () => {
      setConnectionStatus('disconnected');
      setErrorMsg('Unable to connect to backend server. Retrying...');
    };

    // Server sends full session state (e.g. on join or conflict resolution)
    const onSessionState = ({ text: serverText, version: serverVersion }) => {
      setText(serverText);
      setVersion(serverVersion);
    };

    // Server broadcasts text update from another user
    // Updating local React state directly prevents infinite loop (does NOT trigger onChange)
    const onTextUpdate = ({ text: newText, version: newVersion }) => {
      setText(newText);
      setVersion(newVersion);
    };

    // Update user count in room
    const onUserCount = ({ count }) => {
      setUserCount(count);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.io.on('reconnect_attempt', onReconnectAttempt);
    socket.on('connect_error', onConnectError);
    socket.on('session-state', onSessionState);
    socket.on('text-update', onTextUpdate);
    socket.on('user-count', onUserCount);

    if (socket.connected) {
      onConnect();
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.io.off('reconnect_attempt', onReconnectAttempt);
      socket.off('connect_error', onConnectError);
      socket.off('session-state', onSessionState);
      socket.off('text-update', onTextUpdate);
      socket.off('user-count', onUserCount);
    };
  }, []);

  // Join session action
  const handleJoin = (e) => {
    e.preventDefault();
    const cleanId = inputSessionId.trim();
    if (!cleanId) {
      setErrorMsg('Please enter a valid Session ID');
      return;
    }

    setErrorMsg('');
    setSessionId(cleanId);
    setJoined(true);
    window.history.pushState({}, '', `/session/${cleanId}`);
    socket.emit('join-session', cleanId);
  };

  // Local text change handler (typing in textarea)
  const handleTextChange = (e) => {
    const newText = e.target.value;
    // Update local React state immediately for fast feedback
    setText(newText);

    // Emit text change with base version to server
    if (sessionId) {
      socket.emit('text-change', {
        sessionId,
        text: newText,
        version: versionRef.current
      });
    }
  };

  // Handle Tab key in code editor
  const handleKeyDown = (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const textarea = e.target;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;

      const updatedText = text.substring(0, start) + '  ' + text.substring(end);
      setText(updatedText);

      setTimeout(() => {
        textarea.selectionStart = textarea.selectionEnd = start + 2;
      }, 0);

      socket.emit('text-change', {
        sessionId,
        text: updatedText,
        version: versionRef.current
      });
    }
  };

  const renderStatusBadge = () => {
    switch (connectionStatus) {
      case 'connected':
        return <span className="status-badge">🟢 Connected</span>;
      case 'reconnecting':
        return <span className="status-badge">🟡 Reconnecting...</span>;
      case 'disconnected':
      default:
        return <span className="status-badge">🔴 Disconnected</span>;
    }
  };

  return (
    <div className="app-container">
      <header className="app-header">
        <h1>QuickRuit Real-Time Editor</h1>
        {joined && (
          <div className="header-meta">
            <span className="session-badge">Session: {sessionId}</span>
            <div className="status-bar">
              {renderStatusBadge()}
              <span className="users-count">Users connected: {userCount}</span>
            </div>
          </div>
        )}
      </header>

      {errorMsg && <div className="error-banner">{errorMsg}</div>}

      {!joined ? (
        <div className="join-container">
          <h2>QuickRuit Collaborative Editor</h2>
          <p>Enter a session ID or navigate to /session/ABC123</p>
          <form className="join-form" onSubmit={handleJoin}>
            <input
              type="text"
              className="join-input"
              placeholder="e.g. ABC123"
              value={inputSessionId}
              onChange={(e) => setInputSessionId(e.target.value)}
            />
            <button type="submit" className="join-button">
              Join Session
            </button>
          </form>
        </div>
      ) : (
        <div className="editor-container">
          <textarea
            className="code-textarea"
            value={text}
            onChange={handleTextChange}
            onKeyDown={handleKeyDown}
            placeholder="Write your code here..."
            spellCheck="false"
          />
        </div>
      )}
    </div>
  );
}
