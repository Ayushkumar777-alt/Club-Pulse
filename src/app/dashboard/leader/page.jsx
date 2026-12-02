"use client";
import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import AssignTaskModal from "@/components/AssignTaskModal";
import DelegateTaskModal from "@/components/DelegateTaskModal";
import { calculateMemberInactivity, calculateBurnoutRisk } from "@/lib/scoring";
import {
  AlertTriangle,
  Zap,
  Users,
  TrendingUp,
  CheckSquare,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  ArrowRightLeft,
  Plus,
  ExternalLink,
  Image as ImageIcon,
} from "lucide-react";

export default function LeaderDashboard() {
  const { currentUser } = useAuth();
  const [clubs, setClubs] = useState([]);
  const [selectedClubId, setSelectedClubId] = useState("club-1");
  const [members, setMembers] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [evidence, setEvidence] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isRebalancing, setIsRebalancing] = useState(false);
  const [toastMessage, setToastMessage] = useState("");

  // Modal states
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [taskToDelegate, setTaskToDelegate] = useState(null);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 4500);
  };

  const fetchData = async (clubId = selectedClubId) => {
    setLoading(true);
    try {
      const [clubsRes, membersRes, tasksRes, evidenceRes] = await Promise.all([
        fetch("/api/clubs"),
        fetch(`/api/members?clubId=${clubId}`),
        fetch(`/api/tasks?clubId=${clubId}`),
        fetch(`/api/evidence?clubId=${clubId}`),
      ]);
      const [clubsData, membersData, tasksData, evidenceData] = await Promise.all([
        clubsRes.json(),
        membersRes.json(),
        tasksRes.json(),
        evidenceRes.json(),
      ]);
      if (clubsData.success) setClubs(clubsData.clubs || []);
      if (membersData.success) setMembers(membersData.members || []);
      if (tasksData.success) setTasks(tasksData.tasks || []);
      if (evidenceData.success) setEvidence(evidenceData.evidence || []);
    } catch (err) {
      console.error("Failed to load leader telemetry:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData(selectedClubId);
  }, [selectedClubId]);

  const activeClub = useMemo(
    () => clubs.find((c) => c.id === selectedClubId) || { id: selectedClubId, name: "ACM Student Chapter", trustScore: 92, transparencyTier: "Tier 1 - Gold", memberCount: members.length },
    [clubs, selectedClubId, members.length]
  );

  // Evaluate member activity & workload concentration
  const telemetry = useMemo(() => {
    const totalHours = members.reduce((sum, m) => sum + (m.estimatedWeeklyHours || 0), 0) || 1;

    const workloadRows = members
      .filter((m) => m.status !== "on_leave")
      .map((m) => {
        const hours = m.estimatedWeeklyHours || 0;
        const pct = Math.round((hours / totalHours) * 100);
        const burnout = calculateBurnoutRisk(hours, m.tasksPending || 0, pct);
        return {
          ...m,
          hours,
          pct,
          burnout,
        };
      })
      .sort((a, b) => b.hours - a.hours);

    const overloadedMembers = workloadRows.filter(
      (m) => m.burnout.riskLevel === "critical" || m.burnout.riskLevel === "high" || m.pct > 30
    );

    const memberActivity = members.map((m) => ({
      ...m,
      inactivity: calculateMemberInactivity(m),
    }));

    const activeCount = memberActivity.filter((m) => m.inactivity.status === "active").length;
    const engagementPct = members.length > 0 ? Math.round((activeCount / members.length) * 100) : 0;
    const openTasks = tasks.filter((t) => t.status !== "completed");

    return {
      totalHours,
      workloadRows,
      overloadedMembers,
      memberActivity,
      activeCount,
      engagementPct,
      openTasks,
    };
  }, [members, tasks]);

  const isBalanced = telemetry.overloadedMembers.length === 0;

  // Real 1-Click Rebalance: finds highest-load member's open task and delegates to lowest-load active member
  const handle1ClickRebalance = async () => {
    const overloaded = telemetry.overloadedMembers[0];
    const eligibleTargets = telemetry.workloadRows
      .filter((m) => m.userId !== overloaded?.userId)
      .sort((a, b) => a.hours - b.hours);

    if (!overloaded || eligibleTargets.length === 0) {
      showToast("Workload is already balanced across available active members!");
      return;
    }

    const candidateTasks = telemetry.openTasks.filter((t) => t.assigneeId === overloaded.userId);
    if (candidateTasks.length === 0) {
      showToast("No open tasks left on overloaded members to delegate.");
      return;
    }

    setIsRebalancing(true);
    try {
      let delegatedCount = 0;
      let targetIdx = 0;
      for (const task of candidateTasks.slice(0, 2)) {
        const target = eligibleTargets[targetIdx % eligibleTargets.length];
        targetIdx += 1;
        const res = await fetch(`/api/tasks/${task.id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            newAssigneeId: target.userId,
            newAssigneeName: target.userName,
            delegatedByName: currentUser?.name || "Club Leader",
          }),
        });
        const data = await res.json();
        if (data.success) delegatedCount += 1;
      }
      await fetchData(selectedClubId);
      showToast(
        delegatedCount > 0
          ? `Rebalanced ${delegatedCount} task(s) from ${overloaded.userName} to lower-load team members!`
          : "No tasks were reassigned."
      );
    } catch (err) {
      console.error(err);
      showToast("Failed to rebalance tasks.");
    } finally {
      setIsRebalancing(false);
    }
  };

  const handleSendCheckIn = async (member) => {
    try {
      const res = await fetch("/api/members", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: member.id,
          action: "send_reminder",
          leaderName: currentUser?.name || "Club Leader",
          note: `Friendly check-in sent by ${currentUser?.name || "Club Leader"} on ${new Date().toISOString().split("T")[0]}.`,
        }),
      });
      const data = await res.json();
      if (data.success) {
        showToast(`Empathetic check-in sent to ${member.userName}!`);
        fetchData(selectedClubId);
      }
    } catch (err) {
      console.error(err);
      showToast("Could not send check-in reminder.");
    }
  };

  const getInitials = (name = "M") =>
    name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();

  return (
    <div className="bg-[#0A0A0B] text-neutral-100 min-h-screen py-8 px-4 sm:px-6">
      {/* Toast Feedback */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 bg-amber-400 text-black px-4 py-2 rounded-lg text-xs font-semibold shadow-xl flex items-center gap-2 animate-in fade-in slide-in-from-top">
          <Zap className="h-4 w-4 fill-black" />
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="max-w-7xl mx-auto space-y-8">
        {/* Top Header */}
        <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#27272A]">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-white">
                {activeClub.name}
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Active Chapter
              </span>
              {clubs.length > 1 && (
                <select
                  value={selectedClubId}
                  onChange={(e) => setSelectedClubId(e.target.value)}
                  className="bg-[#141416] border border-[#27272A] rounded-md px-2.5 py-1 text-xs text-neutral-200 focus:outline-none focus:border-amber-400"
                >
                  {clubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <p className="text-xs text-neutral-400 mt-1">
              Executive health, equal task distribution, burnout telemetry, and proof tracking.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/transparency"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-neutral-300 bg-[#141416] hover:bg-[#1C1C20] border border-[#27272A] transition-all"
            >
              Export Audit Dossier
            </Link>
            <button
              type="button"
              onClick={() => setIsAssignModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-[#1C1C20] hover:bg-[#27272A] border border-amber-400/40 transition-all cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 text-amber-400" />
              <span>Assign Task</span>
            </button>
            <button
              type="button"
              onClick={handle1ClickRebalance}
              disabled={isRebalancing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-black bg-amber-400 hover:bg-amber-300 transition-all shadow-sm disabled:opacity-50 cursor-pointer"
            >
              <Zap className="h-3.5 w-3.5 fill-black" />
              <span>{isRebalancing ? "Rebalancing..." : "1-Click Rebalance"}</span>
            </button>
          </div>
        </section>

        {/* 1. Workload Hazard / Burnout Alert Card */}
        <section
          className={`relative overflow-hidden rounded-xl border p-5 sm:p-6 transition-all ${
            isBalanced
              ? "border-emerald-500/30 bg-gradient-to-r from-emerald-950/20 via-[#141416] to-[#141416]"
              : "border-rose-500/20 bg-gradient-to-r from-rose-950/25 via-[#141416] to-amber-950/15"
          }`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <div
                className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                  isBalanced
                    ? "bg-emerald-500/10 border border-emerald-500/20 text-emerald-400"
                    : "bg-rose-500/10 border border-rose-500/20 text-rose-400"
                }`}
              >
                {isBalanced ? <CheckCircle2 className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
              </div>
              <div className="space-y-1.5 max-w-2xl">
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[11px] font-mono uppercase tracking-wider font-medium ${
                      isBalanced ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {isBalanced ? "Workload Harmonized" : "Workload Hazard Alert"}
                  </span>
                  <span className="text-neutral-600 text-xs">•</span>
                  <span className="text-xs text-neutral-400 font-mono">
                    {isBalanced
                      ? "All officers within healthy threshold"
                      : `${telemetry.overloadedMembers.length} overloaded member(s) detected`}
                  </span>
                </div>
                <h2 className="text-base font-medium text-white tracking-tight">
                  {isBalanced
                    ? "Workload distributed fairly across active club contributors."
                    : `${telemetry.overloadedMembers.map((m) => m.userName).join(" & ")} carry disproportionate club hours (${telemetry.overloadedMembers[0]?.pct || 0}% max share).`}
                </h2>
                <p className="text-xs text-neutral-400 leading-relaxed">
                  {isBalanced
                    ? "Assign new tasks to lower-load contributors or monitor weekly thresholds."
                    : "Use 1-Click Rebalance or Delegate on individual tasks to shift hours to lower-load members and prevent burnout."}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0 lg:pl-4">
              {!isBalanced ? (
                <button
                  type="button"
                  onClick={handle1ClickRebalance}
                  disabled={isRebalancing}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-amber-400 text-neutral-950 hover:bg-amber-300 shadow-md transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                >
                  <Zap className="h-4 w-4 fill-black" />
                  <span>{isRebalancing ? "Rebalancing..." : "1-Click Rebalance Tasks"}</span>
                </button>
              ) : (
                <span className="text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-lg flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Balanced</span>
                </span>
              )}
            </div>
          </div>
        </section>

        {/* 2. Four KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[#27272A] bg-[#141416] p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-neutral-400">
              <span className="font-medium tracking-wide">Tracked Roster</span>
              <Users className="h-4 w-4 text-neutral-400" />
            </div>
            <div className="my-3">
              <div className="text-3xl font-semibold tracking-tight text-white font-mono">
                {members.length}
              </div>
              <p className="text-xs text-neutral-400 mt-1">
                {telemetry.activeCount} active • {activeClub.memberCount || members.length} chapter total
              </p>
            </div>
            <div className="w-full bg-[#202024] h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-amber-400 h-full rounded-full"
                style={{ width: `${telemetry.engagementPct}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-[#27272A] bg-[#141416] p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-neutral-400">
              <span className="font-medium tracking-wide">Active Engagement</span>
              <TrendingUp className="h-4 w-4 text-neutral-400" />
            </div>
            <div className="my-3">
              <div className="text-3xl font-semibold tracking-tight text-white font-mono">
                {telemetry.engagementPct}%
              </div>
              <p className="text-xs text-neutral-400 mt-1">Live activity ratio (scoring.js)</p>
            </div>
            <div className="text-[11px] text-emerald-400 flex items-center gap-1 font-medium">
              <span>{telemetry.activeCount} of {members.length} consistently active</span>
            </div>
          </div>

          <div className="rounded-xl border border-[#27272A] bg-[#141416] p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-neutral-400">
              <span className="font-medium tracking-wide">Club Tasks</span>
              <CheckSquare className="h-4 w-4 text-neutral-400" />
            </div>
            <div className="my-3">
              <div className="text-3xl font-semibold tracking-tight text-white font-mono">
                {tasks.length}
              </div>
              <p className="text-xs text-neutral-400 mt-1">
                {telemetry.openTasks.length} open • {tasks.length - telemetry.openTasks.length} completed
              </p>
            </div>
            <div className="text-[11px] text-neutral-400 flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isBalanced ? "bg-emerald-400" : "bg-rose-400"
                }`}
              />
              <span>{evidence.length} submitted proofs</span>
            </div>
          </div>

          <div className="rounded-xl border border-[#27272A] bg-[#141416] p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-neutral-400">
              <span className="font-medium tracking-wide">Dean Trust Score</span>
              <ShieldCheck className="h-4 w-4 text-amber-400" />
            </div>
            <div className="my-3">
              <div className="text-3xl font-semibold tracking-tight text-white font-mono">
                {activeClub.trustScore || 92}
                <span className="text-sm font-normal text-neutral-400"> / 100</span>
              </div>
              <p className="text-xs text-neutral-400 mt-1">
                {activeClub.transparencyTier || "Tier 1 - Gold"}
              </p>
            </div>
            <div className="text-[11px] text-neutral-400 flex items-center justify-between">
              <span>{evidence.filter((e) => e.status === "verified").length} verified proofs</span>
              <span className="text-amber-400 font-medium">Live Audit</span>
            </div>
          </div>
        </section>

        {/* 3. 2-Column Main Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Member Workload Concentration (7 Cols) */}
          <section className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-white tracking-tight">
                  Member Workload Concentration
                </h2>
                <p className="text-xs text-neutral-400">
                  Equal distribution tracker across weekly hours & pending tasks
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAssignModalOpen(true)}
                className="text-xs font-semibold text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Assign New Task</span>
              </button>
            </div>

            <div className="p-5 rounded-xl bg-[#141416] border border-[#27272A] space-y-4">
              {loading ? (
                <p className="text-xs text-neutral-500">Loading member workload...</p>
              ) : telemetry.workloadRows.length === 0 ? (
                <p className="text-xs text-neutral-500">No active members found for this club.</p>
              ) : (
                telemetry.workloadRows.map((member) => {
                  const barColor =
                    member.burnout.riskLevel === "critical"
                      ? "bg-rose-500"
                      : member.burnout.riskLevel === "high"
                      ? "bg-amber-400"
                      : member.burnout.riskLevel === "medium"
                      ? "bg-blue-400"
                      : "bg-emerald-400";
                  return (
                    <div key={member.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-white">{member.userName}</span>
                          <span className="text-neutral-500 text-[11px]">
                            ({member.clubRole}) • {member.hours}h/wk • {member.tasksPending} pending
                          </span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${member.burnout.badgeBg}`}>
                            {member.burnout.riskLevel}
                          </span>
                        </div>
                        <span className="font-mono text-neutral-300 font-semibold">{member.pct}%</span>
                      </div>
                      <div className="w-full bg-[#202024] h-2 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                          style={{ width: `${Math.min(member.pct, 100)}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}

              <div className="pt-3 border-t border-[#202024] flex items-center justify-between text-xs">
                <span className="text-neutral-400">
                  Target threshold: <strong className="text-neutral-200">≤ 30% per contributor</strong>
                </span>
                {!isBalanced && (
                  <button
                    onClick={handle1ClickRebalance}
                    disabled={isRebalancing}
                    className="text-amber-400 hover:underline font-medium text-xs flex items-center gap-1 cursor-pointer"
                  >
                    <span>Auto-Delegate Tasks</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Right Column: Ghost Member Check-ins & Exam Shields (5 Cols) */}
          <section id="ghost-members" className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-white tracking-tight">
                  Member Activity & Ghost Telemetry
                </h2>
                <p className="text-xs text-neutral-400">
                  Live status via attendance, last active date & exam shields
                </p>
              </div>
            </div>

            <div className="space-y-3">
              {telemetry.memberActivity.map((member) => {
                const st = member.inactivity.status;
                const badgeClass =
                  st === "active"
                    ? "text-emerald-400"
                    : st === "on_leave"
                    ? "text-blue-400"
                    : st === "low_activity"
                    ? "text-amber-400"
                    : "text-rose-400";
                return (
                  <div
                    key={member.id}
                    className="p-4 rounded-xl bg-[#141416] border border-[#27272A] flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-neutral-800 border border-[#27272A] flex items-center justify-center text-xs font-semibold text-neutral-200 shrink-0">
                        {getInitials(member.userName)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="text-xs font-medium text-white truncate">{member.userName}</h3>
                          <span className="text-[10px] text-neutral-500 font-mono">
                            {member.attendanceRate}% att
                          </span>
                        </div>
                        <p className={`text-[11px] ${badgeClass} truncate`}>
                          {st.replace("_", " ").toUpperCase()} • {member.inactivity.explanation}
                        </p>
                      </div>
                    </div>
                    {st === "on_leave" ? (
                      <span className="text-[11px] text-neutral-400 font-mono shrink-0">
                        Until {member.leaveDetails?.endDate || "Approved"}
                      </span>
                    ) : st !== "active" ? (
                      <button
                        onClick={() => handleSendCheckIn(member)}
                        className="px-2.5 py-1 rounded bg-[#202024] hover:bg-neutral-700 text-xs text-neutral-200 font-medium transition-colors shrink-0 cursor-pointer"
                      >
                        Send Check-in
                      </button>
                    ) : (
                      <span className="text-[11px] text-emerald-400 font-mono shrink-0">
                        Score {member.contributionScore}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* 4. Club Tasks, Delegation & Submitted Proofs */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white tracking-tight">
                Assigned Tasks, Delegation & Submitted Proofs
              </h2>
              <p className="text-xs text-neutral-400">
                Assign new work, delegate tasks to balance load, and inspect completion screenshots & links.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsAssignModalOpen(true)}
              className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-amber-400 text-black hover:bg-amber-300 transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Assign Task</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {tasks.length === 0 ? (
              <div className="md:col-span-2 p-6 rounded-xl bg-[#141416] border border-[#27272A] text-xs text-neutral-400 text-center">
                No tasks assigned in this club yet. Click &quot;Assign Task&quot; to distribute work.
              </div>
            ) : (
              tasks.map((task) => {
                const isDone = task.status === "completed";
                return (
                  <div
                    key={task.id}
                    className="p-4 rounded-xl bg-[#141416] border border-[#27272A] flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                                isDone
                                  ? "bg-emerald-500/15 text-emerald-400"
                                  : "bg-amber-500/15 text-amber-300"
                              }`}
                            >
                              {task.status.replace("_", " ")}
                            </span>
                            <span className="text-[11px] font-mono text-neutral-400">
                              {task.estimatedHours}h • Due {task.dueDate}
                            </span>
                          </div>
                          <h3 className="text-sm font-semibold text-white mt-1.5">{task.title}</h3>
                        </div>

                        {!isDone && (
                          <button
                            type="button"
                            onClick={() => setTaskToDelegate(task)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#202024] hover:bg-amber-400 hover:text-black text-xs font-medium text-neutral-200 transition-colors shrink-0 cursor-pointer"
                          >
                            <ArrowRightLeft className="h-3 w-3" />
                            <span>Delegate</span>
                          </button>
                        )}
                      </div>

                      <p className="text-xs text-neutral-400 line-clamp-2">{task.description}</p>
                      <p className="text-xs text-neutral-300">
                        Assignee: <strong className="text-white">{task.assigneeName}</strong> ({task.assigneeRole})
                        {task.isDelegated && task.delegatedFrom && (
                          <span className="text-amber-400 ml-2">• Delegated from {task.delegatedFrom}</span>
                        )}
                      </p>

                      {(task.proofScreenshot || task.proofUrl || task.proofNotes) && (
                        <div className="mt-2 p-3 rounded-lg bg-[#0A0A0B] border border-emerald-500/30 space-y-2">
                          <div className="flex items-center justify-between text-[11px] text-emerald-400 font-semibold">
                            <span className="flex items-center gap-1.5">
                              <ImageIcon className="h-3.5 w-3.5" />
                              Completion Proof / Screenshot Attached
                            </span>
                            {task.proofUrl && (
                              <a
                                href={task.proofUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-amber-400 hover:underline"
                              >
                                <span>Open Link</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                          {task.proofScreenshot && (
                            <img
                              src={task.proofScreenshot}
                              alt={`Proof for ${task.title}`}
                              className="h-28 w-full object-cover rounded-md border border-[#27272A]"
                            />
                          )}
                          {task.proofNotes && (
                            <p className="text-[11px] text-neutral-400">{task.proofNotes}</p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Assign Task Modal */}
      <AssignTaskModal
        clubId={activeClub.id}
        clubName={activeClub.name}
        members={members}
        isOpen={isAssignModalOpen}
        onClose={() => setIsAssignModalOpen(false)}
        onSuccess={() => {
          showToast("Task assigned! Member workload & notifications updated.");
          fetchData(selectedClubId);
        }}
      />

      {/* Delegate / Rebalance Task Modal */}
      <DelegateTaskModal
        task={taskToDelegate}
        members={members}
        isOpen={Boolean(taskToDelegate)}
        onClose={() => setTaskToDelegate(null)}
        onSuccess={() => {
          showToast("Task delegated and workload rebalanced!");
          setTaskToDelegate(null);
          fetchData(selectedClubId);
        }}
      />
    </div>
  );
}
