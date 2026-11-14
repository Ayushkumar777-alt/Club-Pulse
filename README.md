# ClubPulse – Smart Club Contribution & Transparency Platform
### Project P18: Ghost Members and Burnout Leads (Module 1 – Club & Recruitment)

> **Live Demo & Test Suite**: Fully implemented full-stack Next.js web application addressing student organization fatigue, overloaded leaders, inactive members ("ghost members"), and unverified recruitment promises.

---

## 🌟 Executive Summary & Problem Solved

College clubs suffer from a structural imbalance:
1. **The 90/10 Burnout Trap**: A small core of 1–2 student leaders carry 80–90% of all club responsibilities, leading to academic fatigue, delayed deliverables, and leadership churn.
2. **Ghost Members**: Many registered students drift into inactivity due to academic pressures (midterms, capstones) or poorly scoped tasks. Without a supportive leave policy, they are left disengaged or unfairly judged.
3. **Recruitment Promise Fatigue**: Clubs promise hands-on workshops, mentorship, and networking during recruitment drives, but members have no way to verify whether past promises were actually delivered.

**ClubPulse** solves this through **fair workload calibration, supportive non-punitive interventions, 1-click task delegation, and Dean-audited public activity evidence**.

---

## 🚀 Core Features & Workflows

### A. Club Discovery & Recruitment
- **Searchable Directory**: Browse campus organizations by category (**Technical**, **Entrepreneurship**, **Media & Design**, **Social Impact**).
- **Verified Profiles**: Club profiles show planned deliverables side-by-side with **verified proofs** (attendee logs, photo evidence, GitHub repos).
- **Time-Calibrated Applications**: Students submit applications declaring realistic weekly hours (1h micro-contributor, 4h member, 10h core) so clubs don't overload them.
- **Application Tracking**: Real-time status tracking (`pending`, `under_review`, `accepted`, `rejected`) with reviewer notes.

### B. Member Contribution Tracking
- **Multi-Dimensional Index**: Evaluates members fairly across attendance consistency, task completion on time, and project initiatives—avoiding raw attendance bias.
- **Task Lifecycle**: Tasks carry priority (`urgent`, `high`, `medium`), category, estimated hours, and due dates.
- **1-Click Completion**: Members mark tasks complete, automatically updating their contribution points and club activity history.

### C. Ghost Member Detection & Supportive Intervention
- **Explainable Inactivity Algorithm**: Explains *why* a member is flagged (e.g., *"No logged activity for 41 days. Missed last 4 general meetings with 0 claimed semester tasks"*).
- **Zero Public Shaming**: Interventions are supportive. Leaders send friendly check-in inquiries rather than public callouts.
- **Supportive Academic Break (Leave of Absence)**: Students facing exam crunches or personal issues can request temporary breaks with return dates. **While on leave, the member is protected and NOT labeled as a ghost member.**

### D. Leadership Burnout Prevention
- **Workload Concentration Warning**: Automatically flags when >60% of club work is concentrated on 1–2 leaders or when an individual's load exceeds 16+ hours/week.
- **Visual Workload Heatmap**: Interactive **Recharts** bar chart showing weekly hours and pending tasks per coordinator.
- **AI-Powered 1-Click Delegation**: Recommends underutilized active peers (e.g., recommending Maya Lin with 4h load) and allows presidents to rebalance responsibilities in 1 click.

### E. Club Transparency & Trust Score
- **Trust Score Formula (0–100)**:
  - **45%** Stated Recruitment Promises Delivered
  - **35%** Evidence Verified by Dean Office
  - **20%** Active Member Retention Rate
- **Accreditation Tiers**: **Tier 1 Gold** (≥85%), **Tier 2 Silver** (70–84%), **Tier 3 Bronze** (50–69%), or **Under Review**.
- **Evidence Vault**: Organizers upload event reports, photos, and attendance logs. Unverified submissions remain pending until authenticated by University Administrators.

