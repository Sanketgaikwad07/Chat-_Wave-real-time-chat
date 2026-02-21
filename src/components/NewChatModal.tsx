import React, { useState } from 'react';
import { api } from '../services/api';
import type { User } from '../types';

interface Props {
     onClose: () => void;
     onUserFound: (user: User) => void;
     onPhoneMessage: (phone: string, text: string) => Promise<void>;
}

export default function NewChatModal({ onClose, onUserFound, onPhoneMessage }: Props) {
     const [phone, setPhone] = useState('');
     const [searchResult, setSearchResult] = useState<{ user: User | null; pending: boolean } | null>(null);
     const [searching, setSearching] = useState(false);
     const [message, setMessage] = useState('Hello! I found your number and wanted to connect.');
     const [sending, setSending] = useState(false);
     const [sent, setSent] = useState(false);
     const [error, setError] = useState('');

     const handleSearch = async () => {
          if (!phone.trim()) return;
          setSearching(true);
          setError('');
          setSearchResult(null);
          setSent(false);
          try {
               const res = await api.searchUserByPhone(phone.trim());
               setSearchResult(res);
          } catch (_) {
               setError('Search failed. Please try again.');
          }
          setSearching(false);
     };

     const handleSendToPhone = async () => {
          if (!message.trim()) return;
          setSending(true);
          try {
               await onPhoneMessage(phone.trim(), message.trim());
               setSent(true);
          } catch (_) {
               setError('Failed to send message.');
          }
          setSending(false);
     };

     const initials = searchResult?.user?.name?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || '?';

     return (
          <div className="modal-overlay" onClick={onClose}>
               <div className="modal" onClick={e => e.stopPropagation()}>
                    <div className="modal-header">
                         <h2 className="modal-title">📱 New Chat</h2>
                         <button id="close-new-chat-btn" className="icon-btn" onClick={onClose}>✕</button>
                    </div>

                    <div className="modal-body">
                         <p className="text-sm text-muted" style={{ marginBottom: 16 }}>
                              Search by phone number to start a conversation. If the user isn't registered yet, your message will be delivered when they join.
                         </p>

                         <div className="form-group">
                              <label className="form-label">Phone Number</label>
                              <div style={{ display: 'flex', gap: 8 }}>
                                   <input
                                        id="phone-search-input"
                                        className="form-input"
                                        type="tel"
                                        placeholder="+1 555 000 0000"
                                        value={phone}
                                        onChange={e => setPhone(e.target.value)}
                                        onKeyDown={e => e.key === 'Enter' && handleSearch()}
                                        style={{ flex: 1 }}
                                   />
                                   <button
                                        id="phone-search-btn"
                                        className="modal-btn modal-btn-primary"
                                        onClick={handleSearch}
                                        disabled={searching || !phone.trim()}
                                   >
                                        {searching ? '...' : '🔍 Search'}
                                   </button>
                              </div>
                         </div>

                         {error && <div className="auth-error" style={{ marginTop: 12 }}>{error}</div>}

                         {searchResult && (
                              <div style={{ marginTop: 16 }}>
                                   {searchResult.user ? (
                                        // User found
                                        <div className="phone-search-result">
                                             <div className="contact-avatar" style={{ width: 48, height: 48, flexShrink: 0 }}>
                                                  {searchResult.user.avatarUrl
                                                       ? <img src={searchResult.user.avatarUrl} alt={searchResult.user.name} />
                                                       : initials
                                                  }
                                             </div>
                                             <div style={{ flex: 1 }}>
                                                  <div style={{ fontWeight: 600, fontSize: 15 }}>{searchResult.user.name}</div>
                                                  <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{searchResult.user.phone}</div>
                                                  <div style={{ fontSize: 12, color: 'var(--accent)', marginTop: 2 }}>✅ Registered on ChatWave</div>
                                             </div>
                                             <button
                                                  id="start-chat-btn"
                                                  className="modal-btn modal-btn-primary"
                                                  onClick={() => { onUserFound(searchResult.user!); onClose(); }}
                                             >
                                                  💬 Chat
                                             </button>
                                        </div>
                                   ) : (
                                        // User not found
                                        <div>
                                             <div className="phone-search-result" style={{ marginBottom: 12 }}>
                                                  <span style={{ fontSize: 36 }}>👤</span>
                                                  <div style={{ flex: 1 }}>
                                                       <div style={{ fontWeight: 600 }}>{phone}</div>
                                                       <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Not registered on ChatWave yet</div>
                                                       <span className="pending-badge" style={{ marginTop: 4, display: 'inline-block' }}>⏳ Pending</span>
                                                  </div>
                                             </div>

                                             {!sent ? (
                                                  <>
                                                       <div className="form-group">
                                                            <label className="form-label">Message (stored until they join)</label>
                                                            <textarea
                                                                 id="pending-message-input"
                                                                 className="form-input"
                                                                 rows={3}
                                                                 value={message}
                                                                 onChange={e => setMessage(e.target.value)}
                                                                 style={{ resize: 'vertical' }}
                                                                 placeholder="Type your message..."
                                                            />
                                                       </div>
                                                       <button
                                                            id="send-pending-btn"
                                                            className="modal-btn modal-btn-primary w-full"
                                                            style={{ marginTop: 8, padding: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                                                            onClick={handleSendToPhone}
                                                            disabled={sending || !message.trim()}
                                                       >
                                                            {sending ? <div className="spinner" /> : '📨 Send Pending Message'}
                                                       </button>
                                                  </>
                                             ) : (
                                                  <div style={{
                                                       padding: '16px',
                                                       background: 'rgba(0, 168, 132, 0.1)',
                                                       border: '1px solid rgba(0, 168, 132, 0.25)',
                                                       borderRadius: 'var(--radius-md)',
                                                       textAlign: 'center',
                                                  }}>
                                                       <div style={{ fontSize: 32, marginBottom: 8 }}>✅</div>
                                                       <div style={{ fontWeight: 600, color: 'var(--accent)' }}>Message Stored!</div>
                                                       <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
                                                            Your message will be delivered to <strong>{phone}</strong> when they join ChatWave.
                                                       </div>
                                                  </div>
                                             )}
                                        </div>
                                   )}
                              </div>
                         )}
                    </div>

                    <div className="modal-footer">
                         <button className="modal-btn modal-btn-secondary" onClick={onClose}>Cancel</button>
                    </div>
               </div>
          </div>
     );
}
