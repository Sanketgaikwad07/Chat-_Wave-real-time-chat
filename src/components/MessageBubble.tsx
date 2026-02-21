import React, { useState, useRef, useEffect, useCallback } from 'react';
import type { Message, User } from '../types';

interface Props {
     message: Message;
     isOwn: boolean;
     currentUser: User;
     onReact: (messageId: string, emoji: string) => void;
     onDelete: (messageId: string, scope: 'me' | 'everyone') => void;
     onEdit: (message: Message) => void;
     onForward: (message: Message) => void;
     onPin: (messageId: string, pin: boolean) => void;
     onImageClick: (url: string) => void;
     isPinned?: boolean;
     searchQuery?: string;
}

const QUICK_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

function highlight(text: string, query?: string): React.ReactNode {
     if (!query) return text;
     const parts = text.split(new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
     return parts.map((part, i) =>
          part.toLowerCase() === query.toLowerCase()
               ? <mark key={i} style={{ background: 'var(--accent)', color: '#fff', borderRadius: 2, padding: '0 1px' }}>{part}</mark>
               : part
     );
}

function getFileIcon(fileType?: string | null): string {
     if (!fileType) return '📄';
     if (fileType.startsWith('image/')) return '🖼️';
     if (fileType.startsWith('video/')) return '🎬';
     if (fileType.startsWith('audio/')) return '🎵';
     if (fileType.includes('pdf')) return '📕';
     if (fileType.includes('word') || fileType.includes('doc')) return '📝';
     if (fileType.includes('excel') || fileType.includes('sheet')) return '📊';
     if (fileType.includes('zip') || fileType.includes('rar')) return '🗜️';
     return '📄';
}

function StatusIcon({ status }: { status: Message['status'] }) {
     if (status === 'sending') return <span className="message-status" title="Sending">🕐</span>;
     if (status === 'sent') return <span className="message-status" title="Sent">✓</span>;
     if (status === 'delivered') return <span className="message-status delivered" title="Delivered">✓✓</span>;
     if (status === 'read') return <span className="message-status read" title="Read">✓✓</span>;
     return null;
}

// Voice note playback component
function VoiceNote({ fileUrl }: { fileUrl: string }) {
     const audioRef = useRef<HTMLAudioElement | null>(null);
     const [playing, setPlaying] = useState(false);
     const [progress, setProgress] = useState(0);
     const [duration, setDuration] = useState(0);
     const [currentTime, setCurrent] = useState(0);

     const toggle = () => {
          if (!audioRef.current) {
               audioRef.current = new Audio(fileUrl);
               audioRef.current.onloadedmetadata = () => setDuration(audioRef.current!.duration || 0);
               audioRef.current.ontimeupdate = () => {
                    const a = audioRef.current!;
                    setCurrent(a.currentTime);
                    setProgress(a.duration ? (a.currentTime / a.duration) * 100 : 0);
               };
               audioRef.current.onended = () => { setPlaying(false); setProgress(0); setCurrent(0); };
          }
          if (playing) { audioRef.current.pause(); setPlaying(false); }
          else { audioRef.current.play(); setPlaying(true); }
     };

     const seek = (e: React.MouseEvent<HTMLDivElement>) => {
          if (!audioRef.current) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = (e.clientX - rect.left) / rect.width;
          audioRef.current.currentTime = ratio * (audioRef.current.duration || 0);
     };

     const fmt = (s: number) => `${Math.floor(s / 60).toString().padStart(2, '0')}:${Math.floor(s % 60).toString().padStart(2, '0')}`;

     return (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 200 }}>
               <button onClick={toggle} style={{ fontSize: 20, background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                    {playing ? '⏸' : '▶️'}
               </button>
               <div style={{ flex: 1 }}>
                    {/* Waveform-style progress bar */}
                    <div onClick={seek} style={{ height: 28, cursor: 'pointer', position: 'relative', display: 'flex', alignItems: 'center', gap: 1 }}>
                         {Array.from({ length: 30 }, (_, i) => {
                              const h = 4 + (Math.sin(i * 0.7) * 8 + Math.cos(i * 1.2) * 5) + 10;
                              const filled = i < (progress / 100) * 30;
                              return (
                                   <div key={i} style={{
                                        width: 3, height: Math.abs(h), borderRadius: 2, flexShrink: 0,
                                        background: filled ? 'var(--accent)' : 'rgba(128,128,128,0.4)',
                                        transition: 'background 0.1s',
                                   }} />
                              );
                         })}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 1 }}>
                         {fmt(currentTime)} / {fmt(duration)}
                    </div>
               </div>
          </div>
     );
}

