import React, { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

function resolveSocketUrl() {
  const explicit = import.meta.env.VITE_SOCKET_URL?.trim().replace(/\/+$/, '');
  if (explicit) return explicit;

  const apiUrl = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '');
  if (apiUrl) return apiUrl.replace(/\/api$/, '');

  return undefined;
}

export function SocketProvider({ children }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem('resqnet_token');
    if (!user || !token) {
      setSocket(null);
      setConnected(false);
      return undefined;
    }

    const socketUrl = resolveSocketUrl();
    if (!socketUrl && import.meta.env.PROD) {
      return undefined;
    }

    const s = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
      autoConnect: true
    });

    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));

    setSocket(s);
    return () => {
      s.disconnect();
      setConnected(false);
    };
  }, [user]);

  return (
    <SocketContext.Provider value={{ socket, connected }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}
