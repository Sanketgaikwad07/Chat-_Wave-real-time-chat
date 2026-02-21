import React, { useState, useEffect } from 'react';
import type { User, Message } from '../types';
import { api } from '../services/api';

interface Props {
     message: Message;
     onClose: () => void;
     onForwarded: () => void;
}

export default function ForwardModal({ message, onClose, onForwarded }: Props) {
     const [users, setUsers] = useState<User[]>([]);
     const [selected, setSelected] = useState<Set<string>>(new Set());
     const [search, setSearch] = useState('');
     const [sending, setSending] = useState(false);
     const [done, setDone] = useState(false);

     useEffect(() => {
          api.getUsers().then(r => setUsers(r.users || [])).catch(() => { });
     }, []);

     const filtered = users.filter(u =>
          u.name.toLowerCase().includes(search.toLowerCase()) ||
          u.phone.includes(search)
     );

     const toggle = (id: string) => {
          setSelected(prev => {
               const next = new Set(prev);
               next.has(id) ? next.delete(id) : next.add(id);
               return next;
          });
     };

     const handleForward = async () => {
          if (selected.size === 0) return;
          setSending(true);
          try {
               await api.forwardMessage(message.id, Array.from(selected));
               setDone(true);
               setTimeout(onForwarded, 1000);
          } catch (_) {
               alert('Failed to forward message');
          }
          setSending(false);
     };

     const preview = message.type === 'text'
          ? message.text.slice(0, 60)
          : message.type === 'image' ? '🖼️ Image'
               : message.type === 'video' ? '🎬 Video'
                    : message.type === 'voice' ? '🎵 Voice note'
                         : `📎 ${message.fileName || 'File'}`;

     return (
          <div className="modal-overlay" onClick={onClose}>
               <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 440 }}>
                    <div className="modal-header">
                         <h2 className="modal-title">↗️ Forward Message</h2>
                         <button className="icon-btn" onClick={onClose}>✕</button>
                    </div>

                    {/* Preview */}
                    <div style={{
                         margin: '0 0 16px', padding: '10px 14px',
                         background: 'var(--bg-input)', borderRadius: 'var(--radius-md)',
                         borderLeft: '3px solid var(--accent)', fontSize: 13,
                         color: 'var(--text-secondary)', fontStyle: 'italic',
                    }}>
                         {preview}
                    </div>

                    <div className="modal-body" style={{ padding: '0 0 12px' }}>
                         <input
                              className="form-input"
                              placeholder="Search contacts..."
                              value={search}
                              onChange={e => setSearch(e.target.value)}
                              style={{ marginBottom: 12 }}
                         />

                         <div style={{ maxHeight: 300, overflowY: 'auto' }}>
                              {filtered.map(user => {
                                   const initials = user.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
                                   const isSelected = selected.has(user.id);
                                   return (
                                        <div
                                             key={user.id}
                                             className="contact-item"
                                             style={{ cursor: 'pointer', background: isSelected ? 'rgba(0,168,132,0.08)' : 'transparent' }}
                                             onClick={() => toggle(user.id)}
                                        >
                                             <div className="contact-avatar-wrap">
                                                  <div className="contact-avatar" style={{ width: 38, height: 38, fontSize: 14 }}>
                                                       {user.avatarUrl ? <img src={user.avatarUrl} alt={user.name} /> : initials}
                                                  </div>
                                             </div>
                                             <div className="contact-info">
                                                  <div className="contact-name">{user.name}</div>
                                                  <div className="contact-preview">{user.phone}</div>
                                             </div>
                                             <div style={{
                                                  width: 22, height: 22, borderRadius: '50%',
                                                  border: `2px solid ${isSelected ? 'var(--accent)' : 'var(--border)'}`,
                                                  background: isSelected ? 'var(--accent)' : 'transparent',
                                                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                  color: 'white', fontSize: 12, flexShrink: 0, transition: 'all 0.2s',
                                             }}>
                                                  {isSelected && '✓'}
                                             </div>
                                        </div>
                                   );
                              })}
                         </div>
                    </div>

                    <div className="modal-footer">
                         <button className="modal-btn modal-btn-secondary" onClick={onClose}>Cancel</button>
                         <button
                              className="modal-btn modal-btn-primary"
                              onClick={handleForward}
                              disabled={selected.size === 0 || sending}
                              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                         >
                              {done ? '✅ Forwarded!' : sending ? <><div className="spinner" style={{ width: 14, height: 14 }} /> Forwarding...</> : `↗️ Forward to ${selected.size || ''} ${selected.size === 1 ? 'contact' : selected.size > 1 ? 'contacts' : ''}`}
                         </button>
                    </div>
               </div>
          </div>
     );
}
