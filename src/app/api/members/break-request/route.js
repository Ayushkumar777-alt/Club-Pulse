import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
    try {
        const leaves = db.getLeaveRequests();
        return NextResponse.json({ success: true, leaves });
    }
    catch (error) {
        return NextResponse.json({ success: false, error: "Failed to fetch leave requests" }, { status: 500 });
    }
}

export async function POST(request) {
    try {
        const body = await request.json();
        const { userId, clubId, clubName, memberName, memberEmail, reason, endDate } = body;
        if (!clubId || !reason || !endDate) {
            return NextResponse.json({ success: false, error: "Missing required break request details (club, reason, endDate)" }, { status: 400 });
        }
        const result = db.requestLeaveOfAbsence(
            userId || "user-1",
            clubId,
            reason,
            endDate,
            memberName,
            clubName,
            memberEmail
        );
        return NextResponse.json({
            success: true,
            message: "Temporary break approved and recorded. You will not be flagged as inactive.",
            membership: result.membership,
            leave: result.leave,
        });
    }
    catch (error) {
        return NextResponse.json({ success: false, error: "Failed to process break request" }, { status: 500 });
    }
}

export async function PATCH(request) {
    try {
        const body = await request.json();
        const { id, action, reviewerName } = body;
        if (!id || !action) {
            return NextResponse.json({ success: false, error: "Missing leave id or action" }, { status: 400 });
        }
        const updated = db.updateLeaveStatus(id, action, reviewerName);
        if (!updated) {
            return NextResponse.json({ success: false, error: "Leave request not found" }, { status: 404 });
        }
        return NextResponse.json({ success: true, leave: updated });
    }
    catch (error) {
        return NextResponse.json({ success: false, error: "Failed to update leave request" }, { status: 500 });
    }
}
