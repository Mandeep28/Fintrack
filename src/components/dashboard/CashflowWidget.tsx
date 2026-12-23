"use client";

import { Wallet, TrendingUp, TrendingDown, PlusCircle, Trash2 } from "lucide-react";
import { formatCurrency, formatDate, cn } from "@/lib/utils";

interface IncomeEntry {
  id: string;
  amount: number;
  source: string;
  note: string | null;
  date: string;
}

interface CashflowWidgetProps {
  totalIncome: number;
  totalSpent: number;
  incomes: IncomeEntry[];
  onAddIncome: () => void;
  onDeleteIncome: (id: string) => void;
}

export default function CashflowWidget({
  totalIncome,
  totalSpent,
  incomes,
  onAddIncome,
  onDeleteIncome,
}: CashflowWidgetProps) {
  const netSavings = totalIncome - totalSpent;
  const savingsRate =
    totalIncome > 0 ? Math.round(((totalIncome - totalSpent) / totalIncome) * 100) : null;

  return (
    <div className="bg-card border border-border rounded-2xl p-5 sm:p-6 shadow-xs space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-foreground flex items-center gap-2">
            <Wallet className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-500" />
            Monthly Cashflow &amp; Savings Rate
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Track your real net savings by comparing monthly income against expenses.
          </p>
        </div>

        <button
          type="button"
          onClick={onAddIncome}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 text-xs font-bold transition-all cursor-pointer"
        >
          <PlusCircle className="w-3.5 h-3.5" />
          <span>Add Income</span>
        </button>
      </div>

      {/* Summary Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-secondary/40 border border-border/60 rounded-xl p-3.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Monthly Income
          </span>
          <p className="text-lg sm:text-xl font-black text-emerald-500 mt-1">
            {formatCurrency(totalIncome)}
          </p>
        </div>

        <div className="bg-secondary/40 border border-border/60 rounded-xl p-3.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Net Cashflow
          </span>
          <p
            className={cn(
              "text-lg sm:text-xl font-black mt-1 flex items-center gap-1.5",
              netSavings >= 0 ? "text-foreground" : "text-rose-500"
            )}
          >
            {netSavings >= 0 ? (
              <TrendingUp className="w-4 h-4 text-emerald-500" />
            ) : (
              <TrendingDown className="w-4 h-4 text-rose-500" />
            )}
            {formatCurrency(netSavings)}
          </p>
        </div>

        <div className="bg-secondary/40 border border-border/60 rounded-xl p-3.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Real Savings Rate
          </span>
          <p className="text-lg sm:text-xl font-black text-primary mt-1">
            {savingsRate !== null ? `${savingsRate}%` : "—"}
          </p>
        </div>
      </div>

      {/* Recent Income Entries */}
      {incomes.length > 0 && (
        <div className="space-y-2 pt-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            This Month&apos;s Income Entries
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {incomes.slice(0, 6).map((inc) => (
              <div
                key={inc.id}
                className="flex items-center justify-between gap-2 bg-secondary/30 border border-border/50 rounded-xl px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-foreground truncate">
                    {inc.source}
                    {inc.note ? ` • ${inc.note}` : ""}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {formatDate(inc.date)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-extrabold text-emerald-500">
                    +{formatCurrency(inc.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteIncome(inc.id)}
                    className="p-1 text-muted-foreground hover:text-rose-500 rounded-lg transition-colors cursor-pointer"
                    title="Delete income"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
