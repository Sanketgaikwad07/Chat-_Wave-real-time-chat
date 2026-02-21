import React, { useEffect, useRef, useState, useCallback } from 'react';
import type { Message, Conversation, User, CallState } from '../types';
import { socketService } from '../services/socket';
import { api } from '../services/api';
import MessageBubble from './MessageBubble';
import ChatInput from './ChatInput';
import CallOverlay from './CallOverlay';
import MessageSearch from './MessageSearch';
import ForwardModal from './ForwardModal';

interface Props {
     conversation: Conversation;
     currentUser: User;
     onBack?: () => void;
     onCallStart: (call: CallState) => void;
     activeCall: CallState | null;
     onCallEnd: () => void;
     isBlocked?: boolean;
     onBlock?: () => void;
     onUnblock?: () => void;
}

export default function ChatWindow({
     conversation, currentUser, onBack, onCallStart, activeCall, onCallEnd,
     isBlocked, onBlock, onUnblock,
}: Props) {
     const [messages, setMessages] = useState<Message[]>([]);
     const [loading, setLoading] = useState(true);
     const [typingUsers, setTypingUsers] = useState<string[]>([]);
     const [imageViewer, setImageViewer] = useState<string | null>(null);
     const [pinnedMessages, setPinnedMessages] = useState<Message[]>(conversation.pinnedMessages || []);
     const [showPinnedBanner, setShowPinnedBanner] = useState(true);
     const [showSearch, setShowSearch] = useState(false);
     const [showForward, setShowForward] = useState(false);
     const [forwardMessage, setForwardMessage] = useState<Message | null>(null);
     const [showMenu, setShowMenu] = useState(false);
     const messagesEndRef = useRef<HTMLDivElement>(null);
     const convIdRef = useRef(conversation.id);
     const messageRefs = useRef<Map<string, HTMLDivElement>>(new Map());

     const scrollToBottom = useCallback((smooth = true) => {
          messagesEndRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto' });
     }, []);

     const scrollToMessage = useCallback((messageId: string) => {
          const el = messageRefs.current.get(messageId);
          if (el) {
               el.scrollIntoView({ behavior: 'smooth', block: 'center' });
               el.style.animation = 'none';
               el.style.background = 'rgba(0,168,132,0.12)';
               el.style.borderRadius = '12px';
               setTimeout(() => { el.style.background = ''; }, 1500);
          }
          setShowSearch(false);
     }, []);

     // ── Load messages ──────────────────────────────────────────────────────────
     useEffect(() => {
          convIdRef.current = conversation.id;
          setMessages([]);
          setLoading(true);
          setTypingUsers([]);
          setPinnedMessages(conversation.pinnedMessages || []);

          api.getMessages(conversation.id)
               .then(res => {
                    if (convIdRef.current === conversation.id) {
                         setMessages(res.messages || []);
                         setLoading(false);
                         setTimeout(() => scrollToBottom(false), 50);
                    }
               })
               .catch(() => setLoading(false));
     }, [conversation.id, scrollToBottom, conversation.pinnedMessages]);

     useEffect(() => {
          socketService.emit('mark_read', { conversationId: conversation.id });
     }, [conversation.id]);

     // ── Socket listeners ───────────────────────────────────────────────────────
     useEffect(() => {
          const upsert = (msg: Message, setMsgs: React.Dispatch<React.SetStateAction<Message[]>>) => {
               setMsgs(prev => {
                    if (prev.some(m => m.id === msg.id)) return prev;
                    const tempIdx = prev.findIndex(m =>
                         m.id.startsWith('temp_') && m.senderId === msg.senderId &&
                         m.text === msg.text && m.type === msg.type && m.conversationId === msg.conversationId
                    );
                    if (tempIdx >= 0) { const u = [...prev]; u[tempIdx] = msg; return u; }
                    return [...prev, msg];
               });
          };

          const handleNewMessage = (msg: Message) => {
               if (msg.conversationId !== convIdRef.current) return;
               upsert(msg, setMessages);
               setTimeout(scrollToBottom, 50);
               socketService.emit('mark_read', { conversationId: msg.conversationId });
          };

          const handleMessageSent = (msg: Message) => {
               if (msg.conversationId !== convIdRef.current) return;
               upsert(msg, setMessages);
               setTimeout(scrollToBottom, 50);
          };

          const handleMessageEdited = ({ messageId, text, editedAt }: { messageId: string; text: string; editedAt: string }) => {
               setMessages(prev => prev.map(m => m.id === messageId ? { ...m, text, edited: true, editedAt } : m));
          };

          const handleMessageDeleted = ({ messageId, forEveryone }: { messageId: string; forEveryone: boolean }) => {
               setMessages(prev => prev.map(m => {
                    if (m.id !== messageId) return m;
                    if (forEveryone) return { ...m, deleted: true, deletedForEveryone: true, text: 'This message was deleted' };
                    return { ...m, deletedFor: [...(m.deletedFor || []), currentUser.id] };
               }));
          };

          const handlePinsUpdated = ({ conversationId, pinnedMessages: pins }: { conversationId: string; pinnedMessages: Message[] }) => {
               if (conversationId !== convIdRef.current) return;
               setPinnedMessages(pins);
          };

          const handleMessageStatus = ({ messageId, status }: { messageId: string; status: Message['status'] }) => {
               setMessages(prev => prev.map(m => m.id === messageId ? { ...m, status } : m));
          };

          const handleMessagesRead = ({ conversationId }: { conversationId: string }) => {
               if (conversationId !== convIdRef.current) return;
               setMessages(prev => prev.map(m =>
                    m.senderId === currentUser.id && m.status !== 'read' ? { ...m, status: 'read' } : m
               ));
          };

          const handleTypingStart = ({ userId, conversationId }: { userId: string; conversationId: string }) => {
               if (conversationId !== convIdRef.current) return;
               setTypingUsers(prev => prev.includes(userId) ? prev : [...prev, userId]);
          };

          const handleTypingStop = ({ userId, conversationId }: { userId: string; conversationId: string }) => {
               if (conversationId !== convIdRef.current) return;
               setTypingUsers(prev => prev.filter(u => u !== userId));
          };

          const handleReaction = ({ messageId, reactions }: { messageId: string; reactions: Record<string, string> }) => {
               setMessages(prev => prev.map(m => m.id === messageId ? { ...m, reactions } : m));
          };

          socketService.on('new_message', handleNewMessage);
          socketService.on('message_sent', handleMessageSent);
          socketService.on('message_edited', handleMessageEdited);
          socketService.on('message_deleted', handleMessageDeleted);
          socketService.on('pins_updated', handlePinsUpdated);
          socketService.on('message_status', handleMessageStatus);
          socketService.on('messages_read', handleMessagesRead);
          socketService.on('typing_start', handleTypingStart);
          socketService.on('typing_stop', handleTypingStop);
          socketService.on('message_reaction', handleReaction);

          return () => {
               socketService.off('new_message', handleNewMessage);
               socketService.off('message_sent', handleMessageSent);
               socketService.off('message_edited', handleMessageEdited);
               socketService.off('message_deleted', handleMessageDeleted);
               socketService.off('pins_updated', handlePinsUpdated);
               socketService.off('message_status', handleMessageStatus);
               socketService.off('messages_read', handleMessagesRead);
               socketService.off('typing_start', handleTypingStart);
               socketService.off('typing_stop', handleTypingStop);
               socketService.off('message_reaction', handleReaction);
          };
     }, [currentUser.id, scrollToBottom]);

     // ── Actions ────────────────────────────────────────────────────────────────
     const handleSendMessage = useCallback((
          text: string, fileUrl?: string, fileName?: string, fileType?: string, type?: string, selfDestruct?: number
     ) => {
          const msgType: Message['type'] = (type as Message['type']) || (fileUrl ? 'file' : 'text');
          const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
          const tempMsg: Message = {
               id: tempId, conversationId: conversation.id, senderId: currentUser.id,
               receiverId: conversation.participant.id, text: text || '',
               fileUrl: fileUrl ?? null, fileName: fileName ?? null, fileType: fileType ?? null,
               type: msgType, timestamp: new Date().toISOString(), status: 'sending', reactions: {},
               selfDestruct: selfDestruct || null,
          };
          setMessages(prev => [...prev, tempMsg]);
          setTimeout(scrollToBottom, 50);
          socketService.emit('send_message', {
               conversationId: conversation.id, receiverId: conversation.participant.id,
               text: text || '', fileUrl, fileName, fileType, type: msgType,
               selfDestruct: selfDestruct || null,
          });
     }, [conversation.id, conversation.participant.id, currentUser.id, scrollToBottom]);

     const handleTyping = useCallback((isTyping: boolean) => {
          if (isTyping) socketService.emit('typing_start', { conversationId: conversation.id, receiverId: conversation.participant.id });
          else socketService.emit('typing_stop', { conversationId: conversation.id, receiverId: conversation.participant.id });
     }, [conversation.id, conversation.participant.id]);

     const handleReact = useCallback((messageId: string, emoji: string) => {
          socketService.emit('react_message', { messageId, emoji });
     }, []);

     const handleDelete = useCallback((messageId: string, scope: 'me' | 'everyone') => {
          socketService.emit('delete_message', { messageId, forEveryone: scope === 'everyone' });
     }, []);

     const handleEdit = useCallback((updatedMsg: Message) => {
          socketService.emit('edit_message', { messageId: updatedMsg.id, text: updatedMsg.text });
          setMessages(prev => prev.map(m => m.id === updatedMsg.id ? { ...m, text: updatedMsg.text, edited: true } : m));
     }, []);

     const handlePin = useCallback((messageId: string, pin: boolean) => {
          socketService.emit('pin_message', { messageId, pin });
          if (pin) {
               const msg = messages.find(m => m.id === messageId);
               if (msg) setPinnedMessages(prev => prev.some(p => p.id === messageId) ? prev : [...prev, msg]);
          } else {
               setPinnedMessages(prev => prev.filter(p => p.id !== messageId));
          }
     }, [messages]);

     const handleForward = useCallback((msg: Message) => {
          setForwardMessage(msg);
          setShowForward(true);
     }, []);

     const handleCall = (callType: 'audio' | 'video') => {
          onCallStart({
               active: true, callType, direction: 'outgoing', status: 'calling',
               remoteUserId: conversation.participant.id,
               remoteName: conversation.participant.name,
               remoteAvatar: conversation.participant.avatarUrl,
          });
     };

     // ── Group messages by date ─────────────────────────────────────────────────
     const groupedMessages = (() => {
          const groups: { date: string; messages: Message[] }[] = [];
          let currentDate = '';
          messages.forEach(msg => {
               const msgDate = new Date(msg.timestamp).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
               if (msgDate !== currentDate) { currentDate = msgDate; groups.push({ date: msgDate, messages: [] }); }
               groups[groups.length - 1].messages.push(msg);
          });
          return groups;
     })();

     const pinnedMsgIds = new Set(pinnedMessages.map(p => p.id));
     const participant = conversation.participant;
     const initials = participant.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

     const lastSeenText = () => {
          if (participant.online) return 'Online';
          if (!participant.lastSeen) return 'Last seen recently';
          const diff = Date.now() - new Date(participant.lastSeen).getTime();
          const mins = Math.floor(diff / 60000);
          const hrs = Math.floor(diff / 3600000);
          const days = Math.floor(diff / 86400000);
          if (mins < 1) return 'Last seen just now';
          if (mins < 60) return `Last seen ${mins}m ago`;
          if (hrs < 24) return `Last seen ${hrs}h ago`;
          return `Last seen ${days}d ago`;
     };

     return (
          <div style={{ position: 'relative', flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
               {activeCall && (
                    <CallOverlay call={activeCall} localUserId={currentUser.id} onEnd={onCallEnd}
                         onAnswer={() => onCallStart({ ...activeCall, status: 'connected', direction: 'incoming' })} />
               )}

               {imageViewer && (
                    <div className="image-viewer" onClick={() => setImageViewer(null)}>
                         <img src={imageViewer} alt="Preview" onClick={e => e.stopPropagation()} />
                         <button className="image-viewer-close" onClick={() => setImageViewer(null)}>✕</button>
                    </div>
               )}

               {/* Search overlay */}
               {showSearch && (
                    <MessageSearch
                         messages={messages}
                         currentUserId={currentUser.id}
                         onJump={scrollToMessage}
                         onClose={() => setShowSearch(false)}
                    />
               )}

               {/* Forward Modal */}
               {showForward && forwardMessage && (
                    <ForwardModal
                         message={forwardMessage}
                         onClose={() => setShowForward(false)}
                         onForwarded={() => { setShowForward(false); setForwardMessage(null); }}
                    />
               )}

               {/* ── Header ── */}
               <div className="chat-header">
                    {onBack && (
                         <button id="chat-back-btn" className="icon-btn" onClick={onBack} title="Back" style={{ marginRight: 4 }}>←</button>
                    )}
                    <div className="contact-avatar-wrap">
                         <div className="contact-avatar">
                              {participant.avatarUrl ? <img src={participant.avatarUrl} alt={participant.name} /> : initials}
                         </div>
                         {participant.online && <div className="online-dot" />}
                    </div>
                    <div className="chat-header-info">
                         <div className="chat-header-name">{participant.name}</div>
                         <div className={`chat-header-status ${participant.online ? 'online' : ''}`}>
                              {typingUsers.length > 0 ? '✍️ typing...' : lastSeenText()}
                         </div>
                    </div>
                    <div className="chat-header-actions">
                         {!isBlocked && (
                              <>
                                   <button id="audio-call-btn" className="call-btn" onClick={() => handleCall('audio')} title="Voice call">📞</button>
                                   <button id="video-call-btn" className="call-btn" onClick={() => handleCall('video')} title="Video call">📹</button>
                              </>
                         )}
                         <button className="icon-btn" title="Search" onClick={() => setShowSearch(true)}>🔍</button>
                         <div style={{ position: 'relative' }}>
                              <button className="icon-btn" title="More options" onClick={() => setShowMenu(!showMenu)}>⋮</button>
                              {showMenu && (
                                   <div style={{
                                        position: 'absolute', top: '100%', right: 0, zIndex: 100,
                                        background: 'var(--bg-secondary)', border: '1px solid var(--border)',
                                        borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-card)',
                                        minWidth: 180, overflow: 'hidden', animation: 'fadeIn 0.12s ease',
                                   }}>
                                        <button className="ctx-menu-item" onClick={() => { setShowSearch(true); setShowMenu(false); }}>🔍 Search Messages</button>
                                        {isBlocked ? (
                                             <button className="ctx-menu-item" onClick={() => { onUnblock?.(); setShowMenu(false); }}>✅ Unblock User</button>
                                        ) : (
                                             <button className="ctx-menu-item danger" onClick={() => { onBlock?.(); setShowMenu(false); }}>🚫 Block User</button>
                                        )}
                                   </div>
                              )}
                         </div>
                    </div>
               </div>

               {/* Pinned Messages Banner */}
               {pinnedMessages.length > 0 && showPinnedBanner && (
                    <div style={{
                         padding: '8px 16px', background: 'var(--bg-secondary)',
                         borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 8,
                    }}>
                         <span style={{ fontSize: 14 }}>📌</span>
                         <div style={{ flex: 1, overflow: 'hidden' }}>
                              <div style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 600, marginBottom: 1 }}>
                                   {pinnedMessages.length} Pinned {pinnedMessages.length === 1 ? 'Message' : 'Messages'}
                              </div>
                              <div style={{ fontSize: 12, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                   {pinnedMessages[pinnedMessages.length - 1]?.text?.slice(0, 50) || 'Media'}
                              </div>
                         </div>
                         <button className="icon-btn" style={{ fontSize: 12 }}
                              onClick={() => scrollToMessage(pinnedMessages[pinnedMessages.length - 1]?.id)} title="Go to pinned">↑</button>
                         <button className="icon-btn" style={{ fontSize: 12 }} onClick={() => setShowPinnedBanner(false)} title="Dismiss">✕</button>
                    </div>
               )}

               {/* Blocked banner */}
               {isBlocked && (
                    <div style={{
                         padding: '8px 16px', background: 'rgba(239,83,80,0.08)',
                         borderBottom: '1px solid rgba(239,83,80,0.2)', textAlign: 'center',
                         fontSize: 13, color: '#ef5350', fontWeight: 500,
                    }}>
                         🚫 You have blocked this contact. <button onClick={onUnblock} style={{ background: 'none', border: 'none', color: 'var(--accent)', cursor: 'pointer', fontWeight: 600 }}>Unblock</button>
                    </div>
               )}

               {/* ── Messages ── */}
               <div className="chat-messages" id="chat-messages-area">
                    {loading ? (
                         /* Skeleton loaders */
                         <div style={{ padding: '16px' }}>
                              {[1, 2, 3, 4].map(i => (
                                   <div key={i} className={`message-wrap ${i % 2 === 0 ? 'outgoing' : 'incoming'}`} style={{ marginBottom: 12 }}>
                                        <div className="skeleton" style={{
                                             width: `${40 + (i * 17) % 40}%`, height: 44, borderRadius: 12,
                                        }} />
                                   </div>
                              ))}
                         </div>
                    ) : messages.length === 0 ? (
                         <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '40px 20px', fontSize: 14 }}>
                              <div style={{ fontSize: 40, marginBottom: 12 }}>👋</div>
                              <div>Start a conversation with <strong>{participant.name}</strong></div>
                              <div style={{ marginTop: 6, fontSize: 12 }}>Say hello!</div>
                         </div>
                    ) : (
                         groupedMessages.map(group => (
                              <React.Fragment key={group.date}>
                                   <div className="message-date-divider"><span>{group.date}</span></div>
                                   {group.messages.map(msg => (
                                        <div key={msg.id} ref={el => { if (el) messageRefs.current.set(msg.id, el); else messageRefs.current.delete(msg.id); }} style={{ transition: 'background 0.5s' }}>
                                             <MessageBubble
                                                  message={msg}
                                                  isOwn={msg.senderId === currentUser.id}
                                                  currentUser={currentUser}
                                                  onReact={handleReact}
                                                  onDelete={handleDelete}
                                                  onEdit={handleEdit}
                                                  onForward={handleForward}
                                                  onPin={handlePin}
                                                  onImageClick={setImageViewer}
                                                  isPinned={pinnedMsgIds.has(msg.id)}
                                             />
                                        </div>
                                   ))}
                              </React.Fragment>
                         ))
                    )}
                    <div ref={messagesEndRef} />
               </div>

               {/* ── Input ── */}
               {isBlocked ? (
                    <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13, borderTop: '1px solid var(--border)' }}>
                         🚫 Cannot send messages while this contact is blocked
                    </div>
               ) : (
                    <ChatInput
                         conversationId={conversation.id}
                         receiverId={participant.id}
                         onSendMessage={handleSendMessage}
                         onTyping={handleTyping}
                    />
               )}
          </div>
     );
}
