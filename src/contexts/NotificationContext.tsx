import React, { createContext, useContext, useState, useCallback } from 'react';

interface Notification {
     id: string;
     title: string;
     text: string;
     icon?: string;
     onClick?: () => void;
}

interface NotificationContextType {
     notifications: Notification[];
     notify: (n: Omit<Notification, 'id'>) => void;
     dismiss: (id: string) => void;
}

const NotificationContext = createContext<NotificationContextType>({} as NotificationContextType);

let notifIdCounter = 0;

// Sound ping
function playSound() {
     try {
          const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.frequency.setValueAtTime(880, ctx.currentTime);
          osc.frequency.setValueAtTime(660, ctx.currentTime + 0.1);
          gain.gain.setValueAtTime(0.3, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
          osc.start(ctx.currentTime);
          osc.stop(ctx.currentTime + 0.4);
     } catch (_) { }
}

export function NotificationProvider({ children }: { children: React.ReactNode }) {
     const [notifications, setNotifications] = useState<Notification[]>([]);

     const notify = useCallback((n: Omit<Notification, 'id'>) => {
          const id = `notif_${++notifIdCounter}`;
          setNotifications(prev => [...prev, { ...n, id }]);
          playSound();
          setTimeout(() => setNotifications(prev => prev.filter(x => x.id !== id)), 5000);
     }, []);

     const dismiss = useCallback((id: string) => {
          setNotifications(prev => prev.filter(x => x.id !== id));
     }, []);

     return (
          <NotificationContext.Provider value={{ notifications, notify, dismiss }}>
               {children}
          </NotificationContext.Provider>
     );
}

export const useNotification = () => useContext(NotificationContext);
