import React, { useState, useRef, useCallback, useEffect } from 'react';
import { api } from '../services/api';
import VoiceNoteRecorder from './VoiceNoteRecorder';

const EMOJI_CATEGORIES: Record<string, string[]> = {
     '😀': ['😀', '😁', '😂', '🤣', '😃', '😄', '😅', '😆', '😉', '😊', '😋', '😎', '😍', '🥰', '😘', '😗', '🤩', '😚', '🙂', '🤗', '🤔', '🤭', '🤫', '🤥', '😶', '😑', '😬', '🙄', '😯', '😦', '😧', '😮', '😲', '🥱', '😴', '🤤', '😪', '😵', '🤐', '🥴', '🤢', '🤮', '🤧', '😷', '🤒', '🤕', '🤑', '🤠', '😈', '👿', '👹', '👺', '🤡', '💩', '👻', '💀', '☠️', '👽', '👾', '🤖'],
     '👍': ['👋', '🤚', '🖐️', '✋', '🖖', '👌', '🤌', '🤏', '✌️', '🤞', '🤟', '🤘', '🤙', '👈', '👉', '👆', '👇', '☝️', '👍', '👎', '✊', '👊', '🤛', '🤜', '👏', '🙌', '🤲', '🙏', '✍️', '💪', '🦾', '🦿'],
     '❤️': ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💔', '❤️‍🔥', '❣️', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '💟', '🔥', '💫', '⭐', '🌟', '💥', '💢', '💬', '💭', '💤'],
     '🐶': ['🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🙈', '🙉', '🙊', '🐒', '🦆', '🦅', '🦉', '🦇', '🐺', '🐗', '🐴', '🦄', '🐝', '🌱', '🌲', '🌳', '🌴', '🌵'],
     '🍎': ['🍎', '🍊', '🍋', '🍇', '🍓', '🫐', '🍒', '🍑', '🥭', '🍍', '🥥', '🥝', '🍅', '🥑', '🥦', '🥬', '🥒', '🌶️', '🧄', '🧅', '🥕', '🌽', '🍠', '🥐', '🍞', '🥖', '🍕', '🌭', '🍔', '🍟', '🥚', '🍳', '🍱'],
     '⚽': ['⚽', '🏀', '🏈', '⚾', '🎾', '🏐', '🎱', '🎳', '🏓', '🏸', '🥊', '⛳', '🎿', '🎯', '🎰', '🎲', '🧩', '🎭', '🎨', '🎤', '🎧', '🎵', '🎶', '🎼', '🎹', '🎷', '🎺', '🎸'],
     '🌍': ['🌍', '🌎', '🌏', '🌐', '🏔️', '⛰️', '🌋', '🏖️', '🏜️', '🏝️', '🏠', '🏡', '🏢', '🏦', '🏨', '🏩', '🏪', '🏫', '🏬', '🏰', '💒', '🗼', '🗽', '⛪', '🕌', '🌃', '🌉', '🌁'],
};

const SELF_DESTRUCT_OPTIONS = [
     { label: 'None', value: 0 },
     { label: '10 sec', value: 10 },
     { label: '1 min', value: 60 },
     { label: '1 hour', value: 3600 },
     { label: '24 hrs', value: 86400 },
];

interface Props {
     conversationId: string;
     receiverId: string;
     onSendMessage: (text: string, fileUrl?: string, fileName?: string, fileType?: string, type?: string, selfDestruct?: number) => void;
     onTyping: (typing: boolean) => void;
}

