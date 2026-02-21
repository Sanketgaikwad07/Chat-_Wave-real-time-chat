import axios from 'axios';

const BASE = '/api';

const getAuthHeaders = () => {
     const token = localStorage.getItem('chat_token');
     return token ? { Authorization: `Bearer ${token}` } : {};
};

export const api = {
     register: (data: { name: string; phone: string; email?: string; password: string }) =>
          axios.post(`${BASE}/auth/register`, data).then(r => r.data),

     login: (data: { phone?: string; email?: string; password: string }) =>
          axios.post(`${BASE}/auth/login`, data).then(r => r.data),

     getMe: () =>
          axios.get(`${BASE}/auth/me`, { headers: getAuthHeaders() }).then(r => r.data),

     getUsers: () =>
          axios.get(`${BASE}/users`, { headers: getAuthHeaders() }).then(r => r.data),

     searchUserByPhone: (phone: string) =>
          axios.get(`${BASE}/users/search`, { params: { phone }, headers: getAuthHeaders() }).then(r => r.data),

     getConversations: () =>
          axios.get(`${BASE}/conversations`, { headers: getAuthHeaders() }).then(r => r.data),

     getOrCreateConversation: (participantId: string) =>
          axios.post(`${BASE}/conversations`, { participantId }, { headers: getAuthHeaders() }).then(r => r.data),

     getMessages: (conversationId: string) =>
          axios.get(`${BASE}/conversations/${conversationId}/messages`, { headers: getAuthHeaders() }).then(r => r.data),

     sendMessageByPhone: (phone: string, text: string) =>
          axios.post(`${BASE}/messages/phone`, { phone, text }, { headers: getAuthHeaders() }).then(r => r.data),

     uploadFile: (file: File, onProgress?: (pct: number) => void) => {
          const form = new FormData();
          form.append('file', file);
          return axios.post(`${BASE}/upload`, form, {
               headers: { ...getAuthHeaders(), 'Content-Type': 'multipart/form-data' },
               onUploadProgress: e => {
                    if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100));
               },
          }).then(r => r.data);
     },

     deleteMessage: (messageId: string, scope: 'me' | 'everyone' = 'everyone') =>
          axios.delete(`${BASE}/messages/${messageId}`, { params: { scope }, headers: getAuthHeaders() }).then(r => r.data),

     editMessage: (messageId: string, text: string) =>
          axios.patch(`${BASE}/messages/${messageId}`, { text }, { headers: getAuthHeaders() }).then(r => r.data),

     uploadAvatar: (file: File) => {
          const form = new FormData();
          form.append('avatar', file);
          return axios.post(`${BASE}/auth/avatar`, form, {
               headers: { ...getAuthHeaders(), 'Content-Type': 'multipart/form-data' },
          }).then(r => r.data);
     },

     pinMessage: (messageId: string) =>
          axios.post(`${BASE}/messages/${messageId}/pin`, {}, { headers: getAuthHeaders() }).then(r => r.data),

     unpinMessage: (messageId: string) =>
          axios.delete(`${BASE}/messages/${messageId}/pin`, { headers: getAuthHeaders() }).then(r => r.data),

     blockUser: (userId: string) =>
          axios.post(`${BASE}/users/${userId}/block`, {}, { headers: getAuthHeaders() }).then(r => r.data),

     unblockUser: (userId: string) =>
          axios.delete(`${BASE}/users/${userId}/block`, { headers: getAuthHeaders() }).then(r => r.data),

     getBlockedUsers: () =>
          axios.get(`${BASE}/users/blocked`, { headers: getAuthHeaders() }).then(r => r.data),

     lockConversation: (convId: string) =>
          axios.post(`${BASE}/conversations/${convId}/lock`, {}, { headers: getAuthHeaders() }).then(r => r.data),

     unlockConversation: (convId: string) =>
          axios.delete(`${BASE}/conversations/${convId}/lock`, { headers: getAuthHeaders() }).then(r => r.data),

     forwardMessage: (messageId: string, toUserIds: string[]) =>
          axios.post(`${BASE}/messages/${messageId}/forward`, { toUserIds }, { headers: getAuthHeaders() }).then(r => r.data),

     getBackup: () =>
          axios.get(`${BASE}/backup`, { headers: getAuthHeaders() }).then(r => r.data),
};
