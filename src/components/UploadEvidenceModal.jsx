"use client";
import React, { useState, useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { X, Upload, ShieldAlert, Image as ImageIcon, CheckCircle2 } from "lucide-react";

function compressImageFile(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (event) => {
            const img = new window.Image();
            img.onload = () => {
                const maxWidth = 900;
                const scale = img.width > maxWidth ? maxWidth / img.width : 1;
                const canvas = document.createElement("canvas");
                canvas.width = Math.round(img.width * scale);
                canvas.height = Math.round(img.height * scale);
                const ctx = canvas.getContext("2d");
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL("image/jpeg", 0.78));
            };
            img.onerror = reject;
            img.src = event.target.result;
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

export default function UploadEvidenceModal({ clubId, clubName, task = null, tasks = [], isOpen, onClose, onSuccess, }) {
    const { currentUser } = useAuth();
    const [selectedTaskId, setSelectedTaskId] = useState(task?.id || "");
    const [title, setTitle] = useState(task ? `Task Proof: ${task.title}` : "");
    const [description, setDescription] = useState("");
    const [category, setCategory] = useState(task ? "Task Deliverable Proof" : "Technical Workshop");
    const [attendanceCount, setAttendanceCount] = useState(task ? 1 : 35);
    const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
    const [reportUrl, setReportUrl] = useState("");
    const [mediaUrl, setMediaUrl] = useState("https://images.unsplash.com/photo-1531482615713-2afd69097998?w=800&auto=format&fit=crop&q=80");
    const [uploadedScreenshot, setUploadedScreenshot] = useState("");
    const [screenshotName, setScreenshotName] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        if (task) {
            setSelectedTaskId(task.id);
            setTitle(`Task Proof: ${task.title}`);
            setCategory("Task Deliverable Proof");
            setAttendanceCount(1);
        } else {
            setSelectedTaskId("");
        }
    }, [task, isOpen]);

    if (!isOpen)
        return null;

    const linkedTask = task || tasks.find((t) => t.id === selectedTaskId) || null;
    const effectiveClubId = linkedTask?.clubId || clubId;
    const effectiveClubName = linkedTask?.clubName || clubName;

    const handleFileChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file)
            return;
        if (!file.type.startsWith("image/")) {
            setError("Please select an image file (PNG, JPG, WebP) for screenshot proof.");
            return;
        }
        try {
            setError("");
            const dataUrl = await compressImageFile(file);
            setUploadedScreenshot(dataUrl);
            setScreenshotName(file.name);
        }
        catch {
            setError("Could not read screenshot image. Please try another file or paste an image URL.");
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!title.trim() || !description.trim()) {
            setError("Please provide title and activity description.");
            return;
        }
        setIsSubmitting(true);
        setError("");
        try {
            const finalMedia = uploadedScreenshot || mediaUrl;
            const res = await fetch("/api/evidence", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    clubId: effectiveClubId,
                    clubName: effectiveClubName,
                    taskId: linkedTask?.id || undefined,
                    taskTitle: linkedTask?.title || undefined,
                    title,
                    description,
                    category,
                    date,
                    attendanceCount,
                    mediaUrls: finalMedia ? [finalMedia] : [],
                    reportUrl: reportUrl || undefined,
                    submittedBy: currentUser?.id || "user-1",
                    submittedByName: currentUser?.name || "Club Member",
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || "Failed to submit evidence");
            }
            onSuccess?.(data.evidence);
            onClose();
        }
        catch (err) {
            setError(err.message || "Failed to submit evidence");
        }
        finally {
            setIsSubmitting(false);
        }
    };
    return (<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md animate-in fade-in">
      <div className="relative w-full max-w-lg rounded-3xl border border-[#d97706]/40 bg-[#12151c] p-6 shadow-2xl text-slate-100 sm:p-7">
        <button onClick={onClose} className="absolute top-5 right-5 rounded-full p-1.5 text-slate-400 hover:bg-[#1a1f2c] hover:text-white transition-colors">
          <X className="h-5 w-5"/>
        </button>

        <div className="border-b border-[#d97706]/20 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-2xl badge-gold">
              <Upload className="h-4 w-4 text-[#fbbf24]"/>
            </span>
            <div>
              <h3 className="text-base font-bold text-white">
                {linkedTask ? "Submit Task Completion Proof" : "Submit Verified Activity Evidence"}
              </h3>
              <p className="text-xs text-slate-400">
                {effectiveClubName} • Public Transparency Ledger
              </p>
            </div>
          </div>
        </div>

        {error && (<div className="mt-3 flex items-center gap-2 rounded-xl bg-red-950/40 border border-red-500/40 p-2.5 text-xs text-red-300">
            {error}
          </div>)}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5 max-h-[75vh] overflow-y-auto pr-1">
          {!task && tasks && tasks.length > 0 && (<div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Link to Assigned Task (Optional)
              </label>
              <select value={selectedTaskId} onChange={(e) => {
                const nextId = e.target.value;
                setSelectedTaskId(nextId);
                const found = tasks.find((t) => t.id === nextId);
                if (found) {
                    setTitle(`Task Proof: ${found.title}`);
                    setCategory("Task Deliverable Proof");
                    setAttendanceCount(1);
                }
            }} className="w-full rounded-xl border border-[#d97706]/25 bg-[#0b0d12] p-2.5 text-xs text-white focus:border-[#f59e0b] focus:outline-none">
                <option value="">General Club / Event Evidence</option>
                {tasks.map((t) => (<option key={t.id} value={t.id}>
                    {t.title} ({t.clubName}) — {t.status}
                  </option>))}
              </select>
            </div>)}

          {linkedTask && (<div className="rounded-xl bg-emerald-950/30 border border-emerald-500/30 p-2.5 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400"/>
              <span>
                Linked Task: <strong>{linkedTask.title}</strong> (submitting proof will mark this task completed)
              </span>
            </div>)}

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Event or Activity Title
            </label>
            <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. AI Prompt Engineering & API Workshop" className="w-full rounded-xl border border-[#d97706]/25 bg-[#0b0d12] p-2.5 text-xs text-white focus:border-[#f59e0b] focus:outline-none placeholder:text-slate-500"/>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Category
              </label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-xl border border-[#d97706]/25 bg-[#0b0d12] p-2.5 text-xs text-white focus:border-[#f59e0b] focus:outline-none">
                <option value="Task Deliverable Proof">Task Deliverable Proof</option>
                <option value="Technical Workshop">Technical Workshop</option>
                <option value="Campus Hackathon">Campus Hackathon</option>
                <option value="Guest Lecture">Guest Lecture</option>
                <option value="Sprint / Code Review">Sprint / Code Review</option>
                <option value="Community Initiative">Community Initiative</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Verified Attendee Count
              </label>
              <input type="number" min={1} value={attendanceCount} onChange={(e) => setAttendanceCount(Number(e.target.value))} className="w-full rounded-xl border border-[#d97706]/25 bg-[#0b0d12] p-2.5 text-xs text-white focus:border-[#f59e0b] focus:outline-none"/>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Evidence Summary & Deliverables
            </label>
            <textarea required rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe what was accomplished, deliverables completed, and verification notes..." className="w-full rounded-xl border border-[#d97706]/25 bg-[#0b0d12] p-2.5 text-xs text-white focus:border-[#f59e0b] focus:outline-none placeholder:text-slate-500"/>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Upload Screenshot Proof (PNG / JPG)
            </label>
            <label className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-[#d97706]/40 bg-[#0b0d12] px-3 py-2.5 text-xs text-slate-300 hover:border-[#f59e0b] cursor-pointer transition-colors">
              <span className="flex items-center gap-2 truncate">
                <ImageIcon className="h-4 w-4 text-[#fbbf24] shrink-0"/>
                <span className="truncate">{screenshotName || "Choose screenshot image from your device..."}</span>
              </span>
              <span className="px-2 py-0.5 rounded bg-[#d97706]/20 text-[#fbbf24] text-[10px] font-bold shrink-0">Browse</span>
              <input type="file" accept="image/*" onChange={handleFileChange} className="hidden"/>
            </label>
            {uploadedScreenshot && (<div className="mt-2 relative h-28 rounded-xl overflow-hidden border border-[#d97706]/30">
                <img src={uploadedScreenshot} alt="Screenshot preview" className="w-full h-full object-cover"/>
                <button type="button" onClick={() => { setUploadedScreenshot(""); setScreenshotName(""); }} className="absolute top-1.5 right-1.5 rounded-full bg-black/70 px-2 py-0.5 text-[10px] text-white hover:bg-black">
                  Remove
                </button>
              </div>)}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Or Photographic / Screenshot URL
            </label>
            <input type="url" value={mediaUrl} onChange={(e) => setMediaUrl(e.target.value)} placeholder="https://..." className="w-full rounded-xl border border-[#d97706]/25 bg-[#0b0d12] p-2.5 text-xs text-white focus:border-[#f59e0b] focus:outline-none placeholder:text-slate-500"/>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Repository / Report / Drive Link (Optional)
            </label>
            <input type="url" value={reportUrl} onChange={(e) => setReportUrl(e.target.value)} placeholder="https://github.com/... or Google Drive link" className="w-full rounded-xl border border-[#d97706]/25 bg-[#0b0d12] p-2.5 text-xs text-white focus:border-[#f59e0b] focus:outline-none placeholder:text-slate-500"/>
          </div>

          <div className="rounded-xl bg-[#d97706]/10 border border-[#d97706]/30 p-3 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-[#fbbf24]">
              <ShieldAlert className="h-3.5 w-3.5 text-[#f59e0b]"/> Administrative Audit Workflow
            </div>
            <p className="mt-1 text-[11px] text-amber-200/80">
              Submissions enter the ledger as <strong>Unverified</strong> until reviewed and authenticated by university administration. This prevents exaggerated claims.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-[#d97706]/30 bg-[#0b0d12] px-4 py-2 text-xs font-medium text-slate-300 hover:bg-[#1a1f2c] hover:text-white transition-colors cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={isSubmitting} className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 btn-gold px-5 py-2.5 text-xs font-bold text-slate-950 shadow-md disabled:opacity-50 cursor-pointer">
              <Upload className="h-3.5 w-3.5"/>
              {isSubmitting ? "Submitting..." : "Submit Proof for Audit"}
            </button>
          </div>
        </form>
      </div>
    </div>);
}
