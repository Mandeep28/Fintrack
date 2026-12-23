import { generateObject } from "ai";
import * as z from "zod";
import { getAIProviderModel } from "@/lib/ai-provider";

export interface FinancialAggregateData {
  currentMonthTotal: number;
  previousMonthTotal: number;
  monthlyIncome: number;
  savingsRatePct: number | null;
  topCategories: Array<{
    name: string;
    spent: number;
    budget: number | null;
    status: "normal" | "warning" | "exceeded" | "no_budget";
  }>;
  goalsFundedThisMonth: number;
  activeGoalsCount: number;
  budgetDisciplineScore: number; // max 40
  savingsVelocityScore: number; // max 30
  spendingStabilityScore: number; // max 30
  baseScore: number; // max 100
}

export interface FinancialInsightResult {
  score: number;
  tier: "Excellent" | "Good" | "Needs Attention" | "High Risk";
  pillars: {
    budgetDiscipline: number;
    savingsVelocity: number;
    spendingStability: number;
  };
  summary: string;
  insights: string[];
  isAI: boolean;
}

const financialInsightSchema = z.object({
  score: z.number().min(0).max(100),
  tier: z.enum(["Excellent", "Good", "Needs Attention", "High Risk"]),
  summary: z.string(),
  insights: z.array(z.string()).min(1).max(4),
});

function getTier(score: number): "Excellent" | "Good" | "Needs Attention" | "High Risk" {
  if (score >= 85) return "Excellent";
  if (score >= 70) return "Good";
  if (score >= 50) return "Needs Attention";
  return "High Risk";
}

function generateAlgorithmicFallback(data: FinancialAggregateData): FinancialInsightResult {
  const score = Math.min(100, Math.max(0, Math.round(data.baseScore)));
  const tier = getTier(score);

  const insights: string[] = [];

  // Insight 1: Month-over-month comparison
  if (data.previousMonthTotal > 0) {
    const diff = data.currentMonthTotal - data.previousMonthTotal;
    const pct = Math.abs(Math.round((diff / data.previousMonthTotal) * 100));
    if (diff < 0) {
      insights.push(`Overall spending is down ${pct}% compared to last month — excellent budget discipline!`);
    } else if (diff > 0) {
      insights.push(`Overall spending is up ${pct}% compared to last month. Watch discretionary categories.`);
    } else {
      insights.push("Your spending is perfectly steady and tracking alongside last month's pace.");
    }
  } else {
    insights.push(`You have tracked ₹${data.currentMonthTotal.toFixed(2)} in total expenses so far this month.`);
  }

  // Insight 2: Category budget compliance
  const exceededCategories = data.topCategories.filter((c) => c.status === "exceeded");
  const totalBudgetCategories = data.topCategories.filter((c) => c.budget !== null).length;

  if (exceededCategories.length > 0) {
    const names = exceededCategories.map((c) => c.name).join(", ");
    insights.push(`Spending limit exceeded in ${names}. Consider trimming non-essential purchases.`);
  } else if (totalBudgetCategories > 0) {
    insights.push(`All ${totalBudgetCategories} budgeted categories are within safe spending thresholds.`);
  } else {
    insights.push("Create custom category limits to monitor spending caps and prevent budget overruns.");
  }

  // Insight 3: Goal contributions & savings velocity
  if (data.monthlyIncome > 0 && data.savingsRatePct !== null) {
    const netSaved = data.monthlyIncome - data.currentMonthTotal;
    if (netSaved >= 0) {
      insights.push(
        `You have a ${Math.round(data.savingsRatePct)}% savings rate this month (₹${netSaved.toFixed(2)} net saved from ₹${data.monthlyIncome.toFixed(2)} income).`
      );
    } else {
      insights.push(
        `Expenses exceed your ₹${data.monthlyIncome.toFixed(2)} monthly income by ₹${Math.abs(netSaved).toFixed(2)}. Trim discretionary spending.`
      );
    }
  } else if (data.goalsFundedThisMonth > 0) {
    insights.push(
      `You funded ₹${data.goalsFundedThisMonth.toFixed(2)} across ${data.activeGoalsCount} active savings goals this month.`
    );
  } else if (data.activeGoalsCount > 0) {
    insights.push(`You have ${data.activeGoalsCount} active goals. Allocate a small contribution to maintain momentum.`);
  } else {
    insights.push("Log your monthly income or set up a savings goal to track your true savings rate.");
  }

  let summary = "";
  if (score >= 85) {
    summary = "Outstanding financial momentum! Your expenses are well-controlled and savings velocity is strong.";
  } else if (score >= 70) {
    summary = "Solid financial balance this month. Your core budget categories remain on track with healthy discipline.";
  } else if (score >= 50) {
    summary = "Moderate financial volatility detected. Several categories require closer attention to prevent overspending.";
  } else {
    summary = "High spending alert this month. Budget limits have been surpassed in key areas—take corrective steps.";
  }

  return {
    score,
    tier,
    pillars: {
      budgetDiscipline: data.budgetDisciplineScore,
      savingsVelocity: data.savingsVelocityScore,
      spendingStability: data.spendingStabilityScore,
    },
    summary,
    insights: insights.slice(0, 3),
    isAI: false,
  };
}

export async function generateFinancialInsights(data: FinancialAggregateData): Promise<FinancialInsightResult> {
  const aiConfig = getAIProviderModel();
  if (!aiConfig) {
    return generateAlgorithmicFallback(data);
  }

  try {
    const promptPayload = {
      currency: "INR (₹)",
      monthlyIncome: Number(data.monthlyIncome.toFixed(2)),
      currentMonthSpent: Number(data.currentMonthTotal.toFixed(2)),
      savingsRatePct: data.savingsRatePct !== null ? Number(data.savingsRatePct.toFixed(1)) : null,
      previousMonthSpent: Number(data.previousMonthTotal.toFixed(2)),
      topCategories: data.topCategories.map((c) => ({
        category: c.name,
        spent: Number(c.spent.toFixed(2)),
        budget: c.budget,
        status: c.status,
      })),
      goalsFundedThisMonth: Number(data.goalsFundedThisMonth.toFixed(2)),
      activeGoalsCount: data.activeGoalsCount,
      baselineCalculatedScore: Math.round(data.baseScore),
    };

    const { object } = await generateObject({
      model: aiConfig.model,
      schema: financialInsightSchema,
      system: `You are FinTrack AI, an encouraging and razor-sharp personal finance advisor.
Analyze the user's monthly spending numbers.
CRITICAL: All currency amounts are strictly in Indian Rupees (₹ / INR). Always use the ₹ symbol when referencing money and NEVER use $ or USD.
Return a score (0-100), tier, a concise 2-sentence summary, and 3 actionable insights.`,
      prompt: `Here is the financial data for this month:\n${JSON.stringify(promptPayload)}`,
      temperature: 0.3,
      abortSignal: AbortSignal.timeout(10000),
    });

    const finalScore = Math.min(100, Math.max(0, Math.round(object.score)));

    return {
      score: finalScore,
      tier: object.tier || getTier(finalScore),
      pillars: {
        budgetDiscipline: data.budgetDisciplineScore,
        savingsVelocity: data.savingsVelocityScore,
        spendingStability: data.spendingStabilityScore,
      },
      summary: object.summary,
      insights: object.insights.slice(0, 3),
      isAI: true,
    };
  } catch (error) {
    console.error("Failed to generate AI financial insights, falling back to algorithm:", error);
    return generateAlgorithmicFallback(data);
  }
}
