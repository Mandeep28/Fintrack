import { prisma } from "@/lib/prisma";
import { generateObject } from "ai";
import * as z from "zod";
import { getAIProviderModel } from "@/lib/ai-provider";

export const STANDARD_CATEGORIES = [
  "Food",
  "Travel",
  "Bills & Utilities",
  "Shopping",
  "Entertainment",
  "Health",
  "Other",
] as const;

export type StandardCategory = (typeof STANDARD_CATEGORIES)[number];

export const DEFAULT_SYSTEM_KEYWORDS: Record<Exclude<StandardCategory, "Other">, string[]> = {
  "Bills & Utilities": [
    "youtube premium", "yt premium", "subscription", "subscriptions",
    "rent", "room rent", "flat rent", "pg", "maintenance", "electricity", "bijli", "power",
    "water", "wifi", "broadband", "internet", "recharge", "jio", "airtel", "vi", "bsnl",
    "cylinder", "gas cylinder", "lpg", "gas", "maid", "cook", "bill", "bills", "society"
  ],
  Food: [
    "dinner", "lunch", "breakfast", "brunch", "snack", "snacks", "food", "meal", "meals",
    "biryani", "pizza", "burger", "dosa", "roti", "thali", "momo", "momos", "roll", "rolls",
    "maggi", "sandwich", "noodles", "paneer", "chicken", "sweets", "bakery", "bread",
    "ice cream", "icecream", "dessert", "kulfi", "fruit", "fruits", "apple", "banana", "mango",
    "swiggy", "zomato", "eatclub", "mcdonalds", "mcd", "kfc", "dominos", "subway", "haldiram", "burger king",
    "chai", "tea", "coffee", "cafe", "café", "starbucks", "ccds", "tapri", "sutta",
    "grocery", "groceries", "dmart", "d-mart", "zepto", "blinkit", "instamart", "bigbasket",
    "milk", "curd", "dahi", "egg", "eggs", "vegetables", "veggies", "sabzi", "rice",
    "dal", "atta", "oil", "masala", "biscuit", "water jar", "bisleri"
  ],
  Travel: [
    "rapido", "uber", "ola", "auto", "cab", "taxi", "rickshaw", "metro", "bus", "train",
    "irctc", "railway", "ticket", "tickets", "train ticket", "bus ticket", "flight", "indigo", "air india", "fare",
    "petrol", "diesel", "cng", "fuel", "hpcl", "bpcl", "iocl", "shell", "toll", "fastag",
    "parking", "puncture", "service", "mechanic", "vehicle", "bike", "scooter", "car"
  ],
  Shopping: [
    "amazon", "flipkart", "myntra", "meesho", "ajio", "zudio", "trends", "pantaloons", "westside",
    "max", "h&m", "zara", "decathlon", "ikea", "clothes", "clothing", "shirt", "pants",
    "tshirt", "t-shirt", "jeans", "shoes", "footwear", "shopping", "dress", "jacket",
    "electronics", "gadget", "charger", "cable", "earphones", "headphones", "mobile", "laptop",
    "watch", "book", "books", "bag", "stationery"
  ],
  Entertainment: [
    "movie", "movies", "cinema", "theatre", "theater", "pvr", "inox", "film",
    "netflix", "prime", "hotstar", "disney", "spotify", "youtube",
    "game", "gaming", "steam", "playstation", "ps5", "xbox",
    "party", "club", "outing", "concert", "show", "trip", "beer", "wine", "drinks", "liquor"
  ],
  Health: [
    "health insurance", "insurance", "mediclaim", "policy", "medical",
    "health", "checkup", "therapy", "consultation",
    "medicine", "medicines", "pharmacy", "apollo", "pharmeasy", "1mg", "chemist", "doctor",
    "clinic", "hospital", "dental", "dentist", "gym", "fitness", "protein", "supplement",
    "blood test", "lab", "tablets", "syrup"
  ],
};

function matchesKeyword(text: string, kw: string): boolean {
  const cleanKw = kw.toLowerCase().trim();
  if (!cleanKw) return false;
  if (cleanKw.includes(" ") || cleanKw.includes("-")) {
    return text.includes(cleanKw);
  }
  const regex = new RegExp(`\\b${cleanKw}\\b`, "i");
  return regex.test(text);
}

/**
 * Seeds default system global keywords if they do not exist yet.
 */
