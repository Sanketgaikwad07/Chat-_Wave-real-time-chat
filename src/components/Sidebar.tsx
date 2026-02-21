import React, { useEffect, useState, useCallback } from 'react';
import type { Conversation, User } from '../types';
import { api } from '../services/api';
import { socketService } from '../services/socket';
import ChatLockModal from './ChatLockModal';
import { useChatLock } from '../hooks/useChatLock';

interface Props {
     currentUser: User;
     activeConvId: string | null;
     onSelectConversation: (conv: Conversation) => void;
     onShowProfile: () => void;
     onShowNewChat: () => void;
}

function formatTime(ts: string): string {
     const d = new Date(ts);
     const now = new Date();
     const diff = now.getTime() - d.getTime();
     if (diff < 86400000 && d.getDate() === now.getDate()) {
          return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
     }
     if (diff < 172800000) return 'Yesterday';
     return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// Skeleton item for loading state
function SkeletonConv() {
     return (
          <div className="contact-item" style={{ pointerEvents: 'none' }}>
               <div className="contact-avatar-wrap">
                    <div className="skeleton" style={{ width: 44, height: 44, borderRadius: '50%' }} />
               </div>
               <div className="contact-info" style={{ gap: 6 }}>
                    <div className="skeleton" style={{ width: '60%', height: 13, borderRadius: 6 }} />
                    <div className="skeleton" style={{ width: '80%', height: 11, borderRadius: 6 }} />
               </div>
               <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                    <div className="skeleton" style={{ width: 32, height: 10, borderRadius: 4 }} />
               </div>
          </div>
     );
}

export default function Sidebar({ currentUser, activeConvId, onSelectConversation, onShowProfile, onShowNewChat }: Props) {
     const [conversations, setConversations] = useState<Conversation[]>([]);
     const [users, setUsers] = useState<User[]>([]);
     const [search, setSearch] = useState('');
     const [tab, setTab] = useState<'chats' | 'contacts'>('chats');
     const [loading, setLoading] = useState(true);
     const [lockPending, setLockPending] = useState<{ conv: Conversation; mode: 'unlock' | 'lock' } | null>(null);
     const { isLocked, lock, unlock, verifyPin, savedPin, savePin } = useChatLock();

     const loadData = useCallback(async () => {
          try {
               const [convsRes, usersRes] = await Promise.all([api.getConversations(), api.getUsers()]);
               setConversations(convsRes.conversations || []);
               setUsers(usersRes.users || []);
          } catch (_) { }
          setLoading(false);
     }, []);

     useEffect(() => { loadData(); }, [loadData]);

     useEffect(() => {
          const handleNewMsg = () => loadData();
          const handleMsgSent = () => loadData();
          const handleStatus = ({ userId, online, lastSeen }: { userId: string; online: boolean; lastSeen: string }) => {
               setUsers(prev => prev.map(u => u.id === userId ? { ...u, online, lastSeen } : u));
               setConversations(prev => prev.map(c =>
                    c.participant.id === userId ? { ...c, participant: { ...c.participant, online, lastSeen } } : c
               ));
          };
          socketService.on('new_message', handleNewMsg);
          socketService.on('message_sent', handleMsgSent);
          socketService.on('user_status', handleStatus);
          return () => {
               socketService.off('new_message', handleNewMsg);
               socketService.off('message_sent', handleMsgSent);
               socketService.off('user_status', handleStatus);
          };
     }, [loadData]);

     const handleContactClick = async (user: User) => {
          try {
               const conv = await api.getOrCreateConversation(user.id);
               await loadData();
               onSelectConversation({ ...conv, participant: { ...user, ...conv.participant } });
               setTab('chats');
          } catch (_) { }
     };

     const handleConvClick = (conv: Conversation) => {
          if (isLocked(conv.id)) {
               setLockPending({ conv, mode: 'unlock' });
               return;
          }
          onSelectConversation(conv);
     };

     const handleToggleLock = (e: React.MouseEvent, conv: Conversation) => {
          e.stopPropagation();
          if (isLocked(conv.id)) {
               // Already locked – prompt PIN to unlock
               setLockPending({ conv, mode: 'unlock' });
          } else {
               // Not locked – prompt to set PIN (if no PIN set) or lock directly
               if (!savedPin) {
                    setLockPending({ conv, mode: 'lock' });
               } else {
                    lock(conv.id);
               }
          }
     };

     const filteredConvs = conversations.filter(c =>
          c.participant.name.toLowerCase().includes(search.toLowerCase()) ||
          c.participant.phone.includes(search) ||
          (!isLocked(c.id) && (c.lastMessage?.text || '').toLowerCase().includes(search.toLowerCase()))
     );

     const filteredUsers = users.filter(u =>
          u.name.toLowerCase().includes(search.toLowerCase()) ||
          u.phone.includes(search)
     );

     const currentUserInitials = currentUser.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

     return (
          <>
               {/* Lock Modal */}
               {lockPending && (
                    lockPending.mode === 'unlock' ? (
                         <ChatLockModal
                              conversationName={lockPending.conv.participant.name}
                              mode="unlock"
                              onUnlock={(pin) => {
                                   const ok = verifyPin(pin);
                                   if (ok) { unlock(lockPending.conv.id); onSelectConversation(lockPending.conv); setLockPending(null); }
                                   return ok;
                              }}
                              onCancel={() => setLockPending(null)}
                         />
                    ) : (
                         <ChatLockModal
                              conversationName={lockPending.conv.participant.name}
                              mode="setpin"
                              onUnlock={() => true}
                              onSetPin={(pin) => { savePin(pin); lock(lockPending.conv.id); setLockPending(null); }}
                              onCancel={() => setLockPending(null)}
                         />
                    )
               )}

               {/* Header */}
               <div className="sidebar-header">
                    <div className="sidebar-logo" style={{ cursor: 'pointer' }} onClick={onShowProfile}>
                         <div className="contact-avatar" style={{ width: 36, height: 36, fontSize: 14 }}>
                              {currentUser.avatarUrl ? <img src={currentUser.avatarUrl} alt={currentUser.name} /> : currentUserInitials}
                         </div>
                         <span>ChatWave</span>
                    </div>
                    <div className="sidebar-actions">
                         <button id="new-chat-btn" className="icon-btn" onClick={onShowNewChat} title="New chat">➕</button>
                         <button id="profile-btn" className="icon-btn" onClick={onShowProfile} title="Profile">👤</button>
                    </div>
               </div>

               {/* Search */}
               <div className="sidebar-search">
                    <div className="search-input-wrap">
                         <span className="search-icon">🔍</span>
                         <input
                              id="sidebar-search" className="search-input" type="text"
                              placeholder="Search chats or contacts..." value={search}
                              onChange={e => setSearch(e.target.value)}
                         />
                         {search && <button className="icon-btn" style={{ width: 20, height: 20, fontSize: 12 }} onClick={() => setSearch('')}>✕</button>}
                    </div>
               </div>

               {/* Tabs */}
               <div className="sidebar-tabs">
                    <button id="tab-chats" className={`sidebar-tab ${tab === 'chats' ? 'active' : ''}`} onClick={() => setTab('chats')}>
                         Chats {conversations.length > 0 && `(${conversations.length})`}
                    </button>
                    <button id="tab-contacts" className={`sidebar-tab ${tab === 'contacts' ? 'active' : ''}`} onClick={() => setTab('contacts')}>
                         Contacts
                    </button>
               </div>

               {/* List */}
               <div className="contact-list">
                    {loading ? (
                         <>{[1, 2, 3, 4, 5].map(i => <SkeletonConv key={i} />)}</>
                    ) : tab === 'chats' ? (
                         filteredConvs.length === 0 ? (
                              <div style={{ padding: '32px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                                   {search ? 'No chats found' : 'No conversations yet. Start a new chat! ➕'}
                              </div>
                         ) : (
                              filteredConvs.map(conv => {
                                   const locked = isLocked(conv.id);
                                   const initials = conv.participant.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
                                   const lastMsg = conv.lastMessage;
                                   let preview = '';
                                   if (locked) {
                                        preview = '🔒 Locked chat';
                                   } else if (lastMsg) {
                                        if (lastMsg.deleted) preview = '🚫 Message deleted';
                                        else if (lastMsg.forwarded) preview = `↗️ ${lastMsg.text || 'Forwarded'}`;
                                        else if (lastMsg.type === 'image') preview = '🖼️ Image';
                                        else if (lastMsg.type === 'video') preview = '🎬 Video';
                                        else if (lastMsg.type === 'voice') preview = '🎵 Voice note';
                                        else if (lastMsg.type === 'audio') preview = '🎵 Audio';
                                        else if (lastMsg.type === 'file') preview = `📄 ${lastMsg.fileName || 'File'}`;
                                        else preview = lastMsg.text;
                                   }

                                   return (
                                        <div
                                             key={conv.id}
                                             id={`conv-${conv.id}`}
                                             className={`contact-item ${activeConvId === conv.id ? 'active' : ''}`}
                                             onClick={() => handleConvClick(conv)}
                                             role="button" tabIndex={0}
                                             onKeyDown={e => e.key === 'Enter' && handleConvClick(conv)}
                                             style={{ animation: 'slideIn 0.2s ease' }}
                                        >
                                             <div className="contact-avatar-wrap">
                                                  <div className="contact-avatar">
                                                       {conv.participant.avatarUrl ? <img src={conv.participant.avatarUrl} alt={conv.participant.name} /> : initials}
                                                  </div>
                                                  {conv.participant.online && <div className="online-dot" />}
                                             </div>
                                             <div className="contact-info">
                                                  <div className="contact-name" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                                       {conv.participant.name}
                                                       {locked && <span style={{ fontSize: 11 }}>🔒</span>}
                                                  </div>
                                                  <div className="contact-preview">{preview || conv.participant.phone}</div>
                                             </div>
                                             <div className="contact-meta">
                                                  {conv.lastMessage && <span className="contact-time">{formatTime(conv.lastMessage.timestamp)}</span>}
                                                  {conv.unreadCount > 0 && <span className="unread-badge">{conv.unreadCount}</span>}
                                                  <button
                                                       className="icon-btn"
                                                       style={{ opacity: 0.6, fontSize: 12, transition: 'opacity 0.2s', padding: 2 }}
                                                       title={locked ? 'Unlock chat' : 'Lock chat'}
                                                       onClick={e => handleToggleLock(e, conv)}
                                                       onMouseEnter={e => (e.currentTarget.style.opacity = '1')}
                                                       onMouseLeave={e => (e.currentTarget.style.opacity = '0.6')}
                                                  >
                                                       {locked ? '🔓' : '🔒'}
                                                  </button>
                                             </div>
                                        </div>
                                   );
                              })
                         )
                    ) : (
                         filteredUsers.length === 0 ? (
                              <div style={{ padding: '32px 20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                                   {search ? 'No contacts found' : 'No other users yet'}
                              </div>
                         ) : (
                              filteredUsers.map(user => {
                                   const initials = user.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
                                   return (
                                        <div
                                             key={user.id} id={`contact-${user.id}`}
                                             className="contact-item"
                                             onClick={() => handleContactClick(user)}
                                             role="button" tabIndex={0}
                                             onKeyDown={e => e.key === 'Enter' && handleContactClick(user)}
                                        >
                                             <div className="contact-avatar-wrap">
                                                  <div className="contact-avatar">
                                                       {user.avatarUrl ? <img src={user.avatarUrl} alt={user.name} /> : initials}
                                                  </div>
                                                  {user.online && <div className="online-dot" />}
                                             </div>
                                             <div className="contact-info">
                                                  <div className="contact-name">{user.name}</div>
                                                  <div className="contact-preview">{user.online ? '🟢 Online' : user.phone}</div>
                                             </div>
                                             <div className="contact-meta">
                                                  <button
                                                       className="modal-btn modal-btn-primary"
                                                       style={{ padding: '4px 10px', fontSize: 12 }}
                                                       onClick={e => { e.stopPropagation(); handleContactClick(user); }}
                                                  >
                                                       Chat
                                                  </button>
                                             </div>
                                        </div>
                                   );
                              })
                         )
                    )}
               </div>
          </>
     );
}
