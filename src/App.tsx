import { useEffect, useState, useCallback } from 'react';
import { useAuth } from './contexts/AuthContext';
import { useNotification } from './contexts/NotificationContext';
import { socketService } from './services/socket';
import { api } from './services/api';
import type { Conversation, CallState, User } from './types';
import { useBlockedUsers } from './hooks/useChatLock';

import AuthPage from './components/AuthPage';
import Sidebar from './components/Sidebar';
import ChatWindow from './components/ChatWindow';
import ProfilePanel from './components/ProfilePanel';
import NewChatModal from './components/NewChatModal';
import CallOverlay from './components/CallOverlay';
import NotificationContainer from './components/NotificationContainer';

function App() {
  const { user, loading } = useAuth();
  const { notify } = useNotification();
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [showProfile, setShowProfile] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);
  const [activeCall, setActiveCall] = useState<CallState | null>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    (localStorage.getItem('chat_theme') as 'dark' | 'light') || 'dark'
  );
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const { blockedIds, markBlocked, markUnblocked, isBlocked } = useBlockedUsers();

  // Apply theme
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('chat_theme', theme);
  }, [theme]);

  const toggleTheme = () => setTheme(t => t === 'dark' ? 'light' : 'dark');

  // Incoming call listener
  useEffect(() => {
    if (!user) return;

    const handleIncomingCall = ({
      from, callerName, callerAvatar, offer, callType,
    }: {
      from: string; callerName: string; callerAvatar: string | null;
      offer: RTCSessionDescriptionInit; callType: 'audio' | 'video';
    }) => {
      if (isBlocked(from)) return; // blocked user calling → ignore
      setActiveCall({
        active: true, callType, direction: 'incoming', status: 'ringing',
        remoteUserId: from, remoteName: callerName, remoteAvatar: callerAvatar, offer,
      });
      notify({
        icon: callType === 'video' ? '📹' : '📞',
        title: `${callType === 'video' ? 'Video' : 'Voice'} Call`,
        text: `${callerName} is calling...`,
      });
    };

    socketService.on('incoming_call', handleIncomingCall);

    const handleNewMsg = (msg: { conversationId: string; senderId: string; text?: string }) => {
      if (activeConversation?.id === msg.conversationId) return;
      if (msg.senderId === user.id) return;
      if (isBlocked(msg.senderId)) return;
      notify({ icon: '💬', title: 'New Message', text: msg.text || 'Sent a file' });
    };

    socketService.on('new_message', handleNewMsg);

    return () => {
      socketService.off('incoming_call', handleIncomingCall);
      socketService.off('new_message', handleNewMsg);
    };
  }, [user, notify, activeConversation, isBlocked]);

  const handleSelectConversation = (conv: Conversation) => {
    setActiveConversation(conv);
    setShowProfile(false);
    setMobileShowChat(true);
  };

  const handleBack = () => {
    setMobileShowChat(false);
    setActiveConversation(null);
  };

  const handleCallStart = (call: CallState) => { setActiveCall(call); };
  const handleCallEnd = () => { setActiveCall(null); };

  const handleUserFound = async (foundUser: User) => {
    try {
      const conv = await api.getOrCreateConversation(foundUser.id);
      handleSelectConversation({ ...conv, participant: { ...foundUser, ...conv.participant } });
    } catch (_) { }
  };

  const handlePhoneMessage = async (phone: string, text: string) => {
    await api.sendMessageByPhone(phone, text);
  };

  const handleBlock = useCallback(async () => {
    if (!activeConversation) return;
    try {
      await api.blockUser(activeConversation.participant.id);
      markBlocked(activeConversation.participant.id);
    } catch (_) { }
  }, [activeConversation, markBlocked]);

  const handleUnblock = useCallback(async () => {
    if (!activeConversation) return;
    try {
      await api.unblockUser(activeConversation.participant.id);
      markUnblocked(activeConversation.participant.id);
    } catch (_) { }
  }, [activeConversation, markUnblocked]);

  if (loading) {
    return (
      <div className="loading-overlay" style={{ background: 'var(--bg-primary)' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>💬</div>
          <div className="spinner" style={{ margin: '0 auto', width: 32, height: 32, borderColor: 'rgba(0,168,132,0.3)', borderTopColor: 'var(--accent)' }} />
          <div style={{ marginTop: 16, color: 'var(--text-secondary)', fontSize: 14 }}>Loading ChatWave...</div>
        </div>
      </div>
    );
  }

  if (!user) return <AuthPage />;

  const activeParticipantBlocked = activeConversation ? isBlocked(activeConversation.participant.id) : false;

  return (
    <div className="app-container">
      {/* Global incoming call overlay */}
      {activeCall && activeCall.direction === 'incoming' && activeCall.status === 'ringing' && (
        <CallOverlay
          call={activeCall}
          localUserId={user.id}
          onEnd={handleCallEnd}
          onAnswer={() => setActiveCall(prev => prev ? { ...prev, status: 'connected' } : null)}
        />
      )}

      {/* Sidebar */}
      <div className={`sidebar ${mobileShowChat ? 'hidden' : ''}`}>
        {showProfile ? (
          <ProfilePanel
            onClose={() => setShowProfile(false)}
            theme={theme}
            onThemeToggle={toggleTheme}
          />
        ) : (
          <Sidebar
            currentUser={user}
            activeConvId={activeConversation?.id || null}
            onSelectConversation={handleSelectConversation}
            onShowProfile={() => setShowProfile(true)}
            onShowNewChat={() => setShowNewChat(true)}
          />
        )}
      </div>

      {/* Chat Area */}
      <div
        className="chat-area"
        style={{ display: mobileShowChat || window.innerWidth > 768 ? 'flex' : 'none', flexDirection: 'column', position: 'relative', overflow: 'hidden' }}
      >
        {activeConversation ? (
          <ChatWindow
            key={activeConversation.id}
            conversation={activeConversation}
            currentUser={user}
            onBack={handleBack}
            onCallStart={handleCallStart}
            activeCall={activeCall?.remoteUserId === activeConversation.participant.id ? activeCall : null}
            onCallEnd={handleCallEnd}
            isBlocked={activeParticipantBlocked}
            onBlock={handleBlock}
            onUnblock={handleUnblock}
          />
        ) : (
          <div className="chat-empty">
            <div className="chat-empty-icon">💬</div>
            <h2>Welcome to ChatWave</h2>
            <p>Select a conversation from the left or start a new chat using the ➕ button.</p>
            <button
              id="start-new-chat-empty-btn"
              className="modal-btn modal-btn-primary"
              style={{ marginTop: 8, padding: '12px 24px' }}
              onClick={() => setShowNewChat(true)}
            >
              ➕ New Chat
            </button>
          </div>
        )}
      </div>

      {/* New Chat Modal */}
      {showNewChat && (
        <NewChatModal
          onClose={() => setShowNewChat(false)}
          onUserFound={handleUserFound}
          onPhoneMessage={handlePhoneMessage}
        />
      )}

      <NotificationContainer />
    </div>
  );
}

export default App;
