import React, { useState, useMemo } from 'react';
import type { Message } from '../types';

interface Props {
     messages: Message[];
     currentUserId: string;
     onJump: (messageId: string) => void;
     onClose: () => void;
}

type FilterType = 'all' | 'text' | 'image' | 'video' | 'audio' | 'voice' | 'file';

function highlight(text: string, query: string): React.ReactNode {
     if (!query) return text;
     const parts = text.split(new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
     return parts.map((part, i) =>
          part.toLowerCase() === query.toLowerCase()
               ? <mark key={i} style={{ background: 'var(--accent)', color: 'white', borderRadius: 2, padding: '0 1px' }}>{part}</mark>
               : part
     );
}

export default function MessageSearch({ messages, currentUserId, onJump, onClose }: Props) {
     const [query, setQuery] = useState('');
     const [typeFilter, setTypeFilter] = useState<FilterType>('all');
     const [dateFilter, setDateFilter] = useState('');

     const results = useMemo(() => {
          return messages.filter(m => {
               if (m.deleted) return false;
               // type filter
               if (typeFilter !== 'all' && m.type !== typeFilter) return false;
               // date filter
               if (dateFilter) {
                    const msgDate = new Date(m.timestamp).toISOString().slice(0, 10);
                    if (msgDate !== dateFilter) return false;
               }
               // text filter
               if (query) {
                    const q = query.toLowerCase();
                    return (m.text || '').toLowerCase().includes(q) || (m.fileName || '').toLowerCase().includes(q);
               }
               return true;
          });
     }, [messages, query, typeFilter, dateFilter]);

     const filters: { label: string; value: FilterType }[] = [
          { label: 'All', value: 'all' },
          { label: '💬 Text', value: 'text' },
          { label: '🖼️ Images', value: 'image' },
          { label: '🎬 Video', value: 'video' },
          { label: '🎵 Voice', value: 'voice' },
          { label: '📄 Files', value: 'file' },
     ];

     return (
          <div style={{
               position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
               background: 'var(--bg-primary)', zIndex: 50, display: 'flex', flexDirection: 'column',
          }}>
               {/* Header */}
               <div style={{
                    display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px',
                    borderBottom: '1px solid var(--border)', background: 'var(--bg-secondary)',
               }}>
                    <button className="icon-btn" onClick={onClose}>←</button>
                    <span style={{ fontSize: 15, fontWeight: 600 }}>🔍 Search Messages</span>
               </div>

               {/* Search Input */}
               <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
                    <div className="search-input-wrap">
                         <span className="search-icon">🔍</span>
                         <input
                              id="msg-search-input"
                              className="search-input"
                              autoFocus
                              placeholder="Search messages, files..."
                              value={query}
                              onChange={e => setQuery(e.target.value)}
                         />
                         {query && <button className="icon-btn" style={{ fontSize: 12 }} onClick={() => setQuery('')}>✕</button>}
                    </div>

                    {/* Filters row */}
                    <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                         {filters.map(f => (
                              <button
                                   key={f.value}
                                   onClick={() => setTypeFilter(f.value)}
                                   style={{
                                        padding: '3px 10px', borderRadius: 999, fontSize: 12, fontWeight: 500,
                                        background: typeFilter === f.value ? 'var(--accent)' : 'var(--bg-hover)',
                                        color: typeFilter === f.value ? 'white' : 'var(--text-secondary)',
                                        border: 'none', cursor: 'pointer', transition: 'all 0.15s',
                                   }}
                              >
                                   {f.label}
                              </button>
                         ))}
                         <input
                              type="date"
                              value={dateFilter}
                              onChange={e => setDateFilter(e.target.value)}
                              style={{
                                   padding: '3px 8px', borderRadius: 8, fontSize: 12,
                                   background: 'var(--bg-hover)', border: '1px solid var(--border)',
                                   color: 'var(--text-primary)', cursor: 'pointer',
                              }}
                              title="Filter by date"
                         />
                         {dateFilter && (
                              <button
                                   onClick={() => setDateFilter('')}
                                   style={{ fontSize: 12, background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                              >
                                   ✕ Date
                              </button>
                         )}
                    </div>
               </div>

               {/* Results */}
               <div style={{ flex: 1, overflowY: 'auto', padding: '8px 0' }}>
                    {(query || typeFilter !== 'all' || dateFilter) && results.length === 0 && (
                         <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)', fontSize: 14 }}>
                              <div style={{ fontSize: 36, marginBottom: 8 }}>🔍</div>
                              No messages found
                         </div>
                    )}
                    {!(query || typeFilter !== 'all' || dateFilter) && (
                         <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)', fontSize: 14 }}>
                              Type to search messages...
                         </div>
                    )}
                    {results.map(msg => {
                         const isOwn = msg.senderId === currentUserId;
                         const time = new Date(msg.timestamp).toLocaleString('en-US', {
                              month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true,
                         });
                         return (
                              <div
                                   key={msg.id}
                                   onClick={() => onJump(msg.id)}
                                   style={{
                                        padding: '10px 16px', cursor: 'pointer', borderBottom: '1px solid var(--border)',
                                        transition: 'background 0.15s',
                                   }}
                                   onMouseEnter={e => (e.currentTarget.style.background = 'var(--bg-hover)')}
                                   onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                              >
                                   <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                                        <span style={{ fontSize: 12, fontWeight: 600, color: isOwn ? 'var(--accent)' : 'var(--text-secondary)' }}>
                                             {isOwn ? 'You' : 'Contact'}
                                        </span>
                                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{time}</span>
                                   </div>
                                   <div style={{ fontSize: 13, color: 'var(--text-primary)', lineHeight: 1.4 }}>
                                        {msg.type === 'text'
                                             ? highlight(msg.text, query)
                                             : msg.type === 'image' ? '🖼️ Image'
                                                  : msg.type === 'video' ? '🎬 Video'
                                                       : msg.type === 'voice' ? '🎵 Voice note'
                                                            : `📄 ${msg.fileName || 'File'}`}
                                   </div>
                              </div>
                         );
                    })}
               </div>

               {(query || typeFilter !== 'all' || dateFilter) && results.length > 0 && (
                    <div style={{ padding: '8px 16px', borderTop: '1px solid var(--border)', fontSize: 12, color: 'var(--text-muted)' }}>
                         {results.length} result{results.length !== 1 ? 's' : ''}
                    </div>
               )}
          </div>
     );
}
