import { io } from 'socket.io-client';

let socket = null;
export const connectSocket = ({ userId, role }) => {
  if (socket) return socket;
  socket = io('/', { withCredentials: true, auth: { userId, role } });
  return socket;
};
export const getSocket = () => socket;
export const disconnectSocket = () => { if (socket) { socket.disconnect(); socket = null; } };
