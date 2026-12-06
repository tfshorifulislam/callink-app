# Callink Native Mobile Migration Plan (Expo + React Native + TypeScript)

## Architecture Audit Summary
- **Backend (`callink-server`)**: Express 5 + PostgreSQL + Socket.IO + LiveKit. Already supports `Authorization: Bearer <jwt>` in both `auth.middleware.ts` and `csrf.middleware.ts`, and `GET /api/auth/socket-token` for Socket.IO auth.
- **Web (`message-webapp`)**: Next.js 16 + React 19 + Tailwind v4 (`#bfd535` lime brand, `#273a48` deep slate, `#f8fafc` light canvas, `#17232c` dark canvas, `#efeae2` / `#111b22` chat wallpaper). Left completely untouched.

## Phased Rollout
1. **Phase 1 — Foundation & Authentication (Current):**
   - Expo + TypeScript (`expo-router`, `expo-secure-store`, `expo-web-browser`, `react-native-safe-area-context`, `react-native-svg`).
   - Exact light/dark Callink design tokens, native `CallinkMark`/`CallinkWordmark`/`GoogleIcon` SVGs.
   - Secure Bearer token persistence (`SecureStore`), API client, Google OAuth deep-link flow (`callink://auth/callback`), session verification (`/api/auth/me`), and logout.
2. **Phase 2 — Conversations List, Search & Profile Settings:**
   - Native conversation list (`FlatList`) with pinned/muted badges, unread counts, message requests tab, user search modal, group creation, and profile/theme/sound settings.
3. **Phase 3 — Real-Time Chat, Voice Messaging & Blocking:**
   - Socket.IO client with reconnect catch-up sync, `KeyboardAvoidingView` + safe-area native composer, message bubbles, reply/edit/delete, message request accept/reject, block/unblock, and native `expo-av` / `expo-audio` voice recording & playback.
4. **Phase 4 — Native Audio & Video Calling + Push Notifications:**
   - Native WebRTC (`react-native-webrtc` + LiveKit React Native SDK via Expo Dev Client) for 1:1 and group calls, native ringtones/call UI, and Expo Push Notifications.