### F. Multi-Role In-App Experience
- **Interactive Persona Switcher** in the top navigation bar allows testers to toggle between all 3 personas instantly:
  - 🎓 **Alex Rivera (Student)**: Browse clubs, apply, complete tasks, request academic break.
  - ⚡ **Sarah Chen (ACM President / Leader)**: Overloaded lead—burnout alert, 1-click delegation, ghost member intervention, application review.
  - 🏛️ **Prof. Marcus Vance (Dean / Admin)**: Review audit queue, approve or dispute evidence with reasons, recalculate club trust scores.

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| **Framework** | Next.js 16 (App Router with Turbopack) & React 19 |
| **Language** | TypeScript |
| **Styling** | Tailwind CSS v4 with glassmorphism, responsive SaaS layout |
| **Charts** | Recharts (Responsive Workload & Allocation visualizers) |
| **Icons** | Lucide React |
| **Database & ODM** | MongoDB with Mongoose + Hybrid zero-setup local persistent store |
| **Validation** | Zod & TypeScript type schemas |
| **Testing** | Node.js Automated Workflow Test Suite (`npm test`) |

---

## 📦 Project Structure

```
Ghost Member/
├── .data/
│   └── clubpulse_store.json    # Local JSON persistence store (seeded & reactive)
├── scripts/
│   └── test-workflows.mjs      # Automated unit & algorithmic test suite
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── applications/   # GET, POST, PATCH (review)
│   │   │   ├── clubs/          # GET /clubs & GET /clubs/[id]
│   │   │   ├── evidence/       # GET, POST, PATCH (admin verify/dispute)
│   │   │   ├── members/        # GET, PATCH (friendly reminder)
│   │   │   │   └── break-request/ # POST supportive leave of absence
│   │   │   ├── notifications/  # GET, PATCH notifications
│   │   │   ├── seed/           # POST database reset
│   │   │   └── tasks/          # GET, POST, PATCH, POST delegate
│   │   ├── clubs/
│   │   │   ├── page.tsx        # Searchable Club Discovery Directory
│   │   │   └── [id]/page.tsx   # Verified Club Profile & Evidence Vault
│   │   ├── dashboard/
│   │   │   ├── admin/page.tsx  # Dean Office Audit Console
│   │   │   ├── leader/page.tsx # Leader Burnout & Ghost Member Dashboard
│   │   │   └── student/page.tsx# Student Member Hub & Tasks
│   │   ├── transparency/       # Public Trust Score League & Evidence Feed
│   │   ├── globals.css         # Modern SaaS tokens & animations
│   │   ├── layout.tsx          # Root layout with AuthProvider & Suspense
│   │   └── page.tsx            # High-converting landing page
│   ├── components/
│   │   ├── ApplyClubModal.tsx  # Time-commitment calibrated club application
│   │   ├── AssignTaskModal.tsx # Task assignment with workload warnings
│   │   ├── DelegateTaskModal.tsx# 1-Click workload rebalance modal
│   │   ├── Footer.tsx          # Responsive footer
│   │   ├── Navbar.tsx          # Top bar with Persona switcher & notifications
│   │   ├── RequestBreakModal.tsx# Supportive leave of absence modal
│   │   └── UploadEvidenceModal.tsx# Proof submission modal
│   ├── context/
│   │   └── AuthContext.tsx     # Client-side persona & notifications state
│   ├── lib/
│   │   ├── db.ts               # Database service layer (Mongoose + local store)
│   │   ├── scoring.ts          # Ghost member, Burnout index & Trust score algorithms
│   │   ├── seedData.ts         # Rich initial college clubs, tasks & members
│   │   └── types.ts            # Complete TypeScript domain interfaces
│   └── models/
│       ├── Application.ts      # Mongoose Application Schema
│       ├── AuditLog.ts         # Mongoose AuditLog Schema
│       ├── Club.ts             # Mongoose Club Schema
│       ├── Evidence.ts         # Mongoose Evidence Schema
│       ├── Membership.ts       # Mongoose Membership Schema
│       ├── Notification.ts     # Mongoose Notification Schema
│       ├── Task.ts             # Mongoose Task Schema
│       └── User.ts             # Mongoose User Schema
├── .env.example
├── .env.local
├── package.json
└── tsconfig.json
```

---

## ⚙️ Installation & Local Setup

### 1. Prerequisites
- **Node.js**: v18.0.0 or higher (v20+ recommended)
- **npm**: v9.0.0 or higher