export async function seedSystemKeywordsIfEmpty() {
  try {
    const existingCount = await prisma.categoryKeyword.count({
      where: { source: "SYSTEM" },
    });

    if (existingCount > 0) return;

    const records: Array<{ keyword: string; category: string; source: string; userId: null }> = [];

    for (const [category, keywords] of Object.entries(DEFAULT_SYSTEM_KEYWORDS)) {
      for (const kw of keywords) {
        const clean = kw.toLowerCase().trim();
        if (clean) {
          records.push({
            keyword: clean,
            category,
            source: "SYSTEM",
            userId: null,
          });
        }
      }
    }

    if (records.length > 0) {
      await prisma.categoryKeyword.createMany({
        data: records,
        skipDuplicates: true,
      });
      console.log(`Seeded ${records.length} system category keywords into database.`);
    }
  } catch (err) {
    console.error("Failed to seed system keywords:", err);
  }
}

export interface MatchedCategoryResult {
  category: string;
  matchedKeyword: string;
  source: "USER" | "SYSTEM" | "AI";
}

export interface LoadedKeywords {
  userKeywords: Array<{ keyword: string; category: string }>;
  systemKeywords: Array<{ keyword: string; category: string }>;
  aiKeywords: Array<{ keyword: string; category: string }>;
}

/**
 * Pre-loads all keywords for the user in a SINGLE parallel batch query.
 * Allows instant, zero-delay in-memory matching for 2,000+ entries.
 */
export async function preloadKeywordsForUser(userId: string): Promise<LoadedKeywords> {
  await seedSystemKeywordsIfEmpty();

  const [userKeywords, systemKeywords, aiKeywords] = await Promise.all([
    // 1. User manual keywords
    prisma.categoryKeyword.findMany({
      where: { userId, source: "USER" },
      select: { keyword: true, category: true },
    }),
    // 2. System default keywords
    prisma.categoryKeyword.findMany({
      where: { userId: null, source: "SYSTEM" },
      select: { keyword: true, category: true },
    }),
    // 3. AI background learned keywords
    prisma.categoryKeyword.findMany({
      where: {
        source: "AI",
        OR: [{ userId: null }, { userId }],
      },
      select: { keyword: true, category: true },
    }),
  ]);

  const sortByLength = (a: { keyword: string }, b: { keyword: string }) => b.keyword.length - a.keyword.length;
  userKeywords.sort(sortByLength);
  systemKeywords.sort(sortByLength);
  aiKeywords.sort(sortByLength);

  return { userKeywords, systemKeywords, aiKeywords };
}

/**
 * Fast in-memory category matcher against preloaded keywords.
 */
export function matchCategoryFromLoadedKeywords(
  text: string,
  loaded: LoadedKeywords
): MatchedCategoryResult | null {
  if (!text) return null;
  const cleanText = text.toLowerCase().trim();

  // Check 1: User manual keywords
  for (const item of loaded.userKeywords) {
    if (matchesKeyword(cleanText, item.keyword)) {
      return { category: item.category, matchedKeyword: item.keyword, source: "USER" };
    }
  }

  // Check 2: System global keywords
  for (const item of loaded.systemKeywords) {
    if (matchesKeyword(cleanText, item.keyword)) {
      return { category: item.category, matchedKeyword: item.keyword, source: "SYSTEM" };
    }
  }

  // Check 3: AI learned keywords
  for (const item of loaded.aiKeywords) {
    if (matchesKeyword(cleanText, item.keyword)) {
      return { category: item.category, matchedKeyword: item.keyword, source: "AI" };
    }
  }

  return null;
}

/**
 * Backward-compatible single item matcher.
 */
export async function detectCategoryFromDB(
  text: string,
  userId: string
): Promise<MatchedCategoryResult | null> {
  const loaded = await preloadKeywordsForUser(userId);
  return matchCategoryFromLoadedKeywords(text, loaded);
}

/**
 * Saves newly discovered keywords from AI into the database in bulk.
 */
export async function saveLearnedKeywordsBulk(
  keywords: Array<{ keyword: string; category: string }>,
  userId: string
) {
  if (keywords.length === 0) return;

  const records = keywords
    .map((k) => ({
      keyword: k.keyword.toLowerCase().trim(),
      category: k.category,
      userId: STANDARD_CATEGORIES.includes(k.category as any) ? null : userId,
      source: "AI",
    }))
    .filter((k) => k.keyword.length >= 2);

  if (records.length === 0) return;

  try {
    await prisma.categoryKeyword.createMany({
      data: records,
      skipDuplicates: true,
    });
  } catch (err) {
    console.warn("Could not batch save AI learned keywords:", err);
  }
}

