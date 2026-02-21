const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const server = http.createServer(app);

app.use(cors({ origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'] }));
app.use(express.json());

// ─── Uploads ──────────────────────────────────────────────────────────────────
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
const storage = multer.diskStorage({
     destination: (_req, _file, cb) => cb(null, uploadDir),
     filename: (_req, file, cb) => { const ext = path.extname(file.originalname); cb(null, `${uuidv4()}${ext}`); },
});
const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } });
app.use('/uploads', express.static(uploadDir));

// ─── In-Memory DB ─────────────────────────────────────────────────────────────
const users = new Map();
const phones = new Map();
const emails = new Map();
const conversations = new Map();
const messages = new Map();
const convMessages = new Map();       // convId → [msgId]
const userConvs = new Map();          // userId → Set<convId>
const pendingMessages = new Map();    // phone → [msg]
const onlineUsers = new Map();        // userId → socketId
const userSockets = new Map();        // socketId → userId
const lastSeen = new Map();           // userId → ISO
const pinnedMessages = new Map();     // convId → [msgId]
const blockedUsers = new Map();       // userId → Set<blockedId>
const lockedConvs = new Map();        // userId → Set<convId>
const convPins = new Map();           // userId → { convId → pin }
const selfDestructTimers = new Map(); // msgId → timerId

// ─── Helpers ──────────────────────────────────────────────────────────────────
function getConversationId(uid1, uid2) {
     return `conv_${[uid1, uid2].sort().join('_')}`;
}
function ensureConversation(uid1, uid2) {
     const convId = getConversationId(uid1, uid2);
     if (!conversations.has(convId)) {
          conversations.set(convId, { id: convId, participants: [uid1, uid2], createdAt: new Date().toISOString() });
          convMessages.set(convId, []);
          [uid1, uid2].forEach(uid => {
               if (!userConvs.has(uid)) userConvs.set(uid, new Set());
               userConvs.get(uid).add(convId);
          });
     }
     return convId;
}
function getUserPublic(user) {
     return { id: user.id, name: user.name, phone: user.phone, email: user.email, avatarUrl: user.avatarUrl || null, createdAt: user.createdAt };
}
function isBlocked(blockerId, targetId) {
     return blockedUsers.get(blockerId)?.has(targetId) || false;
}

// ─── REST API ─────────────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => res.json({ status: 'ok', uptime: process.uptime() }));

// Register
app.post('/api/auth/register', (req, res) => {
     const { name, phone, email, password } = req.body;
     if (!name || !phone || !password) return res.status(400).json({ error: 'name, phone, password required' });
     if (phones.has(phone)) return res.status(409).json({ error: 'Phone already registered' });
     if (email && emails.has(email)) return res.status(409).json({ error: 'Email already registered' });
     const id = uuidv4();
     const user = { id, name, phone, email: email || null, passwordHash: password, avatarUrl: null, createdAt: new Date().toISOString() };
     users.set(id, user);
     phones.set(phone, id);
     if (email) emails.set(email, id);
     // Deliver pending messages
     if (pendingMessages.has(phone)) {
          pendingMessages.get(phone).forEach(pm => {
               const convId = ensureConversation(pm.senderId, id);
               const msg = { ...pm, id: uuidv4(), conversationId: convId, receiverId: id, status: 'delivered', timestamp: new Date().toISOString() };
               messages.set(msg.id, msg);
               convMessages.get(convId).push(msg.id);
          });
          pendingMessages.delete(phone);
     }
     res.json({ user: getUserPublic(user), token: id });
});

// Login
app.post('/api/auth/login', (req, res) => {
     const { phone, email, password } = req.body;
     let user = null;
     if (phone) { const uid = phones.get(phone); if (uid) user = users.get(uid); }
     else if (email) { const uid = emails.get(email); if (uid) user = users.get(uid); }
     if (!user) return res.status(404).json({ error: 'User not found' });
     if (user.passwordHash !== password) return res.status(401).json({ error: 'Invalid password' });
     res.json({ user: getUserPublic(user), token: user.id });
});

app.get('/api/auth/me', (req, res) => {
     const token = req.headers.authorization?.replace('Bearer ', '');
     if (!token || !users.has(token)) return res.status(401).json({ error: 'Unauthorized' });
     res.json({ user: getUserPublic(users.get(token)) });
});

