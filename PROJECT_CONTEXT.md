# 🏛️ ClubSphere: Comprehensive System Architecture & Technical Context Specification

> **System Overview**: This document is an exhaustive, technical blueprint of the **ClubSphere** platform (formerly ClubOS). It contains the complete architectural specification, database models, business logic flows, concurrency mechanisms, background worker pipelines, AI schema integrations, security configurations, and API interfaces. 

---

## 1. System Vision & Stakeholder Personas

**ClubSphere** is a centralized campus operations and event ecosystem built on a modern distributed architecture. The platform unifies three distinct stakeholder personas under a strict Role-Based Access Control (RBAC) model:

1. **Student Persona**:
   - Discovers live campus events with real-time seat counts.
   - Books free and paid event passes backed by an atomic concurrency-safe reservation engine.
   - Applies to club recruitment drives by answering dynamic, club-specific questionnaires.
   - Scans QR codes at campus venues using an in-browser camera scanner to mark verified attendance.
   - Receives digitally generated PDF certificates sent to their email in the background.
2. **Club Executive / Leader Persona**:
   - Uses an integrated Google Gemini 2.5 Flash coprocessor to draft event marketing descriptions, chronological agendas, and rule guidelines from short prompts.
   - Submits event proposals with budget requests for faculty review.
   - Configures club recruitment drives with custom form fields (text, textarea, portfolio URLs).
   - Manages candidate applications across a real-time, 5-stage Screening Kanban Board (`Applied` ➔ `Shortlisted` ➔ `Interviews` ➔ `Accepted` ➔ `Rejected`).
   - Schedules interviews with date, location, and notes; accepted candidates are automatically enrolled into the club roster.
3. **Faculty Oversight Persona**:
   - Provisions new campus clubs and assigns leader privileges to designated student emails.
   - Monitors campus-wide club budget allocations (standard initial budget: ₹50,000).
   - Reviews pending event proposals; approves or rejects them with mandatory budget deficit checks against remaining club funds.
   - Tracks live event metrics, total tickets sold, and venue attendance headcounts in real-time.

---

## 2. Directory Structure & File Map

