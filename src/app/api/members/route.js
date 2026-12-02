import { NextResponse } from "next/server";
import { db } from "@/lib/db";
export async function GET(request) {
    try {
        const { searchParams } = new URL(request.url);
        const clubId = searchParams.get("clubId");
        const userId = searchParams.get("userId");
        let members = db.getMemberships();
        if (clubId) {
            members = members.filter((m) => m.clubId === clubId);
        }
        if (userId) {
            members = members.filter((m) => m.userId === userId);
        }
        return NextResponse.json({ success: true, members });
    }
    catch (error) {
        return NextResponse.json({ success: false, error: "Failed to fetch members" }, { status: 500 });
    }
}
export async function PATCH(request) {
    try {
        const body = await request.json();
        const { id, action, note, leaderName } = body;
        if (!id) {
            return NextResponse.json({ success: false, error: "Missing member ID" }, { status: 400 });
        }
        if (action === "send_reminder") {
            const updated = db.sendCheckInReminder(id, note, leaderName);
            if (!updated) {
                return NextResponse.json({ success: false, error: "Member not found" }, { status: 404 });
            }
            return NextResponse.json({
                success: true,
                message: "Friendly check-in reminder sent successfully.",
                member: updated,
            });
        }
        const updated = db.updateMembership(id, body);
        return NextResponse.json({ success: true, member: updated });
    }
    catch (error) {
        return NextResponse.json({ success: false, error: "Failed to update member" }, { status: 500 });
    }
}