// Self-destruct countdown
function SelfDestructTimer({ expiresAt, onExpired }: { expiresAt: number; onExpired: () => void }) {
     const [remaining, setRemaining] = useState(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)));
     useEffect(() => {
          if (remaining <= 0) { onExpired(); return; }
          const id = setInterval(() => {
               setRemaining(r => {
                    if (r <= 1) { clearInterval(id); onExpired(); return 0; }
                    return r - 1;
               });
          }, 1000);
          return () => clearInterval(id);
     }, [remaining, onExpired]);
     return (
          <span style={{ fontSize: 10, color: '#ef5350', fontWeight: 700, marginLeft: 4 }}>⏱ {remaining}s</span>
     );
}

export default function MessageBubble({
     message, isOwn, currentUser, onReact, onDelete, onEdit, onForward, onPin, onImageClick, isPinned, searchQuery,
}: Props) {
     const [showReactPicker, setShowReactPicker] = useState(false);
     const [showContextMenu, setShowContextMenu] = useState(false);
     const [showDeleteMenu, setShowDeleteMenu] = useState(false);
     const [contextPos, setContextPos] = useState({ x: 0, y: 0 });
     const [editMode, setEditMode] = useState(false);
     const [editText, setEditText] = useState(message.text);
     const [expired, setExpired] = useState(false);
     const bubbleRef = useRef<HTMLDivElement>(null);
     const editRef = useRef<HTMLTextAreaElement>(null);

     useEffect(() => {
          if (editMode) editRef.current?.focus();
     }, [editMode]);

     // Close context menu on outside click
     useEffect(() => {
          if (!showContextMenu) return;
          const handle = (e: MouseEvent) => {
               if (bubbleRef.current && !bubbleRef.current.contains(e.target as Node)) {
                    setShowContextMenu(false);
                    setShowDeleteMenu(false);
               }
          };
          document.addEventListener('mousedown', handle);
          return () => document.removeEventListener('mousedown', handle);
     }, [showContextMenu]);

     const handleContextMenu = (e: React.MouseEvent) => {
          e.preventDefault();
          setContextPos({ x: e.clientX, y: e.clientY });
          setShowContextMenu(true);
          setShowReactPicker(false);
     };

     const handleEditSubmit = useCallback(() => {
          if (editText.trim() && editText.trim() !== message.text) {
               onEdit({ ...message, text: editText.trim() });
          }
          setEditMode(false);
     }, [editText, message, onEdit]);

     const time = new Date(message.timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

     const reactionGroups: Record<string, number> = {};
     Object.values(message.reactions || {}).forEach(emoji => {
          reactionGroups[emoji] = (reactionGroups[emoji] || 0) + 1;
     });
     const myReaction = message.reactions?.[currentUser.id];

     // Self-destruct: calculate expiry
     const expiresAt = message.selfDestruct && message.timestamp
          ? new Date(message.timestamp).getTime() + message.selfDestruct * 1000
          : null;

     if (expired) return null; // Message expired client-side

     const isDeletedForMe = (message.deletedFor || []).includes(currentUser.id);
     if (isDeletedForMe) return null;

     const renderContent = () => {
          if (message.deleted) {
               return <p className="message-text deleted">🚫 This message was deleted</p>;
          }

          if (editMode) {
               return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                         <textarea
                              ref={editRef}
                              value={editText}
                              onChange={e => setEditText(e.target.value)}
                              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleEditSubmit(); } if (e.key === 'Escape') setEditMode(false); }}
                              style={{
                                   background: 'transparent', border: 'none', borderBottom: '1px solid var(--accent)',
                                   color: 'var(--text-primary)', fontSize: 14, resize: 'none', outline: 'none',
                                   fontFamily: 'inherit', lineHeight: 1.5, padding: '2px 0', minWidth: 160,
                              }}
                              rows={2}
                         />
                         <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                              <button onClick={() => setEditMode(false)} style={{ fontSize: 12, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer' }}>✕ Cancel</button>
                              <button onClick={handleEditSubmit} style={{ fontSize: 12, color: 'var(--accent)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}>✓ Save</button>
                         </div>
                    </div>
               );
          }

          if (message.type === 'voice' && message.fileUrl) {
               return <VoiceNote fileUrl={message.fileUrl} />;
          }

          if (message.type === 'image' && message.fileUrl) {
               return (
                    <div className="message-image" onClick={() => onImageClick(message.fileUrl!)}>
                         <img src={message.fileUrl} alt={message.fileName || 'Image'} loading="lazy" />
                         {message.text && <p className="message-text" style={{ marginTop: 6 }}>{highlight(message.text, searchQuery)}</p>}
                    </div>
               );
          }

          if (message.type === 'video' && message.fileUrl) {
               return (
                    <div className="message-video">
                         <video src={message.fileUrl} controls preload="metadata" />
                         {message.text && <p className="message-text" style={{ marginTop: 6 }}>{message.text}</p>}
                    </div>
               );
          }

          if ((message.type === 'file' || message.type === 'audio') && message.fileUrl) {
               return (
                    <div className="message-file">
                         <div className="message-file-icon">{getFileIcon(message.fileType)}</div>
                         <div className="message-file-info">
                              <div className="message-file-name">{message.fileName || 'File'}</div>
                         </div>
                         <a className="message-file-download" href={message.fileUrl} download={message.fileName} target="_blank" rel="noreferrer">⬇️</a>
                    </div>
               );
          }

          if (message.type === 'call') return <p className="message-text">{message.text}</p>;

          return <p className="message-text">{highlight(message.text, searchQuery)}</p>;
     };

     const ctxItems = [
          { icon: '😊', label: 'React', action: () => { setShowReactPicker(true); setShowContextMenu(false); } },
          { icon: '↗️', label: 'Forward', action: () => { onForward(message); setShowContextMenu(false); } },
          { icon: isPinned ? '📌' : '📌', label: isPinned ? 'Unpin' : 'Pin', action: () => { onPin(message.id, !isPinned); setShowContextMenu(false); } },
          ...(isOwn && !message.deleted ? [
               { icon: '✏️', label: 'Edit', action: () => { setEditMode(true); setEditText(message.text); setShowContextMenu(false); } },
          ] : []),
          ...(!message.deleted ? [
               { icon: '🗑️', label: 'Delete', action: () => { setShowDeleteMenu(true); } },
          ] : []),
     ];

     return (
          <div
               ref={bubbleRef}
               className={`message-wrap ${isOwn ? 'outgoing' : 'incoming'}`}
               data-message-id={message.id}
               onContextMenu={handleContextMenu}
               style={{ position: 'relative' }}
          >
               <div className="message-bubble" style={{ position: 'relative' }}>
                    {/* Hover quick actions */}
                    <div className="message-actions">
                         <button className="msg-action-btn" title="React" onClick={() => setShowReactPicker(!showReactPicker)}>😊</button>
                         <button className="msg-action-btn" title="Forward" onClick={() => onForward(message)}>↗️</button>
                         <button className="msg-action-btn" title="More" onClick={handleContextMenu}>⋯</button>
                    </div>

                    {/* Quick emoji picker */}
                    {showReactPicker && (
                         <div style={{
                              position: 'absolute', [isOwn ? 'right' : 'left']: 0, top: -50,
                              background: 'var(--bg-secondary)', border: '1px solid var(--border)',
                              borderRadius: 'var(--radius-md)', padding: '6px 8px', display: 'flex', gap: 4,
                              zIndex: 20, boxShadow: 'var(--shadow-card)', animation: 'fadeIn 0.15s ease',
                         }}>
                              {QUICK_EMOJIS.map(emoji => (
                                   <button
                                        key={emoji}
                                        style={{
                                             fontSize: 20, padding: '4px 5px', borderRadius: 8, cursor: 'pointer',
                                             background: myReaction === emoji ? 'var(--bg-hover)' : 'transparent',
                                             border: 'none', transition: 'transform 0.15s',
                                        }}
                                        onMouseEnter={e => { (e.target as HTMLElement).style.transform = 'scale(1.3)'; }}
                                        onMouseLeave={e => { (e.target as HTMLElement).style.transform = 'scale(1)'; }}
                                        onClick={() => { onReact(message.id, emoji); setShowReactPicker(false); }}
                                   >
                                        {emoji}
                                   </button>
                              ))}
                         </div>
                    )}

                    {/* Forwarded / Pinned labels */}
                    {message.forwarded && (
                         <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                              <span>↗️</span><span>Forwarded</span>
                         </div>
                    )}
                    {isPinned && (
                         <div style={{ fontSize: 11, color: 'var(--accent)', marginBottom: 4 }}>📌 Pinned</div>
                    )}

                    {renderContent()}

                    {/* Footer */}
                    <div className="message-footer">
                         {message.edited && !message.deleted && (
                              <span style={{ fontSize: 10, color: 'var(--text-muted)', marginRight: 4, fontStyle: 'italic' }}>edited</span>
                         )}
                         {expiresAt && !message.deleted && (
                              <SelfDestructTimer expiresAt={expiresAt} onExpired={() => setExpired(true)} />
                         )}
                         <span className="message-time">{time}</span>
                         {isOwn && <StatusIcon status={message.status} />}
                    </div>
               </div>

               {/* Reactions */}
               {Object.keys(reactionGroups).length > 0 && (
                    <div className="message-reactions">
                         {Object.entries(reactionGroups).map(([emoji, count]) => (
                              <button
                                   key={emoji}
                                   className={`reaction-pill ${myReaction === emoji ? 'active' : ''}`}
                                   onClick={() => onReact(message.id, emoji)}
                              >
                                   {emoji} {count > 1 && <span style={{ fontSize: 10 }}>{count}</span>}
                              </button>
                         ))}
                    </div>
               )}

               {/* Context Menu */}
               {showContextMenu && (
                    <div
                         style={{
                              position: 'fixed', left: contextPos.x, top: contextPos.y,
                              background: 'var(--bg-secondary)', border: '1px solid var(--border)',
                              borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-card)',
                              zIndex: 1000, minWidth: 160, overflow: 'hidden',
                              animation: 'fadeIn 0.12s ease',
                         }}
                    >
                         {showDeleteMenu ? (
                              <>
                                   <div style={{ padding: '8px 14px', fontSize: 12, color: 'var(--text-muted)', fontWeight: 600, borderBottom: '1px solid var(--border)' }}>
                                        Delete message?
                                   </div>
                                   <button
                                        className="ctx-menu-item"
                                        onClick={() => { onDelete(message.id, 'me'); setShowContextMenu(false); setShowDeleteMenu(false); }}
                                   >
                                        🗑️ Delete for Me
                                   </button>
                                   {isOwn && (
                                        <button
                                             className="ctx-menu-item danger"
                                             onClick={() => { onDelete(message.id, 'everyone'); setShowContextMenu(false); setShowDeleteMenu(false); }}
                                        >
                                             🗑️ Delete for Everyone
                                        </button>
                                   )}
                                   <button
                                        className="ctx-menu-item"
                                        onClick={() => setShowDeleteMenu(false)}
                                   >
                                        Cancel
                                   </button>
                              </>
                         ) : (
                              ctxItems.map((item, i) => (
                                   <button key={i} className={`ctx-menu-item ${item.label === 'Delete' ? 'danger' : ''}`} onClick={item.action}>
                                        {item.icon} {item.label}
                                   </button>
                              ))
                         )}
                    </div>
               )}
          </div>
     );
}