```text
ClubSphere/
├── backend/
│   ├── config/
│   │   ├── db.js                 # MongoDB connection & synchronous Zod process.env validation
│   │   ├── redisClient.js        # ioredis client with TLS, keep-alive heartbeats, and silent reconnection
│   │   └── queueService.js       # BullMQ 'notificationQueue' instance and job dispatch helper functions
│   ├── controllers/
│   │   ├── aiController.js       # Gemini 2.5 Flash event generation with structured JSON schema & offline fallback
│   │   ├── authController.js     # Signup, login, logout, and session check (JWT in HttpOnly cookies)
│   │   ├── clubController.js     # Club provisioning, profile retrieval, and recruitment settings configuration
│   │   ├── eventController.js    # Event proposals, faculty approvals, seat bookings, QR check-in & certificates
│   │   ├── paymentController.js  # Redis atomic seat reservation (DECR/INCR) and ticket allocation
│   │   └── recruitmentController.js # Drive applications, Kanban applicant queries, and roster enrollment
│   ├── middleware/
│   │   ├── authMiddleware.js     # 'protect' (JWT extraction/verification) & 'restrictTo' (RBAC role gate)
│   │   ├── authValidation.js     # Zod schemas for signup and login payloads
│   │   ├── errorHandler.js       # Custom AppError class, catchAsync wrapper, and centralized error middleware
│   │   └── validateMiddleware.js # Generic Zod request body validation middleware
│   ├── models/
│   │   ├── Application.js        # Recruitment submissions, candidate stages, and { club: 1, status: 1 } compound index
│   │   ├── Club.js               # Club metadata, leader reference, budget metrics, and category index
│   │   ├── Event.js              # Event details, status lifecycle, capacity, attendees array, and { status: 1, date: 1 } index
│   │   ├── Transaction.js        # Transaction records for event registrations
│   │   └── User.js               # User accounts, bcrypt password hashing pre-save hook, and roles enum
│   ├── routes/
│   │   ├── aiRoutes.js           # /api/v1/ai routes
│   │   ├── authRoutes.js         # /api/v1/auth routes
│   │   ├── clubRoutes.js         # /api/v1/clubs routes
│   │   ├── eventRoutes.js        # /api/v1/events routes
│   │   ├── paymentRoutes.js      # /api/v1/payments routes
│   │   └── recruitmentRoutes.js  # /api/v1/recruitment routes
│   ├── workers/
│   │   └── emailWorker.js        # BullMQ worker process: in-memory PDFKit compiler & Nodemailer SMTP dispatcher
│   ├── package.json              # Backend dependencies (Express v5, BullMQ, Mongoose, ioredis, @google/genai, PDFKit)
│   └── server.js                 # Express server initialization, Helmet, CORS, Socket.IO binding & worker startup
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   └── ProtectedRoute.jsx # Client-side route protection with intelligent role-based redirection
│   │   ├── pages/
│   │   │   ├── FacultyDashboard.jsx # Club provisioning, proposal review, budget deductions, and audit metrics
│   │   │   ├── LeaderDashboard.jsx  # AI event generator, proposal submission, and 5-stage Screening Kanban Board
│   │   │   ├── Login.jsx            # Dual login/signup interface with role selector and interest tags
│   │   │   ├── SelectPortal.jsx     # Dual-node gateway for users holding executive privileges
│   │   │   └── StudentDashboard.jsx # Event explorer, ticket passes, recruitment forms, and HTML5 QR scanner
│   │   ├── store/
│   │   │   └── authStore.js         # Zustand global authentication state with session persistence via /auth/me
│   │   ├── api.js                   # Axios client instance configured with baseURL and withCredentials: true
│   │   ├── App.jsx                  # React Router v7 routing declarations and AuthGate auto-redirects
│   │   ├── index.css                # Tailwind CSS v4 styling rules
│   │   ├── main.jsx                 # React root renderer
│   │   └── socket.js                # Socket.IO client instance with manual connection lifecycle
│   ├── package.json                 # Frontend dependencies (React 19, Vite, Tailwind v4, Zustand, html5-qrcode)
│   └── vite.config.js               # Vite bundler configuration with @tailwindcss/vite plugin
├── PROJECT_CONTEXT.md               # Master technical specification document
└── README.md                        # Repository overview and setup guide
```

---

## 3. Database Schemas & Data Layer (`backend/models/`)

### 1. `User` Model (`backend/models/User.js`)
* **Collection**: `users`
* **Schema Definition**:
  ```javascript
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, minlength: 8, select: false },
    role: { type: String, enum: ['student', 'club_leader', 'faculty'], default: 'student' },
    interests: [{ type: String }],
    skills: [{ type: String }],
    joinedClubs: [{
      clubId: { type: mongoose.Schema.Types.ObjectId, ref: 'Club' },
      joinedAt: { type: Date, default: Date.now }
    }]
  }
  ```
* **Security & Methods**:
  * `pre('save')` hook: Checks `this.isModified('password')`. If true, hashes plaintext password with `bcrypt.hash(this.password, 12)`.
  * `correctPassword(candidatePassword, userPassword)`: Compares candidate plaintext password against bcrypt hash using `bcrypt.compare()`.
  * `select: false` on `password`: Ensures password hashes are never returned in MongoDB query results unless explicitly requested via `.select('+password')`.

### 2. `Club` Model (`backend/models/Club.js`)
* **Collection**: `clubs`
* **Schema Definition**:
  ```javascript
  {
    name: { type: String, required: true, unique: true, trim: true },
    description: { type: String, required: true },
    category: { type: String, required: true }, // e.g., Technical, Cultural, Sports
    logo: { type: String, default: 'default-club.png' },
    leader: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    budget: {
      allocated: { type: Number, default: 50000 },
      spent: { type: Number, default: 0 }
    },
    recruitmentActive: { type: Boolean, default: false },
    recruitmentFormFields: [{
      label: String,
      fieldType: { type: String, enum: ['text', 'textarea', 'url'] },
      required: Boolean
    }]
  }
  ```