app.get('/api/users', (req, res) => {
     const token = req.headers.authorization?.replace('Bearer ', '');
     if (!token || !users.has(token)) return res.status(401).json({ error: 'Unauthorized' });
     const blocked = blockedUsers.get(token) || new Set();
     const all = Array.from(users.values())
          .filter(u => u.id !== token && !blocked.has(u.id))
          .map(u => ({ ...getUserPublic(u), online: onlineUsers.has(u.id), lastSeen: lastSeen.get(u.id) || u.createdAt }));
     res.json({ users: all });
});

app.get('/api/users/search', (req, res) => {
     const { phone } = req.query;
     if (!phone) return res.status(400).json({ error: 'phone required' });
     const uid = phones.get(phone);
     if (!uid) return res.json({ user: null, pending: true });
     res.json({ user: getUserPublic(users.get(uid)), pending: false });
});

app.get('/api/conversations', (req, res) => {
     const token = req.headers.authorization?.replace('Bearer ', '');
     if (!token || !users.has(token)) return res.status(401).json({ error: 'Unauthorized' });
     const blocked = blockedUsers.get(token) || new Set();
     const convIds = Array.from(userConvs.get(token) || []);
     const result = convIds.map(convId => {
          const conv = conversations.get(convId);
          const msgIds = convMessages.get(convId) || [];
          const lastMsgId = msgIds[msgIds.length - 1];
          const lastMsg = lastMsgId ? messages.get(lastMsgId) : null;
          const otherId = conv.participants.find(p => p !== token);
          const other = users.get(otherId);
          if (!other || blocked.has(otherId)) return null;
          const isLocked = lockedConvs.get(token)?.has(convId) || false;
          return {
               id: conv.id,
               participant: { ...getUserPublic(other), online: onlineUsers.has(otherId), lastSeen: lastSeen.get(otherId) || other.createdAt },
               lastMessage: isLocked ? null : lastMsg,
               unreadCount: msgIds.filter(mid => { const m = messages.get(mid); return m && m.senderId !== token && m.status !== 'read'; }).length,
               updatedAt: lastMsg ? lastMsg.timestamp : conv.createdAt,
               isLocked,
               pinnedMessages: (pinnedMessages.get(convId) || []).map(mid => messages.get(mid)).filter(Boolean),
          };
     }).filter(Boolean).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
     res.json({ conversations: result });
});

app.get('/api/conversations/:convId/messages', (req, res) => {
     const token = req.headers.authorization?.replace('Bearer ', '');
     if (!token || !users.has(token)) return res.status(401).json({ error: 'Unauthorized' });
     const { convId } = req.params;
     const msgIds = convMessages.get(convId) || [];
     const msgs = msgIds.map(mid => messages.get(mid)).filter(Boolean);
     msgs.forEach(m => { if (m.senderId !== token && m.status !== 'read') m.status = 'read'; });
     res.json({ messages: msgs });
});

app.post('/api/conversations', (req, res) => {
     const token = req.headers.authorization?.replace('Bearer ', '');
     if (!token || !users.has(token)) return res.status(401).json({ error: 'Unauthorized' });
     const { participantId } = req.body;
     if (!participantId || !users.has(participantId)) return res.status(400).json({ error: 'Invalid participantId' });
     const convId = ensureConversation(token, participantId);
     const conv = conversations.get(convId);
     const other = users.get(participantId);
     res.json({ id: conv.id, participant: { ...getUserPublic(other), online: onlineUsers.has(participantId), lastSeen: lastSeen.get(participantId) || other.createdAt }, lastMessage: null, unreadCount: 0, updatedAt: conv.createdAt, isLocked: false, pinnedMessages: [] });
});

// ── Message CRUD ───────────────────────────────────────────────────────────────

// Edit message
app.patch('/api/messages/:msgId', (req, res) => {
     const token = req.headers.authorization?.replace('Bearer ', '');
     if (!token || !users.has(token)) return res.status(401).json({ error: 'Unauthorized' });
     const msg = messages.get(req.params.msgId);
     if (!msg) return res.status(404).json({ error: 'Not found' });
     if (msg.senderId !== token) return res.status(403).json({ error: 'Forbidden' });
     const { text } = req.body;
     if (!text?.trim()) return res.status(400).json({ error: 'text required' });
     msg.text = text.trim();
     msg.edited = true;
     msg.editedAt = new Date().toISOString();
     res.json({ message: msg });
});

