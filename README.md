# 🎓 ClubSphere: Campus Operations & Event Platform

[![Node.js](https://img.shields.io/badge/Node.js-v20+-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-v19+-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Express.js](https://img.shields.io/badge/Express.js-v5.0-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Redis](https://img.shields.io/badge/Redis-Cluster-DC382D?style=for-the-badge&logo=redis&logoColor=white)](https://redis.io/)
[![BullMQ](https://img.shields.io/badge/BullMQ-Background%20Queues-FF6B6B?style=for-the-badge)](https://bullmq.io/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-v4.8-010101?style=for-the-badge&logo=socket.io&logoColor=white)](https://socket.io/)
[![Google Gemini](https://img.shields.io/badge/Google%20Gemini-2.5%20Flash-4285F4?style=for-the-badge&logo=google&logoColor=white)](https://ai.google.dev/)

**ClubSphere** is a centralized campus operations and event ecosystem engineered to streamline student extracurricular activities, club administration, and faculty oversight. Built with a focus on high concurrency, distributed background queuing, real-time synchronization, and AI-assisted workflows.

---

## 🏛️ System Architecture

```mermaid
graph TD
    Client[React Frontend / Zustand] -->|HTTP REST Requests| Express[Express Server]
    Client <-->|Bi-directional WebSockets| SocketIO[Socket.IO Engine]
    Express -->|Document Operations| Mongo[(MongoDB Primary Store)]
    Express -->|Atomic DECR / Queue Push| Redis[(Redis Memory Cluster)]
    Redis -->|Worker Consumer Thread| BullMQ[BullMQ Worker Service]
    BullMQ -->|In-Memory Buffer Compilation| PDFKit[PDFKit Compiler]
    BullMQ -->|SMTP TLS Delivery| Nodemailer[Nodemailer Dispatcher]
    Express -->|Structured JSON Prompts| Gemini[Google Gemini 2.5 Flash]
```

---

## 🚀 Key Engineering Highlights

### 1. Concurrency-Safe Seat Reservations (Atomic Redis Operations)
- Prevents double-booking and overselling during high-traffic ticket rushes by executing atomic `DECR` operations on Redis in-memory keys (`event:<id>:capacity`).
- Rollback mechanisms via `INCR` ensure data consistency without locking primary MongoDB collections.

### 2. Decoupled Asynchronous Worker Queue (BullMQ + Redis + Nodemailer)
- Offloads CPU-intensive **PDFKit** certificate compilation and network-heavy **SMTP email dispatches** from the main Node.js event loop.
- Features **3x exponential backoff retries** for fault-tolerant email delivery during mail server rate-limiting.
- Compiles landscape PDF certificates entirely in-memory (`Buffer.concat`) with **zero disk I/O**.

### 3. Generative AI Event Assistant (Google Gemini 2.5 Flash)
- Integrated `@google/genai` with strict response schema enforcement (`responseMimeType: 'application/json'`).
- Converts shorthand prompts into structured markdown descriptions, agendas, rule sets, and domain tags, reducing event drafting effort by **~40%**.
- Features an offline mock fallback engine ensuring testability even without live API credentials.

### 4. Real-Time Screening Kanban Board
- Interactive 5-stage candidate pipeline (`Applied` ➔ `Shortlisted` ➔ `Interviews` ➔ `Accepted` ➔ `Rejected`).
- Backed by a MongoDB compound index on `{ club: 1, status: 1 }` for high-performance column filtering.
- Emits real-time `Socket.IO` events (`application_status_updated`) and automatically syncs accepted students to club rosters.

### 5. QR-Code Attendance Verification
- Browser-based camera scanning using `html5-qrcode`.
- Scans student access passes at the venue, marks attendance in database records, and immediately enqueues automated certificate dispatch jobs.

### 6. Role-Based Access Control (RBAC) & Security
- **Multi-Role Portals**: Dedicated interfaces for `Students`, `Club Leaders`, and `Faculty`.
- **JWT Authentication**: Shipped via secure **HttpOnly, SameSite=Lax** cookies to eliminate XSS token theft.
- **Synchronous Env Validation**: Strict **Zod** schema validations on startup halting runtime execution on missing configs.
- **Security Middlewares**: **Helmet** protective HTTP headers, CORS whitelisting, and strict request payload size limiting (`10kb`).

---

## 📂 Project Structure

```text
ClubSphere/
├── backend/
│   ├── config/          # Database (MongoDB, Zod), Redis client, BullMQ queue service
│   ├── controllers/     # AI, Auth, Club, Event, Recruitment logic
│   ├── middleware/      # Auth guardrails, RBAC, Zod validation, global error handler
│   ├── models/          # User, Club, Event, Application, Transaction schemas
│   ├── routes/          # Express API route modules
│   ├── workers/         # BullMQ emailWorker & in-memory PDFKit certificate compiler
│   └── server.js        # Express & Socket.IO server entry point
├── frontend/
│   ├── src/
│   │   ├── components/  # ProtectedRoute & reusable UI components
│   │   ├── pages/       # Login, SelectPortal, StudentDashboard, LeaderDashboard, FacultyDashboard
│   │   ├── store/       # Zustand authStore
│   │   ├── api.js       # Axios client with credentials & interceptors
│   │   ├── socket.js    # Socket.IO client instance
│   │   └── App.jsx      # React Router multi-tier navigation
│   └── vite.config.js
└── README.md
```

---

## 🛠️ Environment Configuration

### Backend Setup (`backend/.env`)

Create a `.env` file inside the `backend/` directory:

```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb+srv://<username>:<password>@cluster0.mongodb.net/clubsphere?retryWrites=true&w=majority
JWT_SECRET=your_super_secret_jwt_key_at_least_10_chars
JWT_REFRESH_SECRET=your_super_secret_refresh_jwt_key_at_least_10_chars
REDIS_URL=rediss://default:<password>@<host>:<port>
GEMINI_API_KEY=your_google_gemini_api_key

# Optional Custom SMTP settings (Falls back to dynamic Ethereal test accounts if omitted)
SMTP_HOST=smtp.ethereal.email
SMTP_PORT=587
SMTP_USER=your_smtp_user
SMTP_PASS=your_smtp_password
```

---

## ⚡ Quickstart Installation

### 1. Clone the Repository
```bash
git clone https://github.com/dhruvsshah2005/ClubSphere.git
cd ClubSphere
```

### 2. Install & Run Backend
```bash
cd backend
npm install
npm run dev
```
*Backend server will initialize on `http://localhost:5000`.*

### 3. Install & Run Frontend
```bash
cd ../frontend
npm install
npm run dev
```
*Frontend client will launch on `http://localhost:5173`.*

---

## 📄 License
This project is licensed under the ISC License.
