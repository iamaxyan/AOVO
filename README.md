# VibeMatch — Production-Ready Random Video & Text Chat MVP

VibeMatch is a modern, mobile-first 1-on-1 random video and text chat platform built with React, TypeScript, Tailwind CSS, Express, WebSockets, WebRTC, and Supabase.

---

## 🌟 Key Features

1. **Authentication & Onboarding**
   - Email/Password login and registration with validation
   - Anonymous "Continue as Guest" flow with automatic session creation
   - Google OAuth support (via Supabase)
   - Password reset workflow
   - Enforced 4-step onboarding: Display Name → 18+ Age Confirmation → Interest Tags → Community Guidelines

2. **Smart Matchmaking & Video Stage**
   - WebRTC peer-to-peer audio & video calling
   - DataChannel real-time text chat with message timestamps & unread badges
   - Preference matching (Language & Interests) with graceful FIFO fallback
   - Camera flip, mute audio, video disable, and full-screen controls
   - In-memory & database block list enforcement (prevents rematching)

3. **Safety & Moderation**
   - Categorized reporting system (`nudity_sexual`, `harassment`, `hate_speech`, `scam_spam`, `underage`, `other`)
   - Instant partner blocking and skip
   - Rate limiting on API routes and WebSocket events
   - Clear community guidelines, safety tips, and transparency disclosures

4. **Modern UI/UX**
   - Sleek dark theme with refined indigo-violet gradient accents
   - Responsive, mobile-first layout with bottom-anchored control bar
   - Dedicated Settings, Safety, Terms of Service, and Privacy Policy pages

---

## 🏗️ Architecture

```
Client (React + Vite + Tailwind) ──WebSocket──┐                      ┌──WebSocket── Client (React + Vite + Tailwind)
  ├── Supabase Auth & Profiles               │     Node Server      │     ├── Supabase Auth & Profiles
  └── WebRTC Peer Connection                 ├─ Static /dist files  │     └── WebRTC Peer Connection
                                             ├─ Matchmaking Queue   │
                                             ├─ Ice Config / APIs   │
                                             └─ Signaling Relay ────┘
       └────────────── WebRTC Direct P2P Media Stream (A ↔ B) ──────────────┘
```

---

## 🚀 Getting Started

### Prerequisites
- **Node.js 18+**
- (Optional but recommended) A free [Supabase](https://supabase.com) project

### 1. Clone & Configure Environment
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

Fill in your Supabase project credentials in `.env`:
```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
PORT=3000
```

### 2. Set Up Supabase Database
Run the SQL migration in `supabase/schema.sql` in your Supabase SQL Editor:
- Creates `profiles`, `reports`, and `blocks` tables
- Configures Row Level Security (RLS) policies
- Configures automatic profile creation trigger on user signup

### 3. Install & Build
```bash
npm install
npm run build
```

### 4. Run the Server
```bash
npm start
```
Open **http://localhost:3000** in your browser.

---

## 🚢 Deploying with Docker + PostgreSQL (VPS)

1. Copy `.env.example` to `.env` and set a strong `POSTGRES_PASSWORD` (and optional `TURN_*` credentials):
   ```bash
   cp .env.example .env
   ```
2. Start PostgreSQL + AOVO server in Docker:
   ```bash
   docker compose up -d --build
   ```
3. Verify containers and health:
   ```bash
   docker compose ps
   curl http://localhost:3000/healthz
   ```

---

## 🚢 Deploying to Render

This project includes a ready-to-deploy [`render.yaml`](file:///c:/Users/aryan/OneDrive/Documents/Aovo/render.yaml) blueprint:

1. Push your repository to GitHub.
2. In [Render](https://render.com), create a new **Web Service** or **Blueprint** from your repository.
3. Configure the environment variables in Render:
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL` (optional, for strict NATs)
4. Render will run `npm install && npm run build` and launch with `npm start`.