// Delete message – for me or for everyone
app.delete('/api/messages/:msgId', (req, res) => {
     const token = req.headers.authorization?.replace('Bearer ', '');
     if (!token || !users.has(token)) return res.status(401).json({ error: 'Unauthorized' });
     const msg = messages.get(req.params.msgId);
     if (!msg) return res.status(404).json({ error: 'Not found' });
     const { scope } = req.query; // 'me' | 'everyone'
     if (scope === 'everyone') {
          if (msg.senderId !== token) return res.status(403).json({ error: 'Forbidden' });
          msg.deleted = true;
          msg.deletedForEveryone = true;
          msg.text = 'This message was deleted';
     } else {
          // Delete for me: just flag on user side (client handles hiding)
          if (!msg.deletedFor) msg.deletedFor = [];
          if (!msg.deletedFor.includes(token)) msg.deletedFor.push(token);
     }
     res.json({ success: true, message: msg });
});

// Phone message
app.post('/api/messages/phone', (req, res) => {
     const token = req.headers.authorization?.replace('Bearer ', '');
     if (!token || !users.has(token)) return res.status(401).json({ error: 'Unauthorized' });
     const { phone, text } = req.body;
     if (!phone || !text) return res.status(400).json({ error: 'phone and text required' });
     const receiverUid = phones.get(phone);
     if (receiverUid) {
          const convId = ensureConversation(token, receiverUid);
          const msg = { id: uuidv4(), conversationId: convId, senderId: token, receiverId: receiverUid, text, type: 'text', timestamp: new Date().toISOString(), status: 'sent', reactions: {} };
          messages.set(msg.id, msg);
          convMessages.get(convId).push(msg.id);
          const recvSock = onlineUsers.get(receiverUid);
          if (recvSock) { io.to(`user_${receiverUid}`).emit('new_message', msg); msg.status = 'delivered'; }
          return res.json({ message: msg, pending: false });
     }
     if (!pendingMessages.has(phone)) pendingMessages.set(phone, []);
     const pm = { senderId: token, text, type: 'text', pendingPhone: phone, createdAt: new Date().toISOString() };
     pendingMessages.get(phone).push(pm);
     res.json({ message: pm, pending: true });
});

// Upload
app.post('/api/upload', upload.single('file'), (req, res) => {
     if (!req.file) return res.status(400).json({ error: 'No file' });
     const fileUrl = `http://localhost:3001/uploads/${req.file.filename}`;
     res.json({ fileUrl, fileName: req.file.originalname, fileType: req.file.mimetype, fileSize: req.file.size });
});

// Avatar
app.post('/api/auth/avatar', upload.single('avatar'), (req, res) => {
     const token = req.headers.authorization?.replace('Bearer ', '');
     if (!token || !users.has(token)) return res.status(401).json({ error: 'Unauthorized' });
     if (!req.file) return res.status(400).json({ error: 'No file' });
     const user = users.get(token);
     user.avatarUrl = `http://localhost:3001/uploads/${req.file.filename}`;
     res.json({ avatarUrl: user.avatarUrl });
});

// ── Pin / Unpin message ────────────────────────────────────────────────────────
app.post('/api/messages/:msgId/pin', (req, res) => {
     const token = req.headers.authorization?.replace('Bearer ', '');
     if (!token || !users.has(token)) return res.status(401).json({ error: 'Unauthorized' });
     const msg = messages.get(req.params.msgId);
     if (!msg) return res.status(404).json({ error: 'Not found' });
     const pinList = pinnedMessages.get(msg.conversationId) || [];
     if (!pinList.includes(msg.id)) pinList.push(msg.id);
     pinnedMessages.set(msg.conversationId, pinList);
     res.json({ success: true, pinned: pinList });
});

app.delete('/api/messages/:msgId/pin', (req, res) => {
     const token = req.headers.authorization?.replace('Bearer ', '');
     if (!token || !users.has(token)) return res.status(401).json({ error: 'Unauthorized' });
     const msg = messages.get(req.params.msgId);
     if (!msg) return res.status(404).json({ error: 'Not found' });
     const pinList = (pinnedMessages.get(msg.conversationId) || []).filter(id => id !== msg.id);
     pinnedMessages.set(msg.conversationId, pinList);
     res.json({ success: true, pinned: pinList });
});

// ── Block / Unblock ────────────────────────────────────────────────────────────
app.post('/api/users/:userId/block', (req, res) => {
     const token = req.headers.authorization?.replace('Bearer ', '');
     if (!token || !users.has(token)) return res.status(401).json({ error: 'Unauthorized' });
     if (!blockedUsers.has(token)) blockedUsers.set(token, new Set());
     blockedUsers.get(token).add(req.params.userId);
     res.json({ success: true });
});