export default function ChatInput({ conversationId: _conversationId, receiverId: _receiverId, onSendMessage, onTyping }: Props) {
     const [text, setText] = useState('');
     const [showEmoji, setShowEmoji] = useState(false);
     const [showAttach, setShowAttach] = useState(false);
     const [showVoice, setShowVoice] = useState(false);
     const [showDestruct, setShowDestruct] = useState(false);
     const [emojiCat, setEmojiCat] = useState('😀');
     const [uploading, setUploading] = useState(false);
     const [uploadPct, setUploadPct] = useState(0);
     const [selfDestruct, setSelfDestruct] = useState(0);
     const textareaRef = useRef<HTMLTextAreaElement>(null);
     const fileRef = useRef<HTMLInputElement>(null);
     const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

     const adjustHeight = () => {
          const ta = textareaRef.current;
          if (ta) { ta.style.height = 'auto'; ta.style.height = `${Math.min(ta.scrollHeight, 120)}px`; }
     };
     useEffect(() => { adjustHeight(); }, [text]);

     const handleTextChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
          setText(e.target.value);
          onTyping(true);
          if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
          typingTimeoutRef.current = setTimeout(() => onTyping(false), 1500);
     }, [onTyping]);

     const handleSend = useCallback(() => {
          const trimmed = text.trim();
          if (!trimmed && !uploading) return;
          if (trimmed) {
               onSendMessage(trimmed, undefined, undefined, undefined, 'text', selfDestruct || undefined);
               setText('');
               textareaRef.current && (textareaRef.current.style.height = 'auto');
          }
          onTyping(false);
          setShowEmoji(false);
     }, [text, uploading, onSendMessage, onTyping, selfDestruct]);

     const handleKeyDown = (e: React.KeyboardEvent) => {
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
     };

     const handleFileUpload = async (file: File, expectedType: string) => {
          setUploading(true); setUploadPct(0); setShowAttach(false);
          try {
               const res = await api.uploadFile(file, pct => setUploadPct(pct));
               let type = expectedType;
               if (file.type.startsWith('image/')) type = 'image';
               else if (file.type.startsWith('video/')) type = 'video';
               else if (file.type.startsWith('audio/')) type = 'audio';
               onSendMessage('', res.fileUrl, res.fileName, res.fileType, type, selfDestruct || undefined);
          } catch (_) { }
          setUploading(false); setUploadPct(0);
     };

     const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>, type: string) => {
          const file = e.target.files?.[0];
          if (file) handleFileUpload(file, type);
          e.target.value = '';
     };

     const addEmoji = (emoji: string) => {
          setText(prev => prev + emoji);
          textareaRef.current?.focus();
     };

     const handleVoiceSend = (fileUrl: string, fileName: string, fileType: string) => {
          onSendMessage('', fileUrl, fileName, fileType, 'voice', selfDestruct || undefined);
          setShowVoice(false);
     };

     const selectedDestructLabel = SELF_DESTRUCT_OPTIONS.find(o => o.value === selfDestruct)?.label || 'None';

     return (
          <div className="chat-input-area" style={{ position: 'relative' }}>
               {/* Voice Recorder */}
               {showVoice && <VoiceNoteRecorder onSend={handleVoiceSend} onCancel={() => setShowVoice(false)} />}

               {/* Emoji Picker */}
               {showEmoji && !showVoice && (
                    <div className="emoji-picker-container">
                         <div className="emoji-categories">
                              {Object.keys(EMOJI_CATEGORIES).map(cat => (
                                   <button key={cat} className={`emoji-cat-btn ${emojiCat === cat ? 'active' : ''}`} onClick={() => setEmojiCat(cat)}>{cat}</button>
                              ))}
                         </div>
                         <div className="emoji-grid">
                              {(EMOJI_CATEGORIES[emojiCat] || []).map(emoji => (
                                   <button key={emoji} className="emoji-btn" onClick={() => addEmoji(emoji)} title={emoji}>{emoji}</button>
                              ))}
                         </div>
                    </div>
               )}

               {/* Attachment Menu */}
               {showAttach && !showVoice && (
                    <div className="attachment-menu">
                         <label className="attach-option" title="Image">
                              <div className="attach-icon" style={{ background: 'rgba(76,175,80,0.15)', color: '#4CAF50' }}>🖼️</div>
                              <span className="attach-label">Image</span>
                              <input type="file" accept="image/*" style={{ display: 'none' }} onChange={e => handleFileInput(e, 'image')} />
                         </label>
                         <label className="attach-option" title="Video">
                              <div className="attach-icon" style={{ background: 'rgba(156,39,176,0.15)', color: '#9C27B0' }}>🎬</div>
                              <span className="attach-label">Video</span>
                              <input type="file" accept="video/*" style={{ display: 'none' }} onChange={e => handleFileInput(e, 'video')} />
                         </label>
                         <label className="attach-option" title="Document">
                              <div className="attach-icon" style={{ background: 'rgba(33,150,243,0.15)', color: '#2196F3' }}>📄</div>
                              <span className="attach-label">Document</span>
                              <input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.zip,.rar" style={{ display: 'none' }} onChange={e => handleFileInput(e, 'file')} />
                         </label>
                         <label className="attach-option" title="Audio">
                              <div className="attach-icon" style={{ background: 'rgba(244,67,54,0.15)', color: '#F44336' }}>🎵</div>
                              <span className="attach-label">Audio</span>
                              <input type="file" accept="audio/*" style={{ display: 'none' }} onChange={e => handleFileInput(e, 'audio')} />
                         </label>
                    </div>
               )}

               {/* Self Destruct Picker */}
               {showDestruct && !showVoice && (
                    <div style={{
                         position: 'absolute', bottom: '100%', left: 0, right: 0,
                         background: 'var(--bg-secondary)', borderTop: '1px solid var(--border)',
                         padding: '10px 16px', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center',
                    }}>
                         <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>⏱ Self-Destruct:</span>
                         {SELF_DESTRUCT_OPTIONS.map(o => (
                              <button
                                   key={o.value}
                                   onClick={() => { setSelfDestruct(o.value); setShowDestruct(false); }}
                                   style={{
                                        padding: '4px 10px', borderRadius: 999, fontSize: 12, fontWeight: 500,
                                        background: selfDestruct === o.value ? 'var(--accent)' : 'var(--bg-hover)',
                                        color: selfDestruct === o.value ? 'white' : 'var(--text-secondary)',
                                        border: 'none', cursor: 'pointer',
                                   }}
                              >
                                   {o.label}
                              </button>
                         ))}
                    </div>
               )}

               <input ref={fileRef} type="file" style={{ display: 'none' }} onChange={e => { const f = e.target.files?.[0]; if (f) handleFileUpload(f, 'file'); }} />

               {/* Upload progress */}
               {uploading && (
                    <div className="upload-progress" style={{ marginBottom: 8 }}>
                         <div className="upload-progress-bar" style={{ width: `${uploadPct}%` }} />
                    </div>
               )}

               <div className="chat-input-row">
                    {/* Left actions */}
                    <div className="chat-input-actions">
                         <button id="emoji-picker-btn" className={`icon-btn ${showEmoji ? 'active' : ''}`}
                              onClick={() => { setShowEmoji(!showEmoji); setShowAttach(false); setShowVoice(false); setShowDestruct(false); }} title="Emoji">
                              😊
                         </button>
                         <button id="attach-btn" className={`icon-btn ${showAttach ? 'active' : ''}`}
                              onClick={() => { setShowAttach(!showAttach); setShowEmoji(false); setShowVoice(false); setShowDestruct(false); }} title="Attach file">
                              📎
                         </button>
                         {/* Self-Destruct toggle */}
                         <button
                              id="self-destruct-btn"
                              className={`icon-btn ${selfDestruct > 0 ? 'active' : ''}`}
                              onClick={() => { setShowDestruct(!showDestruct); setShowEmoji(false); setShowAttach(false); setShowVoice(false); }}
                              title={`Self-destruct: ${selectedDestructLabel}`}
                              style={{ position: 'relative' }}
                         >
                              ⏱
                              {selfDestruct > 0 && (
                                   <span style={{
                                        position: 'absolute', top: -4, right: -4, background: '#ef5350',
                                        color: 'white', fontSize: 8, borderRadius: 999, padding: '1px 4px', fontWeight: 700,
                                   }}>ON</span>
                              )}
                         </button>
                    </div>

                    {/* Text input */}
                    <div className="chat-input-wrap">
                         <textarea
                              id="message-input"
                              ref={textareaRef}
                              className="chat-textarea"
                              placeholder={selfDestruct > 0 ? `⏱ ${selectedDestructLabel} · Type a message...` : 'Type a message...'}
                              value={text}
                              onChange={handleTextChange}
                              onKeyDown={handleKeyDown}
                              rows={1}
                              autoComplete="off"
                         />
                    </div>

                    {/* Voice / Send */}
                    {text.trim() || uploading ? (
                         <button id="send-message-btn" className="send-btn"
                              onClick={handleSend} disabled={uploading || !text.trim()}
                              title="Send">
                              {uploading ? <div className="spinner" style={{ borderColor: 'rgba(255,255,255,0.3)', borderTopColor: 'white' }} /> : '➤'}
                         </button>
                    ) : (
                         <button
                              id="voice-note-btn"
                              className={`send-btn ${showVoice ? 'recording' : ''}`}
                              onClick={() => { setShowVoice(!showVoice); setShowEmoji(false); setShowAttach(false); setShowDestruct(false); }}
                              title="Voice note"
                              style={{ background: showVoice ? '#ef5350' : undefined }}
                         >
                              🎙️
                         </button>
                    )}
               </div>
          </div>
     );
}
