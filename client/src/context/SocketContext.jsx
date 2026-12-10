import React, { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';

const SocketContext = createContext(null);

function resolveSocketUrl() {
  const explicit = import.meta.env.VITE_SOCKET_URL?.trim().replace(/\/+$/, '');
  if (explicit) return explicit;

  const apiUrl = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '');
  if (apiUrl) return apiUrl.replace(/\/api$/, '');

  // In Vite development, undefined connects to same origin and proxies /socket.io
  return undefined;
}

export function SocketProvider({ children }) {
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const socketUrl = resolveSocketUrl();
    if (!socketUrl && import.meta.env.PROD) {
      return undefined;
    }

    const s = io(socketUrl, {
      transports: ['websocket', 'polling'],
      autoConnect: true
    });

    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));

    setSocket(s);
    return () => {
      s.disconnect();
    };
  }, []);

  return (
    <SocketContext.Provider value={{ socket, connected }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}