app.delete('/api/users/:userId/block', (req, res) => {
     const token = req.headers.authorization?.replace('Bearer ', '');
     if (!token || !users.has(token)) return res.status(401).json({ error: 'Unauthorized' });
     blockedUsers.get(token)?.delete(req.params.userId);
     res.json({ success: true });
});

app.get('/api/users/blocked', (req, res) => {
     const token = req.headers.authorization?.replace('Bearer ', '');
     if (!token || !users.has(token)) return res.status(401).json({ error: 'Unauthorized' });
     const blocked = Array.from(blockedUsers.get(token) || []);
     res.json({ blockedIds: blocked });
});

// ── Chat Lock / Unlock ─────────────────────────────────────────────────────────
app.post('/api/conversations/:convId/lock', (req, res) => {
     const token = req.headers.authorization?.replace('Bearer ', '');
     if (!token || !users.has(token)) return res.status(401).json({ error: 'Unauthorized' });
     if (!lockedConvs.has(token)) lockedConvs.set(token, new Set());
     lockedConvs.get(token).add(req.params.convId);
     res.json({ success: true });
});

app.delete('/api/conversations/:convId/lock', (req, res) => {
     const token = req.headers.authorization?.replace('Bearer ', '');
     if (!token || !users.has(token)) return res.status(401).json({ error: 'Unauthorized' });
     lockedConvs.get(token)?.delete(req.params.convId);
     res.json({ success: true });
});

// ── Backup & Restore ───────────────────────────────────────────────────────────
app.get('/api/backup', (req, res) => {
     const token = req.headers.authorization?.replace('Bearer ', '');
     if (!token || !users.has(token)) return res.status(401).json({ error: 'Unauthorized' });
     const convIds = Array.from(userConvs.get(token) || []);
     const backupData = {
          exportedAt: new Date().toISOString(),
          userId: token,
          conversations: convIds.map(convId => ({
               id: convId,
               messages: (convMessages.get(convId) || []).map(mid => messages.get(mid)).filter(Boolean),
          })),
     };
     res.json({ backup: backupData });
});

// Forward message helper (REST)
app.post('/api/messages/:msgId/forward', (req, res) => {
     const token = req.headers.authorization?.replace('Bearer ', '');
     if (!token || !users.has(token)) return res.status(401).json({ error: 'Unauthorized' });
     const original = messages.get(req.params.msgId);
     if (!original) return res.status(404).json({ error: 'Not found' });
     const { toUserIds } = req.body; // array of user IDs
     if (!Array.isArray(toUserIds) || toUserIds.length === 0) return res.status(400).json({ error: 'toUserIds required' });
     const created = [];
     toUserIds.forEach(toId => {
          if (!users.has(toId)) return;
          const convId = ensureConversation(token, toId);
          const fwd = {
               id: uuidv4(),
               conversationId: convId,
               senderId: token,
               receiverId: toId,
               text: original.text || '',
               fileUrl: original.fileUrl || null,
               fileName: original.fileName || null,
               fileType: original.fileType || null,
               type: original.type,
               timestamp: new Date().toISOString(),
               status: 'sent',
               reactions: {},
               forwarded: true,
          };
          messages.set(fwd.id, fwd);
          convMessages.get(convId).push(fwd.id);
          // Deliver
          if (onlineUsers.has(toId)) {
               io.to(`user_${toId}`).emit('new_message', fwd);
               fwd.status = 'delivered';
          }
          io.to(`user_${token}`).emit('message_sent', fwd);
          created.push(fwd);
     });
     res.json({ forwarded: created });
});

// ─── Socket.IO ────────────────────────────────────────────────────────────────
const io = new Server(server, {
     cors: { origin: '*', methods: ['GET', 'POST'] },
     pingTimeout: 60000,
     pingInterval: 25000,
});

// Self-destruct helper
function scheduleDestruct(msg, delayMs) {
     if (selfDestructTimers.has(msg.id)) return;
     const timer = setTimeout(() => {
          const m = messages.get(msg.id);
          if (m) {
               m.deleted = true;
               m.deletedForEveryone = true;
               m.text = '⏱ Message expired';
               const conv = conversations.get(m.conversationId);
               if (conv) conv.participants.forEach(pid => io.to(`user_${pid}`).emit('message_deleted', { messageId: m.id, forEveryone: true }));
          }
          selfDestructTimers.delete(msg.id);
     }, delayMs);
     selfDestructTimers.set(msg.id, timer);
}

