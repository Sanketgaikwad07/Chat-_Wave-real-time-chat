import { io, Socket } from 'socket.io-client';

class SocketService {
     private socket: Socket | null = null;

     connect(serverUrl: string = 'http://localhost:3001') {
          if (this.socket?.connected) return this.socket;
          this.socket = io(serverUrl, {
               transports: ['websocket', 'polling'],
               reconnection: true,
               reconnectionAttempts: Infinity,
               reconnectionDelay: 1000,
          });
          return this.socket;
     }

     authenticate(userId: string) {
          this.socket?.emit('authenticate', { userId });
     }

     getSocket() {
          return this.socket;
     }

     disconnect() {
          this.socket?.disconnect();
          this.socket = null;
     }

     on(event: string, cb: (...args: any[]) => void) {
          this.socket?.on(event, cb);
     }

     off(event: string, cb?: (...args: any[]) => void) {
          this.socket?.off(event, cb);
     }

     emit(event: string, ...args: any[]) {
          this.socket?.emit(event, ...args);
     }
}

export const socketService = new SocketService();
export default socketService;
