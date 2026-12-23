"use client";

import { useState } from "react";
import axios from "axios";
import { Loader2, Wallet } from "lucide-react";
import { toast } from "sonner";

const INCOME_SOURCES = [
  "Salary",
  "Freelance",
  "Bonus",
  "Investment",
  "Refund",
  "Other",
] as const;

interface AddIncomeFormProps {
  onSuccess: () => void;
}

export default function AddIncomeForm({ onSuccess }: AddIncomeFormProps) {
  const [amount, setAmount] = useState("");
  const [source, setSource] = useState<string>("Salary");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseFloat(amount);
    if (!numericAmount || numericAmount <= 0) {
      toast.error("Please enter a valid positive amount");
      return;
    }

    setLoading(true);
    try {
      await axios.post("/api/income", {
        amount: numericAmount,
        source,
        note: note.trim() || null,
        date,
      });
      toast.success("Income logged successfully!");
      onSuccess();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to log income");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
          Amount (₹)
        </label>
        <div className="relative">
          <span className="absolute left-3.5 top-2.5 text-muted-foreground font-bold text-sm">
            ₹
          </span>
          <input
            type="number"
            step="0.01"
            min="1"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="50000"
            className="w-full bg-secondary/50 border border-border rounded-xl pl-8 pr-4 py-2.5 text-sm font-bold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
            Source
          </label>
          <select
            value={source}
            onChange={(e) => setSource(e.target.value)}
            className="w-full bg-secondary/50 border border-border rounded-xl px-3.5 py-2.5 text-sm font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 cursor-pointer"
          >
            {INCOME_SOURCES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
            Date
          </label>
          <input
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full bg-secondary/50 border border-border rounded-xl px-3.5 py-2.5 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
          Note (Optional)
        </label>
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Monthly salary, freelance milestone"
          className="w-full bg-secondary/50 border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold py-3 rounded-xl shadow-lg shadow-emerald-600/20 transition-all flex items-center justify-center gap-2 text-sm cursor-pointer"
      >
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <>
            <Wallet className="w-4 h-4" />
            Save Income
          </>
        )}
      </button>
    </form>
  );
}
