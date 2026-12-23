import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import * as z from "zod";
import { startOfMonth, endOfMonth, parseISO } from "date-fns";

export const INCOME_SOURCES = [
  "Salary",
  "Freelance",
  "Bonus",
  "Investment",
  "Refund",
  "Other",
] as const;

const incomeSchema = z.object({
  amount: z.number().positive("Amount must be positive"),
  source: z.string().trim().min(1, "Source is required").max(50),
  note: z.string().trim().max(300).optional().nullable(),
  date: z
    .string()
    .transform((val) => new Date(val))
    .refine((d) => !isNaN(d.getTime()), "Invalid date format"),
});

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const monthParam = searchParams.get("month"); // Optional YYYY-MM

    const where: { userId: string; date?: { gte: Date; lte: Date } } = {
      userId: session.user.id,
    };

    if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
      const monthDate = parseISO(`${monthParam}-01`);
      where.date = {
        gte: startOfMonth(monthDate),
        lte: endOfMonth(monthDate),
      };
    }

    const [incomes, totalSum] = await Promise.all([
      prisma.income.findMany({
        where,
        orderBy: { date: "desc" },
      }),
      prisma.income.aggregate({
        where,
        _sum: { amount: true },
      }),
    ]);

    return NextResponse.json({
      incomes: incomes.map((i) => ({
        ...i,
        amount: Number(i.amount),
      })),
      totalIncome: Number(totalSum._sum.amount || 0),
    });
  } catch (error) {
    console.error("GET /api/income error:", error);
    return NextResponse.json({ message: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { amount, source, note, date } = incomeSchema.parse(body);

    const income = await prisma.income.create({
      data: {
        userId: session.user.id,
        amount,
        source,
        note: note || null,
        date,
      },
    });

    return NextResponse.json(
      {
        ...income,
        amount: Number(income.amount),
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ message: error.issues[0].message }, { status: 400 });
    }
    console.error("POST /api/income error:", error);
    return NextResponse.json({ message: "Internal Server Error" }, { status: 500 });
  }
}