io.on('connection', (socket) => {
     console.log('Socket connected:', socket.id);

     socket.on('authenticate', ({ userId }) => {
          if (!userId || !users.has(userId)) return;
          userSockets.set(socket.id, userId);
          onlineUsers.set(userId, socket.id);
          socket.userId = userId;
          socket.join(`user_${userId}`);
          io.emit('user_status', { userId, online: true, lastSeen: new Date().toISOString() });
          console.log(`User ${userId} authenticated`);
     });

     // ── Send Message ─────────────────────────────────────────────────────────
     socket.on('send_message', (data) => {
          const { conversationId, receiverId, text, fileUrl, fileName, fileType, type = 'text', selfDestruct } = data;
          const senderId = socket.userId;
          if (!senderId) return;
          if (receiverId && isBlocked(receiverId, senderId)) return; // blocked
          const convId = conversationId || (receiverId ? ensureConversation(senderId, receiverId) : null);
          if (!convId) return;
          const msg = {
               id: uuidv4(), conversationId: convId, senderId,
               receiverId: receiverId || conversations.get(convId)?.participants.find(p => p !== senderId),
               text: text || '', fileUrl: fileUrl || null, fileName: fileName || null, fileType: fileType || null,
               type, timestamp: new Date().toISOString(), status: 'sent', reactions: {}, deleted: false,
               selfDestruct: selfDestruct || null,
          };
          messages.set(msg.id, msg);
          if (!convMessages.has(convId)) convMessages.set(convId, []);
          convMessages.get(convId).push(msg.id);
          [senderId, msg.receiverId].filter(Boolean).forEach(uid => {
               if (!userConvs.has(uid)) userConvs.set(uid, new Set());
               userConvs.get(uid).add(convId);
          });
          socket.emit('message_sent', msg);
          if (msg.receiverId) {
               const recvSock = onlineUsers.get(msg.receiverId);
               if (recvSock) {
                    io.to(`user_${msg.receiverId}`).emit('new_message', msg);
                    msg.status = 'delivered';
                    socket.emit('message_status', { messageId: msg.id, status: 'delivered' });
               }
          }
          // Schedule self-destruct
          if (selfDestruct && selfDestruct > 0) scheduleDestruct(msg, selfDestruct * 1000);
     });

     // ── Edit Message ──────────────────────────────────────────────────────────
     socket.on('edit_message', ({ messageId, text }) => {
          const userId = socket.userId;
          if (!userId) return;
          const msg = messages.get(messageId);
          if (!msg || msg.senderId !== userId || msg.deleted) return;
          msg.text = text.trim();
          msg.edited = true;
          msg.editedAt = new Date().toISOString();
          const conv = conversations.get(msg.conversationId);
          if (conv) conv.participants.forEach(pid => io.to(`user_${pid}`).emit('message_edited', { messageId, text: msg.text, editedAt: msg.editedAt }));
     });

     // ── Delete Message ────────────────────────────────────────────────────────
     socket.on('delete_message', ({ messageId, forEveryone }) => {
          const userId = socket.userId;
          if (!userId) return;
          const msg = messages.get(messageId);
          if (!msg) return;
          if (forEveryone) {
               if (msg.senderId !== userId) return;
               msg.deleted = true;
               msg.deletedForEveryone = true;
               msg.text = 'This message was deleted';
               const conv = conversations.get(msg.conversationId);
               if (conv) conv.participants.forEach(pid => io.to(`user_${pid}`).emit('message_deleted', { messageId, forEveryone: true }));
          } else {
               if (!msg.deletedFor) msg.deletedFor = [];
               if (!msg.deletedFor.includes(userId)) msg.deletedFor.push(userId);
               socket.emit('message_deleted', { messageId, forEveryone: false });
          }
     });

     // ── Pin Message ───────────────────────────────────────────────────────────
     socket.on('pin_message', ({ messageId, pin }) => {
          const userId = socket.userId;
          if (!userId) return;
          const msg = messages.get(messageId);
          if (!msg) return;
          const convId = msg.conversationId;
          let pins = pinnedMessages.get(convId) || [];
          if (pin) { if (!pins.includes(messageId)) pins.push(messageId); }
          else { pins = pins.filter(id => id !== messageId); }
          pinnedMessages.set(convId, pins);
          const conv = conversations.get(convId);
          if (conv) {
               const pinMsgs = pins.map(mid => messages.get(mid)).filter(Boolean);
               conv.participants.forEach(pid => io.to(`user_${pid}`).emit('pins_updated', { conversationId: convId, pinnedMessages: pinMsgs }));
          }
     });

     // ── Typing ────────────────────────────────────────────────────────────────
     socket.on('typing_start', ({ conversationId, receiverId }) => {
          const senderId = socket.userId; if (!senderId) return;
          const target = receiverId || conversations.get(conversationId)?.participants.find(p => p !== senderId);
          if (target) io.to(`user_${target}`).emit('typing_start', { userId: senderId, conversationId });
     });
     socket.on('typing_stop', ({ conversationId, receiverId }) => {
          const senderId = socket.userId; if (!senderId) return;
          const target = receiverId || conversations.get(conversationId)?.participants.find(p => p !== senderId);
          if (target) io.to(`user_${target}`).emit('typing_stop', { userId: senderId, conversationId });
     });

     // ── Read Receipts ─────────────────────────────────────────────────────────
     socket.on('mark_read', ({ conversationId }) => {
          const readerId = socket.userId; if (!readerId || !conversationId) return;
          const msgIds = convMessages.get(conversationId) || [];
          const conv = conversations.get(conversationId);
          const senderId = conv?.participants.find(p => p !== readerId);
          let changed = false;
          msgIds.forEach(mid => { const m = messages.get(mid); if (m && m.senderId !== readerId && m.status !== 'read') { m.status = 'read'; changed = true; } });
          if (changed && senderId) io.to(`user_${senderId}`).emit('messages_read', { conversationId, readerId });
     });

     // ── Emoji Reaction ────────────────────────────────────────────────────────
     socket.on('react_message', ({ messageId, emoji }) => {
          const userId = socket.userId; if (!userId || !messageId) return;
          const msg = messages.get(messageId); if (!msg) return;
          if (!msg.reactions) msg.reactions = {};
          if (msg.reactions[userId] === emoji) delete msg.reactions[userId];
          else msg.reactions[userId] = emoji;
          const conv = conversations.get(msg.conversationId);
          if (conv) conv.participants.forEach(pid => io.to(`user_${pid}`).emit('message_reaction', { messageId, reactions: msg.reactions }));
     });

     // ── Block / Unblock ───────────────────────────────────────────────────────
     socket.on('block_user', ({ targetId }) => {
          const userId = socket.userId; if (!userId) return;
          if (!blockedUsers.has(userId)) blockedUsers.set(userId, new Set());
          blockedUsers.get(userId).add(targetId);
          socket.emit('user_blocked', { targetId });
     });
     socket.on('unblock_user', ({ targetId }) => {
          const userId = socket.userId; if (!userId) return;
          blockedUsers.get(userId)?.delete(targetId);
          socket.emit('user_unblocked', { targetId });
     });

     // ── WebRTC ────────────────────────────────────────────────────────────────
     socket.on('call_user', ({ to, offer, callType }) => {
          const from = socket.userId; if (!from) return;
          if (isBlocked(to, from)) return;
          const caller = users.get(from);
          io.to(`user_${to}`).emit('incoming_call', { from, callerName: caller?.name || 'Unknown', callerAvatar: caller?.avatarUrl || null, offer, callType });
     });
     socket.on('call_answer', ({ to, answer }) => { io.to(`user_${to}`).emit('call_answered', { from: socket.userId, answer }); });
     socket.on('call_reject', ({ to }) => { io.to(`user_${to}`).emit('call_rejected', { from: socket.userId }); });
     socket.on('call_end', ({ to }) => { io.to(`user_${to}`).emit('call_ended', { from: socket.userId }); });
     socket.on('ice_candidate', ({ to, candidate }) => { io.to(`user_${to}`).emit('ice_candidate', { from: socket.userId, candidate }); });

     // ── Disconnect ────────────────────────────────────────────────────────────
     socket.on('disconnect', () => {
          const userId = userSockets.get(socket.id) || socket.userId;
          if (userId) {
               onlineUsers.delete(userId);
               lastSeen.set(userId, new Date().toISOString());
               io.emit('user_status', { userId, online: false, lastSeen: new Date().toISOString() });
          }
          userSockets.delete(socket.id);
          console.log('Socket disconnected:', socket.id);
     });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));
