// frontend/src/socket.js
import { io } from 'socket.io-client';

const SOCKET_URL = 'http://localhost:5000';

export const socket = io(SOCKET_URL, {
  autoConnect: false, // Disable autoConnect to allow dynamic connection management on session authentication
  withCredentials: true
});

export default socket;
