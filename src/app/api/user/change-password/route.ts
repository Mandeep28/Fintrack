import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import * as z from "zod";
import {
  checkRateLimit,
  rateLimitResponse,
  isLockedOut,
  recordFailedAttempt,
  clearFailedAttempts,
} from "@/lib/rate-limit";

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().min(8, "New password must be at least 8 characters"),
});

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user || !session.user.id) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const userId = session.user.id;
    const rateCheck = checkRateLimit(`change_password:${userId}`, {
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (!rateCheck.success) {
      return rateLimitResponse(rateCheck.reset);
    }

    const lockoutKey = `change_password_failed:${userId}`;
    const lockoutStatus = isLockedOut(lockoutKey);
    if (lockoutStatus.locked) {
      const waitSeconds = Math.max(1, Math.ceil((lockoutStatus.lockedUntil - Date.now()) / 1000));
      return NextResponse.json(
        { message: `Too many failed attempts. Try again in ${waitSeconds} seconds.` },
        { status: 429 }
      );
    }

    const body = await req.json();
    const { currentPassword, newPassword } = changePasswordSchema.parse(body);

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user || !user.password) {
      return NextResponse.json({ message: "User not found" }, { status: 404 });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      const attempt = recordFailedAttempt(lockoutKey, 5, 15 * 60 * 1000);
      if (attempt.locked) {
        return NextResponse.json(
          { message: "Too many failed attempts. Password change locked for 15 minutes." },
          { status: 429 }
        );
      }
      return NextResponse.json(
        { message: "Current password is incorrect" },
        { status: 400 }
      );
    }

    clearFailedAttempts(lockoutKey);
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await prisma.user.update({
      where: { id: user.id },
      data: { password: hashedPassword },
    });

    return NextResponse.json({ message: "Password updated successfully" });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ message: error.issues[0].message }, { status: 400 });
    }
    console.error("Change password error:", error);
    return NextResponse.json({ message: "Internal Server Error" }, { status: 500 });
  }
}