* **Indexes**:
  * `clubSchema.index({ category: 1 })`: Accelerates filtering clubs by category on the student dashboard.

### 3. `Event` Model (`backend/models/Event.js`)
* **Collection**: `events`
* **Schema Definition**:
  ```javascript
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    club: { type: mongoose.Schema.Types.ObjectId, ref: 'Club', required: true },
    status: {
      type: String,
      enum: ['DRAFT', 'PENDING_APPROVAL', 'LIVE', 'COMPLETED', 'REJECTED'],
      default: 'DRAFT'
    },
    venue: { type: String, required: true },
    date: { type: Date, required: true },
    budgetRequested: { type: Number, default: 0 },
    ticketPrice: { type: Number, default: 0 },
    maxCapacity: { type: Number, required: true },
    ticketsSold: { type: Number, default: 0 },
    attendees: { type: [String], default: [], select: true },
    attendedStudents: { type: [String], default: [] },
    tags: [{ type: String }]
  }
  ```
* **Indexes**:
  * `eventSchema.index({ status: 1, date: 1 })`: Optimizes queries fetching active live events sorted by upcoming calendar dates.

### 4. `Application` Model (`backend/models/Application.js`)
* **Collection**: `applications`
* **Schema Definition**:
  ```javascript
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    club: { type: mongoose.Schema.Types.ObjectId, ref: 'Club', required: true },
    status: {
      type: String,
      enum: ['APPLIED', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'ACCEPTED', 'REJECTED'],
      default: 'APPLIED'
    },
    answers: [{
      label: String,
      value: String
    }],
    interviewDetails: {
      date: Date,
      location: String,
      notes: String
    }
  }
  ```
* **Indexes**:
  * `applicationSchema.index({ club: 1, status: 1 })`: **Compound index** specifically constructed for high-performance column filtering across the 5-stage Screening Kanban Board.

---

## 4. Core System Subsystems & Implementation Logic

### Subsystem A: Concurrency-Safe Atomic Seat Reservations (`backend/controllers/paymentController.js`)
1. **The Concurrency Problem**: When multiple concurrent requests attempt to reserve the last available seats for a popular event, standard read-modify-write patterns (`if (ticketsSold < maxCapacity) { ticketsSold++ }`) cause race conditions, resulting in overselling.
2. **The Redis Solution**:
   - Redis key format: `event:${eventId}:capacity`.
   - **Cache Seeding**: If the key is null in Redis, the server computes `remaining = event.maxCapacity - event.ticketsSold` and sets it in Redis (`redis.set(redisKey, remaining)`).
   - **Atomic Decrement**: The server executes `const remainingTickets = await redis.decr(redisKey)`.
   - **Rollback Condition**: If `remainingTickets < 0`, capacity is fully exhausted. The server immediately runs `await redis.incr(redisKey)` (atomic rollback) and returns HTTP 400 (`Ticket inventory completely exhausted! Sold out.`).
   - **Commit Condition**: If `remainingTickets >= 0`, capacity is guaranteed. The server commits the reservation to MongoDB via `$inc: { ticketsSold: 1 }` and `$addToSet: { attendees: req.user.name }`.
   - **Real-Time Broadcast**: Emits a `ticket_purchased` event via Socket.IO with updated remaining counts.

---

### Subsystem B: Asynchronous Queue & Background Worker Pipeline (`backend/config/queueService.js` & `backend/workers/emailWorker.js`)
1. **The Event Loop Latency Problem**: Generating multi-page vector certificates using `PDFKit` and performing SMTP network TLS handshakes takes 1.5–3+ seconds. Running this synchronously in an Express request handler blocks the single-threaded Node.js event loop.
2. **BullMQ Architecture**:
   - **Queue**: A centralized BullMQ queue named `notificationQueue` backed by Redis streams.
   - **Job Dispatching**:
     - `enqueueNotification(email, subject, body)`: Enqueues a `sendEmailJob`.
     - `enqueueCertificate(email, studentName, eventTitle, clubName, eventId)`: Enqueues a `generateCertificateJob`.
   - **Retry & Backoff Configuration**:
     ```javascript
     {
       attempts: 3,
       backoff: {
         type: 'exponential',
         delay: 5000 // Retries at 5s, 10s, 20s
       }
     }
     ```
