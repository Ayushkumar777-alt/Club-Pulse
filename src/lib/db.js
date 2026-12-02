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
                if (!Array.isArray(memoryStore.leaveRequests)) {
                    memoryStore.leaveRequests = [];
                }
                lastFileMtime = stat.mtimeMs;
                return memoryStore;
            }
            if (!Array.isArray(memoryStore.leaveRequests)) {
                memoryStore.leaveRequests = [];
            }
            return memoryStore;
        } else if (process.env.VERCEL && fs.existsSync(LOCAL_DATA_PATH)) {
            const content = fs.readFileSync(LOCAL_DATA_PATH, "utf-8");
            memoryStore = JSON.parse(content);
            if (!Array.isArray(memoryStore.leaveRequests)) {
                memoryStore.leaveRequests = [];
            }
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
        leaveRequests: [],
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
    sendCheckInReminder: (id, note, leaderName) => {
        const store = loadStore();
        const index = store.memberships.findIndex((m) => m.id === id);
        if (index === -1)
            return null;
        const member = store.memberships[index];
        const today = new Date().toISOString().split("T")[0];
        member.lastReminderSentAt = today;
        member.inactivityExplanation = note || `Friendly check-in reminder sent by ${leaderName || "leadership"} on ${today}.`;
        store.notifications.unshift({
            id: `notif-${Date.now()}`,
            userId: member.userId,
            title: "Friendly Check-In from Club Leadership",
            message: note || `${leaderName || "Your club lead"} checked in to see how your semester is going and whether you'd like lighter tasks or an academic break.`,
            type: "inactivity_reminder",
            read: false,
            createdAt: new Date().toISOString(),
            link: "/activity",
        });
        saveStore(store);
        return member;
    },
    requestLeaveOfAbsence: (userId, clubId, reason, endDate, memberName, clubName, memberEmail) => {
        const store = loadStore();
        if (!Array.isArray(store.leaveRequests)) {
            store.leaveRequests = [];
        }
        const today = new Date().toISOString().split("T")[0];
        const clubObj = store.clubs.find((c) => c.id === clubId || c.slug === clubId);
        const resolvedClubId = clubObj?.id || clubId;
        const resolvedClubName = clubName || clubObj?.name || "College Club";
        const userObj = store.users.find((u) => u.id === userId);
        const resolvedName = (memberName && memberName.trim()) || userObj?.name || "Club Member";
        const resolvedEmail = (memberEmail && memberEmail.trim()) || userObj?.email || "member@campus.edu";

        let index = store.memberships.findIndex((m) => m.userId === userId && m.clubId === resolvedClubId);
        if (index === -1) {
            store.memberships.push({
                id: `mem-${Date.now()}`,
                userId,
                clubId: resolvedClubId,
                userName: resolvedName,
                userEmail: resolvedEmail,
                userAvatar: userObj?.avatar || "",
                department: userObj?.department || "General Engineering",
                clubRole: "member",
                status: "on_leave",
                joinedAt: today,
                lastActiveAt: today,
                attendanceRate: 100,
                tasksCompleted: 0,
                tasksPending: 0,
                estimatedWeeklyHours: 0,
                contributionScore: 75,
            });
            index = store.memberships.length - 1;
        } else if (memberName && memberName.trim()) {
            store.memberships[index].userName = resolvedName;
        }

        store.memberships[index].status = "on_leave";
        store.memberships[index].leaveDetails = {
            onLeave: true,
            reason,
            startDate: today,
            endDate,
            approvedAt: today,
        };
        store.memberships[index].inactivityExplanation = `Approved Academic/Personal Leave until ${endDate}: ${reason}`;

        const leaveRecord = {
            id: `leave-${Date.now()}`,
            membershipId: store.memberships[index].id,
            userId,
            memberName: resolvedName,
            memberEmail: resolvedEmail,
            clubId: resolvedClubId,
            clubName: resolvedClubName,
            reason,
            startDate: today,
            endDate,
            status: "on_leave",
            submittedAt: today,
        };
        store.leaveRequests.unshift(leaveRecord);

        // Notify club president
        if (clubObj?.presidentId) {
            store.notifications.unshift({
                id: `notif-${Date.now()}-lead`,
                userId: clubObj.presidentId,
                title: `Member Leave Notice: ${resolvedName}`,
                message: `${resolvedName} requested temporary leave from ${resolvedClubName} until ${endDate} (${reason}).`,
                type: "inactivity_reminder",
                read: false,
                createdAt: new Date().toISOString(),
                link: "/dashboard/leader",
            });
        }

        // Notify all campus admins so leaves appear in the Admin section
        const admins = store.users.filter((u) => u.role === "admin");
        for (const admin of admins) {
            store.notifications.unshift({
                id: `notif-${Date.now()}-${admin.id}`,
                userId: admin.id,
                title: `Member Leave Submitted: ${resolvedName}`,
                message: `${resolvedName} (${resolvedClubName}) requested academic/personal leave until ${endDate}.`,
                type: "inactivity_reminder",
                read: false,
                createdAt: new Date().toISOString(),
                link: "/dashboard/admin?tab=leaves",
            });
        }

        // Add audit log
        store.auditLogs.unshift({
            id: `log-${Date.now()}`,
            action: "LEAVE_OF_ABSENCE_REQUESTED",
            performedBy: userId,
            performedByName: resolvedName,
            role: "member",
            targetType: "member",
            targetId: store.memberships[index].id,
            details: `${resolvedName} requested temporary break in ${resolvedClubName} until ${endDate} (${reason})`,
            timestamp: new Date().toISOString(),
        });
        saveStore(store);
        return { membership: store.memberships[index], leave: leaveRecord };
    },
    getLeaveRequests: () => {
        const store = loadStore();
        const storedLeaves = Array.isArray(store.leaveRequests) ? store.leaveRequests : [];
        const membershipLeaves = store.memberships
            .filter((m) => m.status === "on_leave" || m.leaveDetails?.onLeave)
            .filter((m) => !storedLeaves.some((l) => l.userId === m.userId && l.clubId === m.clubId && l.status !== "ended"))
            .map((m) => {
                const club = store.clubs.find((c) => c.id === m.clubId);
                return {
                    id: `leave-mem-${m.id}`,
                    membershipId: m.id,
                    userId: m.userId,
                    memberName: m.userName,
                    memberEmail: m.userEmail,
                    clubId: m.clubId,
                    clubName: club?.name || m.clubId,
                    reason: m.leaveDetails?.reason || m.inactivityExplanation || "Approved Academic Leave",
                    startDate: m.leaveDetails?.startDate || m.leaveDetails?.approvedAt || m.lastActiveAt,
                    endDate: m.leaveDetails?.endDate || "Specified date",
                    status: "on_leave",
                    submittedAt: m.leaveDetails?.approvedAt || m.lastActiveAt,
                };
            });
        return [...storedLeaves, ...membershipLeaves];
    },
    updateLeaveStatus: (leaveId, action, reviewerName) => {
        const store = loadStore();
        if (!Array.isArray(store.leaveRequests)) {
            store.leaveRequests = [];
        }
        let leave = store.leaveRequests.find((l) => l.id === leaveId);
        let membershipIndex = -1;
        if (leave) {
            membershipIndex = store.memberships.findIndex((m) => m.id === leave.membershipId || (m.userId === leave.userId && m.clubId === leave.clubId));
        } else if (leaveId.startsWith("leave-mem-")) {
            const memId = leaveId.replace("leave-mem-", "");
            membershipIndex = store.memberships.findIndex((m) => m.id === memId);
            if (membershipIndex !== -1) {
                const m = store.memberships[membershipIndex];
                const club = store.clubs.find((c) => c.id === m.clubId);
                leave = {
                    id: leaveId,
                    membershipId: m.id,
                    userId: m.userId,
                    memberName: m.userName,
                    memberEmail: m.userEmail,
                    clubId: m.clubId,
                    clubName: club?.name || m.clubId,
                    reason: m.leaveDetails?.reason || "Approved Academic Leave",
                    startDate: m.leaveDetails?.startDate || m.lastActiveAt,
                    endDate: m.leaveDetails?.endDate || "",
                    status: "on_leave",
                    submittedAt: m.leaveDetails?.approvedAt || m.lastActiveAt,
                };
                store.leaveRequests.unshift(leave);
            }
        }
        if (!leave && membershipIndex === -1) return null;

        if (action === "end_leave") {
            if (leave) leave.status = "ended";
            if (membershipIndex !== -1) {
                store.memberships[membershipIndex].status = "active";
                store.memberships[membershipIndex].leaveDetails = {
                    ...(store.memberships[membershipIndex].leaveDetails || {}),
                    onLeave: false,
                };
                store.memberships[membershipIndex].inactivityExplanation = `Returned from leave (marked active by ${reviewerName || "Admin"}).`;
            }
        } else if (action === "acknowledge") {
            if (leave) leave.status = "acknowledged";
        }
        saveStore(store);
        return leave;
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
        if (updates.proofUrl || updates.proofScreenshot || updates.proofNotes) {
            updatedTask.proofSubmittedAt = updatedTask.proofSubmittedAt || new Date().toISOString().split("T")[0];
        }
        // If marked completed
        if (oldTask.status !== "completed" && updates.status === "completed") {
            updatedTask.completedAt = new Date().toISOString().split("T")[0];
            const memberIndex = store.memberships.findIndex((m) => m.userId === updatedTask.assigneeId && m.clubId === updatedTask.clubId);
            if (memberIndex !== -1) {
                store.memberships[memberIndex].tasksPending = Math.max(0, store.memberships[memberIndex].tasksPending - 1);
                store.memberships[memberIndex].tasksCompleted += 1;
                store.memberships[memberIndex].estimatedWeeklyHours = Math.max(0, (store.memberships[memberIndex].estimatedWeeklyHours || 0) - (updatedTask.estimatedHours || 0));
                store.memberships[memberIndex].contributionScore = Math.min(100, store.memberships[memberIndex].contributionScore + 8);
                store.memberships[memberIndex].lastActiveAt = new Date().toISOString().split("T")[0];
                store.memberships[memberIndex].status = "active";
            }
        } else if (oldTask.status === "completed" && updates.status && updates.status !== "completed") {
            const memberIndex = store.memberships.findIndex((m) => m.userId === updatedTask.assigneeId && m.clubId === updatedTask.clubId);
            if (memberIndex !== -1) {
                store.memberships[memberIndex].tasksPending += 1;
                store.memberships[memberIndex].tasksCompleted = Math.max(0, store.memberships[memberIndex].tasksCompleted - 1);
                store.memberships[memberIndex].estimatedWeeklyHours = (store.memberships[memberIndex].estimatedWeeklyHours || 0) + (updatedTask.estimatedHours || 0);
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
            roleApplied: data.roleApplied || "General Member",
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
                message: `${data.applicantName} applied for ${newApp.roleApplied} in ${club.name}.`,
                type: "application_update",
                read: false,
                createdAt: new Date().toISOString(),
                link: "/dashboard/leader",
            });
        }
        // Notify all campus admins so applications reach the Admin section immediately
        const admins = store.users.filter((u) => u.role === "admin");
        for (const admin of admins) {
            store.notifications.unshift({
                id: `notif-${Date.now()}-${admin.id}`,
                userId: admin.id,
                title: `New Recruitment Application: ${data.applicantName}`,
                message: `${data.applicantName} applied to join ${newApp.clubName} (${newApp.roleApplied}).`,
                type: "application_update",
                read: false,
                createdAt: new Date().toISOString(),
                link: "/dashboard/admin?tab=recruitment",
            });
        }
        store.auditLogs.unshift({
            id: `log-${Date.now()}`,
            action: "APPLICATION_SUBMITTED",
            performedBy: data.userId,
            performedByName: data.applicantName,
            role: "student",
            targetType: "application",
            targetId: newApp.id,
            details: `${data.applicantName} submitted an application for ${newApp.clubName} (${newApp.roleApplied}).`,
            timestamp: new Date().toISOString(),
        });
        saveStore(store);
        return newApp;
    },
    updateApplication: (id, updates) => {
        const store = loadStore();
        const index = store.applications.findIndex((a) => a.id === id);
        if (index === -1)
            return null;
        store.applications[index] = { ...store.applications[index], ...updates };
        saveStore(store);
        return store.applications[index];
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
            const assignedClubRole = (app.roleApplied || "").toLowerCase().includes("core") ? "core_team" : "member";
            if (!existingMember) {
                store.memberships.push({
                    id: `mem-${Date.now()}`,
                    userId: app.userId,
                    clubId: app.clubId,
                    userName: app.applicantName,
                    userEmail: app.applicantEmail,
                    userAvatar: app.applicantAvatar,
                    department: app.department,
                    clubRole: assignedClubRole,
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
        const today = new Date().toISOString().split("T")[0];
        const newEvidence = {
            ...data,
            id: `ev-${Date.now()}`,
            status: "unverified",
            submittedAt: today,
        };
        store.evidence.unshift(newEvidence);
        // If linked to an assigned task, attach proof & mark task completed
        if (data.taskId) {
            const taskIndex = store.tasks.findIndex((t) => t.id === data.taskId);
            if (taskIndex !== -1) {
                const task = store.tasks[taskIndex];
                const wasCompleted = task.status === "completed";
                task.evidenceId = newEvidence.id;
                task.proofUrl = data.reportUrl || "";
                task.proofScreenshot = Array.isArray(data.mediaUrls) && data.mediaUrls.length > 0 ? data.mediaUrls[0] : "";
                task.proofNotes = data.description;
                task.proofSubmittedAt = today;
                task.status = "completed";
                task.completedAt = task.completedAt || today;
                if (!wasCompleted) {
                    const memberIndex = store.memberships.findIndex((m) => m.userId === task.assigneeId && m.clubId === task.clubId);
                    if (memberIndex !== -1) {
                        store.memberships[memberIndex].tasksPending = Math.max(0, store.memberships[memberIndex].tasksPending - 1);
                        store.memberships[memberIndex].tasksCompleted += 1;
                        store.memberships[memberIndex].estimatedWeeklyHours = Math.max(0, (store.memberships[memberIndex].estimatedWeeklyHours || 0) - (task.estimatedHours || 0));
                        store.memberships[memberIndex].contributionScore = Math.min(100, store.memberships[memberIndex].contributionScore + 8);
                        store.memberships[memberIndex].lastActiveAt = today;
                        store.memberships[memberIndex].status = "active";
                    }
                }
            }
        }
        // Notify admin
        const admins = store.users.filter((u) => u.role === "admin");
        for (const admin of admins) {
            store.notifications.unshift({
                id: `notif-${Date.now()}-${admin.id}`,
                userId: admin.id,
                title: `Audit Required: ${data.taskTitle ? "Task Proof" : "Activity Evidence"} Submitted`,
                message: `${newEvidence.submittedByName} submitted proof for '${newEvidence.title}' (${newEvidence.clubName}).`,
                type: "evidence_verified",
                read: false,
                createdAt: new Date().toISOString(),
                link: "/dashboard/admin?tab=events",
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
