import React, { useState, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import type { User } from '../types';
import BackupPanel from './BackupPanel';

interface Props {
     onClose: () => void;
     theme: 'dark' | 'light';
     onThemeToggle: () => void;
}

export default function ProfilePanel({ onClose, theme, onThemeToggle }: Props) {
     const { user, logout } = useAuth();
     const [currentUser, setCurrentUser] = useState<User>(user!);
     const [uploading, setUploading] = useState(false);
     const fileRef = useRef<HTMLInputElement>(null);

     const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
          const file = e.target.files?.[0];
          if (!file) return;
          setUploading(true);
          try {
               const res = await api.uploadAvatar(file);
               setCurrentUser(prev => ({ ...prev, avatarUrl: res.avatarUrl }));
               const stored = localStorage.getItem('chat_user');
               if (stored) {
                    const u = JSON.parse(stored);
                    u.avatarUrl = res.avatarUrl;
                    localStorage.setItem('chat_user', JSON.stringify(u));
               }
          } catch (_) { }
          setUploading(false);
     };

     const initials = currentUser.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
     const joinedDate = new Date(currentUser.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

     return (
          <div className="profile-panel">
               <div className="profile-header">
                    <div className="profile-avatar-large" onClick={() => fileRef.current?.click()}>
                         {currentUser.avatarUrl ? (
                              <img src={currentUser.avatarUrl} alt={currentUser.name} />
                         ) : (
                              initials
                         )}
                         <div className="profile-avatar-overlay">📷</div>
                         {uploading && <div className="loading-overlay" style={{ borderRadius: '50%' }}><div className="spinner" /></div>}
                    </div>
                    <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleAvatarChange} />
                    <div className="profile-name">{currentUser.name}</div>
                    <div className="profile-phone">{currentUser.phone}</div>
               </div>

               <div className="profile-section">
                    <div className="profile-section-title">Account Info</div>
                    <div className="profile-info-item">
                         <span className="profile-info-icon">📱</span>
                         <div>
                              <div className="profile-info-label">Phone</div>
                              <div className="profile-info-value">{currentUser.phone}</div>
                         </div>
                    </div>
                    {currentUser.email && (
                         <div className="profile-info-item">
                              <span className="profile-info-icon">📧</span>
                              <div>
                                   <div className="profile-info-label">Email</div>
                                   <div className="profile-info-value">{currentUser.email}</div>
                              </div>
                         </div>
                    )}
                    <div className="profile-info-item">
                         <span className="profile-info-icon">📅</span>
                         <div>
                              <div className="profile-info-label">Member Since</div>
                              <div className="profile-info-value">{joinedDate}</div>
                         </div>
                    </div>
               </div>

               <div className="profile-section">
                    <div className="profile-section-title">Appearance</div>
                    <div className="profile-info-item">
                         <span className="profile-info-icon">{theme === 'dark' ? '🌙' : '☀️'}</span>
                         <div className="flex items-center justify-between w-full">
                              <div>
                                   <div className="profile-info-label">Theme</div>
                                   <div className="profile-info-value">{theme === 'dark' ? 'Dark Mode' : 'Light Mode'}</div>
                              </div>
                              <div className="theme-toggle" onClick={onThemeToggle} role="button" aria-label="Toggle theme" />
                         </div>
                    </div>
               </div>

               <div className="profile-section">
                    <BackupPanel />
               </div>

               <div className="profile-section">
                    <button
                         id="logout-btn"
                         onClick={logout}
                         style={{
                              width: '100%',
                              padding: '12px',
                              background: 'rgba(255,68,68,0.1)',
                              border: '1px solid rgba(255,68,68,0.25)',
                              borderRadius: 'var(--radius-md)',
                              color: '#ff6666',
                              fontWeight: 600,
                              fontSize: 14,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 8,
                         }}
                    >
                         🚪 Sign Out
                    </button>
               </div>

               <div style={{ padding: '0 20px 16px', textAlign: 'center' }}>
                    <button
                         id="close-profile-btn"
                         onClick={onClose}
                         className="modal-btn modal-btn-secondary w-full"
                    >
                         ← Back to Chats
                    </button>
               </div>
          </div>
     );
}