/**
 * Calls AI in chunked batches with deduplication via Vercel AI SDK (generateObject)
 * to classify unknown expense descriptions.
 */
export async function batchClassifyWithAI(
  items: Array<{ index: number; note: string }>,
  availableCategories: string[],
  userId: string
): Promise<Map<number, { category: string; extractedKeyword: string }>> {
  const results = new Map<number, { category: string; extractedKeyword: string }>();
  if (items.length === 0) return results;

  const aiConfig = getAIProviderModel();
  if (!aiConfig) {
    for (const item of items) {
      results.set(item.index, { category: "Other", extractedKeyword: item.note });
    }
    return results;
  }

  // 1. DEDUPLICATION: Map unique notes to their respective item indices
  const noteToIndices = new Map<string, number[]>();
  for (const item of items) {
    const cleanNote = item.note.toLowerCase().trim();
    if (!noteToIndices.has(cleanNote)) {
      noteToIndices.set(cleanNote, []);
    }
    noteToIndices.get(cleanNote)!.push(item.index);
  }

  const uniqueNotes = Array.from(noteToIndices.keys());
  const learnedKeywordsToSave: Array<{ keyword: string; category: string }> = [];

  // 2. CHUNKING: Split unique notes into manageable batches (30 items per chunk)
  const CHUNK_SIZE = 30;
  const chunks: string[][] = [];
  for (let i = 0; i < uniqueNotes.length; i += CHUNK_SIZE) {
    chunks.push(uniqueNotes.slice(i, i + CHUNK_SIZE));
  }

  const classificationSchema = z.object({
    items: z.array(
      z.object({
        description: z.string(),
        category: z.string(),
        keyword: z.string(),
      })
    ),
  });

  const systemPrompt = `You are a finance assistant for an Indian Rupee (₹) expense tracker.
Categorize each expense description into the single most appropriate category from the allowed list:
Allowed Categories: ${JSON.stringify(availableCategories)}

For each item, also extract the core merchant or expense keyword (e.g., from 'sagar ratna dinner' extract 'sagar ratna'; from 'uber ride to office' extract 'uber'; from 'bought fresh fruits' extract 'fruits').`;

  const processChunk = async (chunkNotes: string[]) => {
    try {
      const { object } = await generateObject({
        model: aiConfig.model,
        schema: classificationSchema,
        system: systemPrompt,
        prompt: `Categorize these items:\n${JSON.stringify(chunkNotes)}`,
        temperature: 0.1,
        abortSignal: AbortSignal.timeout(25000),
      });

      for (const entry of object.items) {
        const entryDesc = (entry.description || "").toLowerCase().trim();
        const matchedCategory = availableCategories.includes(entry.category) ? entry.category : "Other";
        const extractedKeyword = (entry.keyword || "").toLowerCase().trim() || entryDesc;

        if (extractedKeyword && extractedKeyword.length >= 2 && matchedCategory !== "Other") {
          learnedKeywordsToSave.push({ keyword: extractedKeyword, category: matchedCategory });
        }

        const indices = noteToIndices.get(entryDesc) || [];
        for (const idx of indices) {
          results.set(idx, {
            category: matchedCategory,
            extractedKeyword,
          });
        }
      }
    } catch (err) {
      console.warn("AI categorization chunk error:", err);
      for (const note of chunkNotes) {
        const indices = noteToIndices.get(note) || [];
        for (const idx of indices) {
          results.set(idx, { category: "Other", extractedKeyword: note });
        }
      }
    }
  };

  // 3. EXECUTION: Run chunks concurrently in batches of 3
  const CONCURRENCY = 3;
  for (let i = 0; i < chunks.length; i += CONCURRENCY) {
    const batch = chunks.slice(i, i + CONCURRENCY);
    await Promise.all(batch.map((chunk) => processChunk(chunk)));
  }

  // 4. Fallback fill for any items that didn't receive a result
  for (const item of items) {
    if (!results.has(item.index)) {
      results.set(item.index, { category: "Other", extractedKeyword: item.note });
    }
  }

  // 5. Batch persist learned keywords
  if (learnedKeywordsToSave.length > 0) {
    await saveLearnedKeywordsBulk(learnedKeywordsToSave, userId);
  }

  return results;
}

