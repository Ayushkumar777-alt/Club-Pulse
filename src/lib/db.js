import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import { initialUsers, initialClubs, initialMemberships, initialTasks, initialEvents, initialEvidence, initialApplications, initialNotifications, initialAuditLogs, } from "./seedData";
const LOCAL_DATA_PATH = path.join(process.cwd(), ".data", "clubpulse_store.json");
const DATA_FILE_PATH = process.env.VERCEL
    ? path.join("/tmp", "clubpulse_store.json")
    : LOCAL_DATA_PATH;
// Singleton in-memory cache to maintain state across API requests during dev and serverless runtime
let memoryStore = null;
function ensureDataDirectoryExists() {
    const dir = path.dirname(DATA_FILE_PATH);
    if (!fs.existsSync(dir)) {
        try {
            fs.mkdirSync(dir, { recursive: true });
        } catch (e) {
            // Read-only filesystem fallback in serverless
        }
    }
}
let lastFileMtime = 0;
function loadStore() {
    try {
        ensureDataDirectoryExists();
        if (fs.existsSync(DATA_FILE_PATH)) {
            const stat = fs.statSync(DATA_FILE_PATH);
            if (!memoryStore || stat.mtimeMs > lastFileMtime) {
                const content = fs.readFileSync(DATA_FILE_PATH, "utf-8");
                memoryStore = JSON.parse(content);
                lastFileMtime = stat.mtimeMs;
                return memoryStore;
            }
            return memoryStore;
        } else if (process.env.VERCEL && fs.existsSync(LOCAL_DATA_PATH)) {
            const content = fs.readFileSync(LOCAL_DATA_PATH, "utf-8");
            memoryStore = JSON.parse(content);
            return memoryStore;
        }
    }
    catch (err) {
        console.warn("Could not read local data file, falling back to seed data:", err);
    }
    if (memoryStore) {
        return memoryStore;
    }
    // Initialize from seed
    memoryStore = {
        users: [...initialUsers],
        clubs: [...initialClubs],
        memberships: [...initialMemberships],
        tasks: [...initialTasks],
        events: [...initialEvents],
        evidence: [...initialEvidence],
        applications: [...initialApplications],
        notifications: [...initialNotifications],
        auditLogs: [...initialAuditLogs],
    };
    saveStore(memoryStore);
    return memoryStore;
}
function saveStore(store) {
    memoryStore = store;
    try {
        ensureDataDirectoryExists();
        fs.writeFileSync(DATA_FILE_PATH, JSON.stringify(store, null, 2), "utf-8");
    }
    catch (err) {
        console.error("Failed to persist data file:", err);
    }
}
// Optional Mongoose connection if MONGODB_URI is provided
let isMongooseConnected = false;
export async function connectMongoose() {
    const uri = process.env.MONGODB_URI;
    if (!uri || isMongooseConnected)
        return;
    try {
        await mongoose.connect(uri);
        isMongooseConnected = true;
        console.log("Connected to MongoDB via Mongoose.");
    }
    catch (error) {
        console.warn("MongoDB connection failed, continuing with file-backed persistence:", error);
    }
}
export const db = {
    // Users
    getUsers: () => {
        return loadStore().users;
    },
    getUserById: (id) => {
        return loadStore().users.find((u) => u.id === id);
    },
    getUserByEmail: (email) => {
        if (!email) return null;
        const normalized = email.trim().toLowerCase();
        return loadStore().users.find((u) => u.email?.trim().toLowerCase() === normalized);
    },
    createUser: (userData) => {
        const store = loadStore();
        const id = `user-${Date.now()}`;
        const newUser = {
            id,
            name: userData.name || "Student Contributor",
            email: userData.email.trim().toLowerCase(),
            password: userData.password || "password123",
            role: userData.role || "student",
            avatar: userData.avatar || `https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80`,
            department: userData.department || "Computer Science & Engineering",
            year: userData.year || "1st Year",
            bio: userData.bio || "Member of campus clubs.",
            clubsJoined: userData.clubsJoined || [],
            createdAt: new Date().toISOString(),
        };
        store.users.push(newUser);
        saveStore(store);
        return newUser;
    },
    updateUser: (id, updates) => {
        const store = loadStore();
        const index = store.users.findIndex((u) => u.id === id);
        if (index === -1) return null;
        store.users[index] = { ...store.users[index], ...updates };
        saveStore(store);
        return store.users[index];
    },
    // Clubs
    getClubs: () => {
        return loadStore().clubs;
    },
    getClubById: (id) => {
        return loadStore().clubs.find((c) => c.id === id || c.slug === id);
    },
    updateClub: (id, updates) => {
        const store = loadStore();
        const index = store.clubs.findIndex((c) => c.id === id);
        if (index === -1)
            return null;
        store.clubs[index] = { ...store.clubs[index], ...updates };
        saveStore(store);
        return store.clubs[index];
    },
    // Memberships
    getMemberships: (clubId) => {
        const store = loadStore();
        if (!clubId)
            return store.memberships;
        return store.memberships.filter((m) => m.clubId === clubId);
    },
    getUserMemberships: (userId) => {
        return loadStore().memberships.filter((m) => m.userId === userId);
    },
    updateMembership: (id, updates) => {
        const store = loadStore();
        const index = store.memberships.findIndex((m) => m.id === id);
        if (index === -1)
            return null;
        store.memberships[index] = { ...store.memberships[index], ...updates };
        saveStore(store);
        return store.memberships[index];
    },
    requestLeaveOfAbsence: (userId, clubId, reason, endDate) => {
        const store = loadStore();
        const index = store.memberships.findIndex((m) => m.userId === userId && m.clubId === clubId);
        if (index === -1)
            return null;
        store.memberships[index].status = "on_leave";
        store.memberships[index].leaveDetails = {
            onLeave: true,
            reason,
            startDate: new Date().toISOString().split("T")[0],
            endDate,
            approvedAt: new Date().toISOString().split("T")[0],
        };
        store.memberships[index].inactivityExplanation = `Approved Academic/Personal Leave until ${endDate}: ${reason}`;
        // Add audit log
        store.auditLogs.unshift({
            id: `log-${Date.now()}`,
            action: "LEAVE_OF_ABSENCE_REQUESTED",
            performedBy: userId,
            performedByName: store.memberships[index].userName,
            role: "member",
            targetType: "member",
            targetId: store.memberships[index].id,
            details: `Temporary break requested until ${endDate} (${reason})`,
            timestamp: new Date().toISOString(),
        });
        saveStore(store);
        return store.memberships[index];
    },
    // Tasks
    getTasks: (clubId) => {
        const store = loadStore();
        if (!clubId)
            return store.tasks;
        return store.tasks.filter((t) => t.clubId === clubId);
    },
    getUserTasks: (userId) => {
        return loadStore().tasks.filter((t) => t.assigneeId === userId);
    },
    getTaskById: (id) => {
        return loadStore().tasks.find((t) => t.id === id);
    },
    createTask: (data) => {
        const store = loadStore();
        const newTask = {
            ...data,
            id: `task-${Date.now()}`,
            createdAt: new Date().toISOString().split("T")[0],
        };
        store.tasks.unshift(newTask);
        // Notify assignee
        store.notifications.unshift({
            id: `notif-${Date.now()}`,
            userId: newTask.assigneeId,
            title: `New Task Assigned: ${newTask.title}`,
            message: `${newTask.assignedByName} assigned you a task in ${newTask.clubName} (Due: ${newTask.dueDate}).`,
            type: "task_assigned",
            read: false,
            createdAt: new Date().toISOString(),
            link: "/dashboard/student",
        });
        // Recalculate member's pending tasks and hours
        const memberIndex = store.memberships.findIndex((m) => m.userId === newTask.assigneeId && m.clubId === newTask.clubId);
        if (memberIndex !== -1) {
            store.memberships[memberIndex].tasksPending += 1;
            store.memberships[memberIndex].estimatedWeeklyHours += newTask.estimatedHours;
        }
        saveStore(store);
        return newTask;
    },
    updateTask: (id, updates) => {
        const store = loadStore();
        const index = store.tasks.findIndex((t) => t.id === id);
        if (index === -1)
            return null;
        const oldTask = store.tasks[index];
        const updatedTask = { ...oldTask, ...updates };
        // If marked completed
        if (oldTask.status !== "completed" && updates.status === "completed") {
            updatedTask.completedAt = new Date().toISOString().split("T")[0];
            const memberIndex = store.memberships.findIndex((m) => m.userId === updatedTask.assigneeId && m.clubId === updatedTask.clubId);
            if (memberIndex !== -1) {
                store.memberships[memberIndex].tasksPending = Math.max(0, store.memberships[memberIndex].tasksPending - 1);
                store.memberships[memberIndex].tasksCompleted += 1;
                store.memberships[memberIndex].contributionScore = Math.min(100, store.memberships[memberIndex].contributionScore + 8);
                store.memberships[memberIndex].lastActiveAt = new Date().toISOString().split("T")[0];
            }
        }
        store.tasks[index] = updatedTask;
        saveStore(store);
        return updatedTask;
    },
    delegateTask: (taskId, newAssigneeId, newAssigneeName, delegatedByName) => {
        const store = loadStore();
        const taskIndex = store.tasks.findIndex((t) => t.id === taskId);
        if (taskIndex === -1)
            return null;
        const task = store.tasks[taskIndex];
        const oldAssigneeId = task.assigneeId;
        // Adjust old assignee workload
        const oldMemberIndex = store.memberships.findIndex((m) => m.userId === oldAssigneeId && m.clubId === task.clubId);
        if (oldMemberIndex !== -1) {
            store.memberships[oldMemberIndex].tasksPending = Math.max(0, store.memberships[oldMemberIndex].tasksPending - 1);
            store.memberships[oldMemberIndex].estimatedWeeklyHours = Math.max(0, store.memberships[oldMemberIndex].estimatedWeeklyHours - task.estimatedHours);
        }
        // Adjust new assignee workload
        const newMemberIndex = store.memberships.findIndex((m) => m.userId === newAssigneeId && m.clubId === task.clubId);
        let newAvatar = "";
        let newRole = "Member";
        if (newMemberIndex !== -1) {
            store.memberships[newMemberIndex].tasksPending += 1;
            store.memberships[newMemberIndex].estimatedWeeklyHours += task.estimatedHours;
            newAvatar = store.memberships[newMemberIndex].userAvatar;
            newRole = store.memberships[newMemberIndex].clubRole;
        }
        task.isDelegated = true;
        task.delegatedFrom = task.assigneeName;
        task.assigneeId = newAssigneeId;
        task.assigneeName = newAssigneeName;
        task.assigneeRole = newRole;
        if (newAvatar)
            task.assigneeAvatar = newAvatar;
        // Add notification
        store.notifications.unshift({
            id: `notif-${Date.now()}`,
            userId: newAssigneeId,
            title: `Task Delegated: ${task.title}`,
            message: `${delegatedByName} rebalanced team workload by delegating this task to you.`,
            type: "task_assigned",
            read: false,
            createdAt: new Date().toISOString(),
            link: "/dashboard/student",
        });
        // Add audit log
        store.auditLogs.unshift({
            id: `log-${Date.now()}`,
            action: "TASK_DELEGATED",
            performedBy: "current_user",
            performedByName: delegatedByName,
            role: "leader",
            targetType: "task",
            targetId: taskId,
            details: `Reassigned task from ${task.delegatedFrom} to ${newAssigneeName} to balance burnout.`,
            timestamp: new Date().toISOString(),
        });
        saveStore(store);
        return task;
    },
    // Applications
    getApplications: (clubId) => {
        const store = loadStore();
        if (!clubId)
            return store.applications;
        return store.applications.filter((a) => a.clubId === clubId);
    },
    getUserApplications: (userId) => {
        return loadStore().applications.filter((a) => a.userId === userId);
    },
    createApplication: (data) => {
        const store = loadStore();
        const newApp = {
            ...data,
            id: `app-${Date.now()}`,
            status: "pending",
            appliedAt: new Date().toISOString().split("T")[0],
        };
        store.applications.unshift(newApp);
        // Notify club president
        const club = store.clubs.find((c) => c.id === data.clubId);
        if (club) {
            store.notifications.unshift({
                id: `notif-${Date.now()}`,
                userId: club.presidentId,
                title: `New Club Application: ${data.applicantName}`,
                message: `${data.applicantName} applied to join ${club.name}.`,
                type: "application_update",
                read: false,
                createdAt: new Date().toISOString(),
                link: "/dashboard/leader",
            });
        }
        saveStore(store);
        return newApp;
    },
    updateApplicationStatus: (id, status, reviewerNotes, reviewerId, reviewerName) => {
        const store = loadStore();
        const appIndex = store.applications.findIndex((a) => a.id === id);
        if (appIndex === -1)
            return null;
        const app = store.applications[appIndex];
        app.status = status;
        app.reviewerNotes = reviewerNotes;
        app.reviewerId = reviewerId;
        app.reviewedAt = new Date().toISOString().split("T")[0];
        // If accepted, add membership!
        if (status === "accepted") {
            const existingMember = store.memberships.find((m) => m.userId === app.userId && m.clubId === app.clubId);
            if (!existingMember) {
                store.memberships.push({
                    id: `mem-${Date.now()}`,
                    userId: app.userId,
                    clubId: app.clubId,
                    userName: app.applicantName,
                    userEmail: app.applicantEmail,
                    userAvatar: app.applicantAvatar,
                    department: app.department,
                    clubRole: "member",
                    status: "active",
                    joinedAt: new Date().toISOString().split("T")[0],
                    lastActiveAt: new Date().toISOString().split("T")[0],
                    attendanceRate: 100,
                    tasksCompleted: 0,
                    tasksPending: 0,
                    estimatedWeeklyHours: 0,
                    contributionScore: 75,
                });
                // increment club member count
                const club = store.clubs.find((c) => c.id === app.clubId);
                if (club) {
                    club.memberCount += 1;
                }
            }
        }
        // Notify student
        store.notifications.unshift({
            id: `notif-${Date.now()}`,
            userId: app.userId,
            title: `Application Update: ${app.clubName}`,
            message: `Your membership application was ${status.toUpperCase()}! ${reviewerNotes || ""}`,
            type: "application_update",
            read: false,
            createdAt: new Date().toISOString(),
            link: "/dashboard/student",
        });
        // Add audit log
        store.auditLogs.unshift({
            id: `log-${Date.now()}`,
            action: `APPLICATION_${status.toUpperCase()}`,
            performedBy: reviewerId,
            performedByName: reviewerName,
            role: "leader",
            targetType: "application",
            targetId: id,
            details: `${reviewerName} changed application for ${app.applicantName} to ${status}.`,
            timestamp: new Date().toISOString(),
        });
        saveStore(store);
        return app;
    },
    // Events
    getEvents: (clubId) => {
        const store = loadStore();
        if (!clubId)
            return store.events;
        return store.events.filter((e) => e.clubId === clubId);
    },
    createEvent: (data) => {
        const store = loadStore();
        const newEvent = {
            ...data,
            id: `ev-event-${Date.now()}`,
        };
        store.events.unshift(newEvent);
        saveStore(store);
        return newEvent;
    },
    // Evidence
    getEvidence: (clubId) => {
        const store = loadStore();
        if (!clubId)
            return store.evidence;
        return store.evidence.filter((e) => e.clubId === clubId);
    },
    createEvidence: (data) => {
        const store = loadStore();
        const newEvidence = {
            ...data,
            id: `ev-${Date.now()}`,
            status: "unverified",
            submittedAt: new Date().toISOString().split("T")[0],
        };
        store.evidence.unshift(newEvidence);
        // Notify admin
        const admins = store.users.filter((u) => u.role === "admin");
        for (const admin of admins) {
            store.notifications.unshift({
                id: `notif-${Date.now()}-${admin.id}`,
                userId: admin.id,
                title: `Audit Required: Activity Evidence Submitted`,
                message: `${newEvidence.submittedByName} submitted proof for '${newEvidence.title}' (${newEvidence.clubName}).`,
                type: "evidence_verified",
                read: false,
                createdAt: new Date().toISOString(),
                link: "/dashboard/admin",
            });
        }
        saveStore(store);
        return newEvidence;
    },
    verifyEvidence: (id, status, verifierId, verifierName, disputeReason) => {
        const store = loadStore();
        const index = store.evidence.findIndex((e) => e.id === id);
        if (index === -1)
            return null;
        const evidence = store.evidence[index];
        evidence.status = status;
        evidence.verifiedBy = verifierId;
        evidence.verifiedByName = verifierName;
        evidence.verifiedAt = new Date().toISOString().split("T")[0];
        if (disputeReason)
            evidence.disputeReason = disputeReason;
        // Recalculate club trust score!
        const club = store.clubs.find((c) => c.id === evidence.clubId);
        if (club) {
            const clubEvidence = store.evidence.filter((e) => e.clubId === club.id);
            const verifiedCount = clubEvidence.filter((e) => e.status === "verified").length;
            const totalEvidence = Math.max(1, clubEvidence.length);
            const verifiedRatio = verifiedCount / totalEvidence;
            club.trustScore = Math.min(99, Math.round(70 + verifiedRatio * 28));
            if (club.trustScore >= 85)
                club.transparencyTier = "Tier 1 - Gold";
            else if (club.trustScore >= 70)
                club.transparencyTier = "Tier 2 - Silver";
            else
                club.transparencyTier = "Tier 3 - Bronze";
        }
        // Add audit log
        store.auditLogs.unshift({
            id: `log-${Date.now()}`,
            action: status === "verified" ? "EVIDENCE_VERIFIED" : "EVIDENCE_DISPUTED",
            performedBy: verifierId,
            performedByName: verifierName,
            role: "admin",
            targetType: "evidence",
            targetId: id,
            details: `${verifierName} marked evidence '${evidence.title}' as ${status}. ${disputeReason || ""}`,
            timestamp: new Date().toISOString(),
        });
        saveStore(store);
        return evidence;
    },
    // Notifications
    getNotifications: (userId) => {
        return loadStore().notifications.filter((n) => n.userId === userId);
    },
    markNotificationRead: (id) => {
        const store = loadStore();
        const index = store.notifications.findIndex((n) => n.id === id);
        if (index === -1)
            return false;
        store.notifications[index].read = true;
        saveStore(store);
        return true;
    },
    markAllNotificationsRead: (userId) => {
        const store = loadStore();
        store.notifications.forEach((n) => {
            if (n.userId === userId)
                n.read = true;
        });
        saveStore(store);
    },
    // Audit Logs
    getAuditLogs: () => {
        return loadStore().auditLogs;
    },
    // Reset to initial seed data
    resetDatabase: () => {
        memoryStore = {
            users: [...initialUsers],
            clubs: [...initialClubs],
            memberships: [...initialMemberships],
            tasks: [...initialTasks],
            events: [...initialEvents],
            evidence: [...initialEvidence],
            applications: [...initialApplications],
            notifications: [...initialNotifications],
            auditLogs: [...initialAuditLogs],
        };
        saveStore(memoryStore);
        return true;
    },
};