3. **In-Memory PDFKit Compilation (Zero Disk I/O)**:
   - `generateCertificateBuffer()` creates a new `PDFDocument` (landscape, A4 size).
   - Draws dual golden (`#d97706`) and slate (`#1e293b`) vector borders, university headers, student recipient names, event titles, verification dates, and unique certificate UIDs (`CERT-<id>-<hash>`).
   - Collects binary chunks in memory (`doc.on('data', buffers.push)`) and resolves `Buffer.concat(buffers)`.
   - Attaches the raw buffer directly into Nodemailer (`attachments: [{ filename: '...', content: pdfBuffer, contentType: 'application/pdf' }]`).
4. **SMTP Transporter Fallback**:
   - Configures production SMTP credentials (`process.env.SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`).
   - In development environments, automatically provisions a dynamic **Ethereal test account** (`nodemailer.createTestAccount()`) with preview URLs. If offline, falls back to a console logger transporter.

---

### Subsystem C: Generative AI Event Coprocessor (`backend/controllers/aiController.js`)
1. **Model & SDK**: Google Gemini 2.5 Flash using the official `@google/genai` SDK (`GoogleGenAI`).
2. **Deterministic Schema Enforcement**:
   - Sets `responseMimeType: 'application/json'`.
   - Configures `responseSchema` at the model execution layer:
     ```javascript
     responseSchema: {
       type: 'OBJECT',
       properties: {
         description: { type: 'STRING', description: 'Engaging markdown marketing overview.' },
         agenda: { type: 'STRING', description: 'Chronological timeline sequence markdown table.' },
         rules: { type: 'ARRAY', items: { type: 'STRING' }, description: 'Rules and submission guidelines.' },
         suggestedTags: { type: 'ARRAY', items: { type: 'STRING' }, description: '4 lowercase technical domain keywords.' }
       },
       required: ['description', 'agenda', 'rules', 'suggestedTags']
     }
     ```
3. **Offline Mock Fallback Engine**:
   - If `GEMINI_API_KEY` is not provided or API limits are reached, the controller executes a local heuristic generator parsing the prompt string, assembling formatted markdown overviews, agenda tables, rules, and tags to guarantee zero crashes during offline development.

---

### Subsystem D: Recruitment Pipeline & 5-Stage Screening Kanban Board (`backend/controllers/recruitmentController.js`)
1. **Student Application**:
   - Verifies `club.recruitmentActive === true`.
   - Checks for existing applications from the student (`Application.findOne({ student, club })`) to prevent duplicate submissions.
   - Creates an `Application` record and emits `application_submitted` over WebSockets.
2. **Leader Kanban Board Management**:
   - Fetches candidates using the compound index `{ club: club._id }`.
   - Stages: `APPLIED` ➔ `SHORTLISTED` ➔ `INTERVIEW_SCHEDULED` ➔ `ACCEPTED` ➔ `REJECTED`.
   - Advancing to `INTERVIEW_SCHEDULED` attaches interview `date`, `location`, and `notes`.
   - **Automated Roster Interlock**: When status is updated to `ACCEPTED`, the backend automatically executes:
     ```javascript
     await User.findByIdAndUpdate(application.student, {
       $addToSet: { joinedClubs: { clubId: application.club._id } }
     });
     ```
   - Emits `application_status_updated` over WebSockets to synchronize the student's dashboard in real-time.

---

### Subsystem E: QR-Code Attendance Verification Pipeline (`frontend/src/pages/StudentDashboard.jsx` & `backend/controllers/eventController.js`)
1. **Client Scanner**: `Html5QrcodeScanner` runs in the browser, capturing camera frames at 10 FPS with a $250 \times 250\text{px}$ target box.
2. **Check-In Request**: Scans QR format `EVENT:<eventId>` and calls `POST /api/v1/events/:eventId/attend`.
3. **Verification Logic**:
   - Checks `event.attendees.includes(studentName)` (ensures the user actually registered).
   - Checks `event.attendedStudents.includes(studentName)` (prevents duplicate attendance marking).
   - Pushes student to `event.attendedStudents` and saves.