export interface ExtractedNaturalExpense {
  date: string;
  amount: number;
  category: string;
  note: string;
  raw: string;
  extractedKeyword: string;
}

/**
 * Extracts structured financial expenses from natural language sentences or paragraphs
 * using Vercel AI SDK (generateObject). Non-financial sentences are strictly ignored.
 */
export async function extractNaturalLanguageExpenses(
  lines: string[],
  availableCategories: string[],
  userId: string
): Promise<ExtractedNaturalExpense[]> {
  if (lines.length === 0) return [];

  const aiConfig = getAIProviderModel();
  if (!aiConfig) return [];

  const todayIso = new Date().toISOString().split("T")[0];

  const extractionSchema = z.object({
    expenses: z.array(
      z.object({
        isFinancial: z
          .boolean()
          .describe(
            "True ONLY if the sentence describes a personal finance expense, purchase, payment, bill, or spending. False for greetings, questions, weather, random chat, or non-financial notes."
          ),
        date: z
          .string()
          .describe(`Resolved date in YYYY-MM-DD format (today is ${todayIso}).`),
        amount: z
          .number()
          .describe("Positive numeric expense amount in Indian Rupees (INR). Use 0 if non-financial."),
        category: z
          .string()
          .describe(`Single best category from: ${availableCategories.join(", ")}`),
        note: z
          .string()
          .describe("Concise, clean expense description or merchant name."),
        keyword: z
          .string()
          .describe("Core lowercase merchant/item keyword for future auto-categorization."),
        sourceText: z
          .string()
          .describe("The original phrase or sentence this expense was extracted from."),
      })
    ),
  });

  // Chunk natural language lines (20 lines per request)
  const CHUNK_SIZE = 20;
  const extracted: ExtractedNaturalExpense[] = [];
  const learnedKeywordsToSave: Array<{ keyword: string; category: string }> = [];

  for (let i = 0; i < lines.length; i += CHUNK_SIZE) {
    const chunk = lines.slice(i, i + CHUNK_SIZE);
    try {
      const { object } = await generateObject({
        model: aiConfig.model,
        schema: extractionSchema,
        system: `You are FinTrack's natural language expense extractor (currency: Indian Rupees ₹ / INR).
Today's date is ${todayIso}.
Allowed Categories: ${JSON.stringify(availableCategories)}

Rules:
1. Extract ONLY genuine personal finance expenses, purchases, bills, or spending.
2. STRICTLY IGNORE any sentence or line that is NOT related to personal finance or spending (e.g. "hello", "how is the weather", "call mom at 5", random code/chat). Either omit it or set isFinancial=false.
3. If a single sentence contains multiple expenses (e.g. "spent 250 on swiggy and 40 on chai today"), extract EACH expense as a separate item.
4. Resolve relative dates ("today", "yesterday", "2 days ago", "20 sept") into YYYY-MM-DD using today = ${todayIso}. Default to ${todayIso} if no date is mentioned.`,
        prompt: `Extract financial expenses from these inputs:\n${JSON.stringify(chunk)}`,
        temperature: 0.1,
        abortSignal: AbortSignal.timeout(25000),
      });

      for (const item of object.expenses) {
        if (!item.isFinancial || !item.amount || item.amount <= 0 || !item.note?.trim()) {
          continue;
        }

        const matchedCategory = availableCategories.includes(item.category)
          ? item.category
          : "Other";
        const validDate = /^\d{4}-\d{2}-\d{2}$/.test(item.date) ? item.date : todayIso;
        const cleanKeyword = (item.keyword || "").toLowerCase().trim();

        if (cleanKeyword.length >= 2 && matchedCategory !== "Other") {
          learnedKeywordsToSave.push({ keyword: cleanKeyword, category: matchedCategory });
        }

        extracted.push({
          date: validDate,
          amount: Number(item.amount),
          category: matchedCategory,
          note: item.note.trim(),
          raw: item.sourceText || item.note.trim(),
          extractedKeyword: cleanKeyword || item.note.trim().toLowerCase(),
        });
      }
    } catch (err) {
      console.warn("Natural language AI extraction error:", err);
    }
  }

  if (learnedKeywordsToSave.length > 0) {
    await saveLearnedKeywordsBulk(learnedKeywordsToSave, userId);
  }

  return extracted;
}
