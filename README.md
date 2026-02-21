# 💬 ChatWave — Real-Time Chat Application

A production-ready, WhatsApp-inspired real-time chat application built with React + TypeScript + Socket.IO.

## ✨ Features

| Feature | Status |
|---|---|
| Real-time messaging (Socket.IO) | ✅ |
| Message persistence (in-memory DB) | ✅ |
| Online / offline presence | ✅ |
| Last seen timestamps | ✅ |
| Typing indicators | ✅ |
| Read receipts (sent/delivered/read) | ✅ |
| Mobile number-based messaging | ✅ |
| Pending messages for unregistered numbers | ✅ |
| Audio & video calling (WebRTC) | ✅ |
| File sharing (images, video, docs, audio) | ✅ |
| Emoji picker (750+ emojis, no heavy libs) | ✅ |
| Emoji reactions on messages | ✅ |
| In-app notifications + sound | ✅ |
| Avatar upload | ✅ |
| Dark & Light theme | ✅ |
| Mobile responsive UI | ✅ |
| Image lightbox viewer | ✅ |
| Message delete | ✅ |
| Authentication (register/login) | ✅ |
| Show/hide password | ✅ |

## 🚀 Quick Start

### Option 1: Use the batch script (Windows)
Double-click `start.bat`

### Option 2: Manual start (2 terminals needed)

**Terminal 1 – Backend:**
```bash
cd server
node index.js
```

**Terminal 2 – Frontend:**
```bash
npm run dev
```

Then open: **http://localhost:5174**

## 🏗️ Architecture

```
real_time_chat/
├── server/
│   ├── index.js         # Express + Socket.IO backend
│   └── uploads/         # Uploaded files
├── src/
│   ├── components/
│   │   ├── AuthPage.tsx       # Login/Register
│   │   ├── ChatInput.tsx      # Message input + emoji + attachments
│   │   ├── ChatWindow.tsx     # Main chat view
│   │   ├── CallOverlay.tsx    # WebRTC audio/video calls
│   │   ├── MessageBubble.tsx  # Individual message rendering
│   │   ├── NewChatModal.tsx   # Phone-based new chat
│   │   ├── NotificationContainer.tsx
│   │   ├── ProfilePanel.tsx
│   │   └── Sidebar.tsx
│   ├── contexts/
│   │   ├── AuthContext.tsx
│   │   └── NotificationContext.tsx
│   ├── services/
│   │   ├── api.ts       # REST API client
│   │   └── socket.ts    # Socket.IO singleton
│   ├── types.ts
│   ├── App.tsx
│   ├── main.tsx
│   └── index.css
├── start.bat            # One-click Windows launcher
└── README.md
```

## Tech Stack

- **Frontend:** React 19 + TypeScript + Vite
- **Backend:** Node.js + Express + Socket.IO
- **Real-time:** Socket.IO WebSocket
- **Video/Audio:** WebRTC (native browser API)
- **File Upload:** Multer
- **HTTP Client:** Axios
- **Storage:** In-memory (no database required to run)

> **Note:** Uses in-memory storage — data resets on server restart. For production, add MongoDB/PostgreSQL + Redis.