4. **Certificate Trigger**: Calls `enqueueCertificate()` in BullMQ, which generates the verified PDF and emails it to the student.
5. **Real-Time Broadcast**: Emits `attendance_marked` via Socket.IO to increment live attendance counters on faculty and leader dashboards.

---

### Subsystem F: Faculty Budget Governance & Club Provisioning (`backend/controllers/eventController.js` & `backend/controllers/clubController.js`)
1. **Club Provisioning**:
   - Faculty calls `POST /api/v1/clubs` with `name`, `category`, `description`, and `leaderEmail`.
   - Finds designated user by email and elevates their role: `leaderUser.role = 'club_leader'`.
   - Creates a `Club` with an initial allocated budget of ₹50,000 (`budget: { allocated: 50000, spent: 0 }`).
2. **Event Budget Review**:
   - Faculty reviews pending proposals on `/api/v1/events/review/:eventId`.
   - When approving (`action === 'APPROVE'`):
     - Calculates: `remainingBudget = club.budget.allocated - club.budget.spent`.
     - Deficit Check: If `event.budgetRequested > remainingBudget`, immediately returns HTTP 400 (`Budget Deficit! Club has only ₹... remaining`).
     - Atomic Deduction: Executes `Club.findByIdAndUpdate(club._id, { $inc: { "budget.spent": event.budgetRequested } })`.
     - Transitions event status to `LIVE` and notifies the club leader via BullMQ email and Socket.IO.

---

## 5. Security & Reliability Architecture

1. **HttpOnly Cookie Authentication**:
   - Session tokens are signed JWTs containing `{ id: user._id, role: user.role }` with a 24-hour expiration.
   - Sent to the browser via `res.cookie('jwt', token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' })`.
   - Inaccessible to client-side scripts (`document.cookie`), mitigating Cross-Site Scripting (XSS) token exfiltration.
2. **Synchronous Runtime Boot Validation (`backend/config/db.js`)**:
   - Uses **Zod** to validate all required environment variables (`PORT`, `NODE_ENV`, `MONGO_URI`, `JWT_SECRET`, `REDIS_URL`, `GEMINI_API_KEY`) on startup.
   - If any configuration is missing or malformed, the process immediately logs the error schema and terminates (`process.exit(1)`), preventing silent runtime crashes.
3. **Role-Based Access Control Gatekeeper (`backend/middleware/authMiddleware.js`)**:
   - `protect`: Extracts JWT from cookies or `Authorization: Bearer <token>` headers, verifies signature, verifies user existence in MongoDB, and attaches user record to `req.user`.
   - `restrictTo(...roles)`: Verifies `req.user.role` against authorized role parameters, returning HTTP 403 (`Forbidden`) on mismatch.
4. **Centralized Error Handling Architecture (`backend/middleware/errorHandler.js`)**:
   - `AppError` class extends native `Error`, stamping `isOperational: true` and capturing stack traces.
   - `catchAsync(fn)`: Wraps asynchronous Express controller functions, forwarding uncaught promise rejections to `next(err)` and eliminating repetitive `try/catch` boilerplate.
   - `globalErrorHandler`: Formats responses based on environment. In production, hides internal stack traces while surfacing operational client errors safely.
5. **Defensive Headers & Payload Throttling**:
   - `helmet()` automatically injects protective HTTP headers.
   - `express.json({ limit: '10kb' })` throttles JSON body sizes to protect against Denial-of-Service buffer flooding attacks.

---

## 6. Complete API Endpoint Catalog

