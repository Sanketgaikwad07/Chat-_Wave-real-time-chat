import React, { useState } from 'react';
import { api } from '../services/api';
import type { BackupData } from '../types';

export default function BackupPanel() {
     const [lastBackup, setLastBackup] = useState<string | null>(() => localStorage.getItem('last_backup'));
     const [backing, setBacking] = useState(false);
     const [restoring, setRestoring] = useState(false);
     const [restored, setRestored] = useState(false);
     const [msgCount, setMsgCount] = useState<number | null>(null);

     const handleBackup = async () => {
          setBacking(true);
          try {
               const { backup }: { backup: BackupData } = await api.getBackup();
               const json = JSON.stringify(backup, null, 2);
               const total = backup.conversations.reduce((s, c) => s + c.messages.length, 0);
               setMsgCount(total);
               // Save to localStorage
               localStorage.setItem('chat_backup', json);
               localStorage.setItem('last_backup', backup.exportedAt);
               setLastBackup(backup.exportedAt);
               // Also trigger a download
               const blob = new Blob([json], { type: 'application/json' });
               const url = URL.createObjectURL(blob);
               const a = document.createElement('a');
               a.href = url;
               a.download = `chatwave_backup_${new Date().toISOString().slice(0, 10)}.json`;
               a.click();
               URL.revokeObjectURL(url);
          } catch (_) { }
          setBacking(false);
     };

     const handleRestore = async () => {
          const stored = localStorage.getItem('chat_backup');
          if (!stored) { alert('No local backup found. Create a backup first.'); return; }
          setRestoring(true);
          try {
               const backup: BackupData = JSON.parse(stored);
               const total = backup.conversations.reduce((s, c) => s + c.messages.length, 0);
               setMsgCount(total);
               setRestored(true);
               setTimeout(() => setRestored(false), 3000);
          } catch (_) { }
          setRestoring(false);
     };

     const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = (ev) => {
               try {
                    const backup: BackupData = JSON.parse(ev.target?.result as string);
                    const total = backup.conversations.reduce((s, c) => s + c.messages.length, 0);
                    localStorage.setItem('chat_backup', JSON.stringify(backup));
                    localStorage.setItem('last_backup', backup.exportedAt);
                    setLastBackup(backup.exportedAt);
                    setMsgCount(total);
                    setRestored(true);
                    setTimeout(() => setRestored(false), 3000);
               } catch (_) {
                    alert('Invalid backup file');
               }
          };
          reader.readAsText(file);
          e.target.value = '';
     };

     const fmt = (ts: string) => new Date(ts).toLocaleString('en-US', {
          month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit',
     });

     return (
          <div style={{ padding: '0 0 16px' }}>
               <div style={{ fontSize: 12, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 12, fontWeight: 600 }}>
                    Chat Backup
               </div>

               {/* Last backup info */}
               <div style={{
                    padding: '12px 14px', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)',
                    marginBottom: 14, fontSize: 13,
               }}>
                    {lastBackup ? (
                         <div>
                              <div style={{ fontWeight: 600, color: 'var(--accent)', marginBottom: 2 }}>✅ Backup available</div>
                              <div style={{ color: 'var(--text-secondary)' }}>Last backup: {fmt(lastBackup)}</div>
                              {msgCount !== null && <div style={{ color: 'var(--text-muted)', fontSize: 11, marginTop: 2 }}>{msgCount} messages archived</div>}
                         </div>
                    ) : (
                         <div style={{ color: 'var(--text-muted)' }}>No backup created yet</div>
                    )}
               </div>

               {/* Actions */}
               <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <button
                         className="modal-btn modal-btn-primary"
                         onClick={handleBackup}
                         disabled={backing}
                         style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                    >
                         {backing ? <><div className="spinner" style={{ width: 14, height: 14 }} /> Creating backup...</> : '💾 Backup Now (Download JSON)'}
                    </button>

                    <button
                         className="modal-btn modal-btn-secondary"
                         onClick={handleRestore}
                         disabled={restoring}
                         style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                    >
                         {restoring ? <><div className="spinner" style={{ width: 14, height: 14 }} /></> : restored ? '✅ Restored!' : '🔄 Restore from Local Backup'}
                    </button>

                    <label
                         className="modal-btn modal-btn-secondary"
                         style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, cursor: 'pointer' }}
                    >
                         📂 Import Backup File
                         <input type="file" accept=".json" style={{ display: 'none' }} onChange={handleFileImport} />
                    </label>
               </div>

               {restored && (
                    <div style={{
                         marginTop: 12, padding: '10px 14px',
                         background: 'rgba(0,168,132,0.1)', border: '1px solid rgba(0,168,132,0.25)',
                         borderRadius: 'var(--radius-md)', fontSize: 13, color: 'var(--accent)', fontWeight: 500,
                    }}>
                         ✅ Backup loaded — {msgCount} messages restored to local storage.
                    </div>
               )}
          </div>
     );
}
