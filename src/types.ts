export interface User {
     id: string;
     name: string;
     phone: string;
     email?: string | null;
     avatarUrl?: string | null;
     createdAt: string;
     online?: boolean;
     lastSeen?: string;
}

export interface Message {
     id: string;
     conversationId: string;
     senderId: string;
     receiverId?: string;
     text: string;
     fileUrl?: string | null;
     fileName?: string | null;
     fileType?: string | null;
     type: 'text' | 'image' | 'video' | 'audio' | 'file' | 'call' | 'voice';
     timestamp: string;
     status: 'sending' | 'sent' | 'delivered' | 'read';
     reactions: Record<string, string>;
     deleted?: boolean;
     deletedForEveryone?: boolean;
     deletedFor?: string[];
     edited?: boolean;
     editedAt?: string;
     forwarded?: boolean;
     selfDestruct?: number | null;   // seconds until deletion
     pinnedBy?: string | null;
}

export interface Conversation {
     id: string;
     participant: User;
     lastMessage?: Message | null;
     unreadCount: number;
     updatedAt: string;
     isLocked?: boolean;
     pinnedMessages?: Message[];
}

export interface CallState {
     active: boolean;
     callType: 'audio' | 'video';
     direction: 'incoming' | 'outgoing';
     status: 'calling' | 'ringing' | 'connected' | 'ended';
     remoteUserId?: string;
     remoteName?: string;
     remoteAvatar?: string | null;
     offer?: RTCSessionDescriptionInit;
}

export interface TypingState {
     userId: string;
     conversationId: string;
}

// Chat lock settings stored in localStorage
export interface ChatLockSettings {
     pin: string;          // 4/6-digit PIN
     lockedConvIds: string[];
}

export interface BackupData {
     exportedAt: string;
     userId: string;
     conversations: Array<{
          id: string;
          messages: Message[];
     }>;
}