| Endpoint URI | HTTP Method | Auth Role | Description |
| :--- | :---: | :---: | :--- |
| `/api/v1/auth/signup` | `POST` | Public | Registers a new user account and sets HttpOnly JWT cookie. |
| `/api/v1/auth/login` | `POST` | Public | Authenticates credentials and issues session cookie. |
| `/api/v1/auth/logout` | `GET` | Public | Clears the session cookie. |
| `/api/v1/auth/me` | `GET` | Authenticated | Returns the authenticated user profile. |
| `/api/v1/clubs` | `GET` | Public | Returns all active campus clubs. |
| `/api/v1/clubs/open-drives` | `GET` | Public | Returns only clubs with active recruitment drives. |
| `/api/v1/clubs/my-club` | `GET` | `club_leader` | Returns the club profile managed by the authenticated leader. |
| `/api/v1/clubs` | `POST` | `faculty` | Provisions a new campus club and elevates leader privileges. |
| `/api/v1/clubs/recruitment` | `PATCH` | `club_leader` | Toggles recruitment status and updates custom form fields. |
| `/api/v1/events/live` | `GET` | Public | Returns all active live events sorted by upcoming date. |
| `/api/v1/events/my-proposals` | `GET` | `club_leader` | Returns event proposals created by the leader's club. |
| `/api/v1/events/propose` | `POST` | `club_leader` | Submits a new event proposal for faculty approval. |
| `/api/v1/events/register/:eventId` | `POST` | `student`, `club_leader` | Registers student for a free event pass. |
| `/api/v1/events/review/:eventId` | `PATCH` | `faculty` | Approves (with budget deduction) or rejects an event proposal. |
| `/api/v1/events/my-club-wallet` | `GET` | `club_leader` | Returns budget allocation and spending metrics for the leader's club. |
| `/api/v1/events/:eventId/attend` | `POST` | `student`, `club_leader` | Verifies QR check-in and enqueues in-memory PDF certificate generation. |
| `/api/v1/events/:eventId/claim-certificate` | `GET` | `student`, `club_leader` | Validates scheduled event date and returns certificate metadata. |
| `/api/v1/payments/checkout` | `POST` | `student`, `club_leader` | Executes atomic Redis DECR seat reservation for paid passes. |
| `/api/v1/recruitment/apply` | `POST` | `student`, `club_leader` | Submits dynamic questionnaire responses to an open recruitment drive. |
| `/api/v1/recruitment/my-applications` | `GET` | `student`, `club_leader` | Returns the student's submitted application history and statuses. |
| `/api/v1/recruitment/applicants` | `GET` | `club_leader` | Returns all candidate applications for the leader's club. |
| `/api/v1/recruitment/review/:applicationId` | `PATCH` | `club_leader` | Updates applicant status across the 5-stage Kanban board. |
| `/api/v1/ai/generate-event` | `POST` | `club_leader` | Calls Gemini 2.5 Flash to generate structured markdown event details. |

---

## 7. Frontend State Management & Routing Architecture

1. **State Store (`frontend/src/store/authStore.js`)**:
   - Built using **Zustand** (`create`).
   - State properties: `user`, `isAuthenticated`, `isLoading`, `error`.
   - Actions: `login(email, password)`, `signup(name, email, password, role)`, `logout()`, `checkSession()`.
   - `checkSession()` queries `GET /api/v1/auth/me` on initial app render to rehydrate user authentication state across page refreshes.
2. **Axios Client (`frontend/src/api.js`)**:
   - `baseURL: 'http://localhost:5000/api/v1'`.
   - `withCredentials: true` enables cross-origin cookie transmission.
   - Outbound interceptor appends `Authorization: Bearer <token>` fallback if a token is present in LocalStorage.
3. **Route Guarding (`frontend/src/components/ProtectedRoute.jsx`)**:
   - Intercepts unauthorized navigation. If `isLoading` is true, displays an animated loading spinner while session check is in flight.
   - If not authenticated, redirects to `/login`.
   - If authenticated user role is not within `allowedRoles`, intelligently redirects to the user's authorized home dashboard (`/dashboard`, `/leader-dashboard`, or `/faculty-dashboard`) rather than showing an unauthorized error.
4. **WebSocket Integration (`frontend/src/socket.js`)**:
   - `io('http://localhost:5000', { autoConnect: false, withCredentials: true })`.
   - Subscribes to events: `ticket_purchased`, `event_reviewed`, `event_proposed`, `application_submitted`, `application_status_updated`, and `attendance_marked`.