### 2. Clone and Install Dependencies
```bash
# Navigate to project directory
cd "Ghost Member"

# Install all packages
npm install
```

### 3. Environment Configuration
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```

Default configuration in `.env.local`:
```env
# Optional MongoDB URI: Connects to MongoDB when available;
# otherwise seamlessly falls back to persistent local store (.data/clubpulse_store.json)
MONGODB_URI=mongodb://localhost:27017/clubpulse

NEXT_PUBLIC_APP_URL=http://localhost:3000
JWT_SECRET=clubpulse_dev_jwt_secret_key_change_in_production_2026
NODE_ENV=development
```

### 4. Run the Development Server
```bash
npm run dev
```
Open **[http://localhost:3000](http://localhost:3000)** in your browser.

### 5. Run Automated Tests
```bash
npm test
```
Runs the automated test suite verifying ghost member detection, burnout warnings, leave protection, and trust score computation.

### 6. Build for Production
```bash
npm run build
npm run start
```

---

## 🧪 Demonstration & Testing Walkthrough

Follow this 5-minute walkthrough to test all features:

### Step 1: Explore Clubs as a Student (Alex Rivera)
1. Navigate to **`http://localhost:3000/clubs`**.
2. Filter clubs by **"Technical"** or search `"HackPulse"`.
3. Click **"View Verified Profile"** on **ACM Student Chapter** to inspect promised benefits vs audited proof.
4. Click **"Apply to Join"** on Robotics Lab, set 5 hrs/week, and submit your application.

### Step 2: Student Dashboard & Academic Break
1. Switch persona to **Alex Rivera** using the top-right persona switcher.
2. Visit **`http://localhost:3000/dashboard/student`**.
3. View your assigned task (*"Draft Workshop Curriculum on Next.js 16 & Prisma"*). Click **"Mark Done"** to complete it and update your contribution index.
4. Click **"Request Break"** next to ACM Chapter. Choose *"Midterm & Final Exams"* and confirm. Notice that your status becomes **"On Academic Break"** without any inactivity penalties.

### Step 3: Leader Burnout & Ghost Member Intervention (Sarah Chen)
1. Switch persona to **Sarah Chen (ACM President)** in the top bar.
2. Visit **`http://localhost:3000/dashboard/leader`**.
3. Notice the **Critical Leadership Burnout Warning**: Sarah Chen carries 25 hours/week (48% of total club work).
4. Click **"Rebalance Lead Tasks Now"** or click **"Delegate"** on Sarah's tasks. The smart recommendation suggests **Maya Lin** (low 4h load). Click **"1-Click Delegate"** to balance the workload.
5. Scroll to the **Ghost Member Detection** table. Notice **Chloe Zhao** has 0 activity for 41 days. Click **"Send Friendly Check-in"** to dispatch a supportive follow-up message.
6. In the **Recruitment Applications** card, click **"Accept"** to onboard a new applicant.

### Step 4: Dean Office Activity Evidence Audit (Prof. Marcus Vance)
1. Switch persona to **Prof. Marcus Vance (Admin)**.
2. Visit **`http://localhost:3000/dashboard/admin`**.
3. In the **Pending Activity Verification Queue**, review evidence submitted for *"Guest Speaker Session: AI Engineering in Practice"*.
4. Click **"Approve & Verify"**. Notice how ACM Chapter's Trust Score automatically recalculates upwards in real time!
5. Visit **`http://localhost:3000/transparency`** to see the updated public rankings and audited proof ledger.

### Step 5: Reset Demo Seed Data Anytime
Click the **"Reset Seed"** button in the navbar anytime to refresh all sample clubs, tasks, and audit logs.

---

## 🔒 Security, Privacy & Fairness Guarantees
- **Non-Stigmatizing**: Inactivity indicators are presented as prompts for supportive check-ins rather than public lazy tags.
- **Academic Accommodation**: Built-in leave of absence mechanism protects students during exam seasons.
- **Audit Logging**: All task reassignments, application reviews, and evidence approvals produce tamper-evident audit logs.
- **Zero Hallucinated Claims**: Only activities authenticated by university administrators earn Trust Score credit.
