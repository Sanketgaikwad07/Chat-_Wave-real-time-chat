import { useState, useCallback } from 'react';

// ── Chat Lock: stored in localStorage (PIN-based, client-side) ─────────────────
const LOCK_KEY = 'chat_locks';
const PIN_KEY = 'chat_lock_pin';

export function useChatLock() {
     const [lockedIds, setLockedIds] = useState<string[]>(() => {
          try { return JSON.parse(localStorage.getItem(LOCK_KEY) || '[]'); } catch { return []; }
     });
     const [savedPin] = useState<string>(() => localStorage.getItem(PIN_KEY) || '');

     const savePin = useCallback((pin: string) => {
          localStorage.setItem(PIN_KEY, pin);
     }, []);

     const lock = useCallback((convId: string) => {
          setLockedIds(prev => {
               const next = prev.includes(convId) ? prev : [...prev, convId];
               localStorage.setItem(LOCK_KEY, JSON.stringify(next));
               return next;
          });
     }, []);

     const unlock = useCallback((convId: string) => {
          setLockedIds(prev => {
               const next = prev.filter(id => id !== convId);
               localStorage.setItem(LOCK_KEY, JSON.stringify(next));
               return next;
          });
     }, []);

     const isLocked = useCallback((convId: string) => lockedIds.includes(convId), [lockedIds]);

     const verifyPin = useCallback((input: string) => {
          const pin = localStorage.getItem(PIN_KEY) || '';
          if (!pin) return true; // no PIN set → auto-unlock
          return input === pin;
     }, []);

     return { lockedIds, isLocked, lock, unlock, savePin, savedPin, verifyPin };
}

// ── Blocked users: in-memory (mirrors server state) ───────────────────────────
export function useBlockedUsers() {
     const [blockedIds, setBlockedIds] = useState<string[]>([]);

     const markBlocked = useCallback((id: string) => {
          setBlockedIds(prev => prev.includes(id) ? prev : [...prev, id]);
     }, []);

     const markUnblocked = useCallback((id: string) => {
          setBlockedIds(prev => prev.filter(bid => bid !== id));
     }, []);

     const isBlocked = useCallback((id: string) => blockedIds.includes(id), [blockedIds]);

     return { blockedIds, setBlockedIds, markBlocked, markUnblocked, isBlocked };
}
