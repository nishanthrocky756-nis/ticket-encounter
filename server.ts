import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import { fileURLToPath } from "url";

// Load environment variables
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json());

// Initialize Gemini SDK with custom User-Agent for AI Studio Build telemetry
const apiKey = process.env.GEMINI_API_KEY;
let ai: GoogleGenAI | null = null;

if (apiKey && apiKey !== "MY_GEMINI_API_KEY") {
  try {
    ai = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  } catch (err) {
    console.error("Failed to initialize GoogleGenAI with API key:", err);
  }
}

// Interface for KB Record
interface KBRecord {
  id: number;
  intent: string;
  category: string;
  exampleQueries: string;
  requiredInfo: string;
  troubleshootingSteps: string;
  assignment: string;
  combinedText: string;
}

// Interface for Embedding Cache file structure
interface EmbeddingsCache {
  version: string;
  embeddings: { [key: string]: number[] }; // key is `row_${record.id}`
}

function getKBPath(): string {
  const possiblePaths = [
    path.join(process.cwd(), "src", "data", "tickets_kb.csv"),
    path.join(process.cwd(), "data", "tickets_kb.csv"),
    path.join(__dirname, "src", "data", "tickets_kb.csv"),
    path.join(__dirname, "..", "src", "data", "tickets_kb.csv"),
    path.join(__dirname, "..", "data", "tickets_kb.csv"),
    path.join(__dirname, "tickets_kb.csv"),
  ];
  for (const p of possiblePaths) {
    if (fs.existsSync(p)) {
      console.log(`Found KB CSV file at: ${p}`);
      return p;
    }
  }
  return path.join(process.cwd(), "src", "data", "tickets_kb.csv");
}

function getCachePath(): string {
  const possiblePaths = [
    path.join(process.cwd(), "src", "data", "embeddings_cache.json"),
    path.join(process.cwd(), "data", "embeddings_cache.json"),
    path.join(__dirname, "src", "data", "embeddings_cache.json"),
    path.join(__dirname, "..", "src", "data", "embeddings_cache.json"),
    path.join(__dirname, "..", "data", "embeddings_cache.json"),
    path.join(__dirname, "embeddings_cache.json"),
  ];
  for (const p of possiblePaths) {
    if (fs.existsSync(p)) {
      console.log(`Found Embeddings Cache file at: ${p}`);
      return p;
    }
  }
  return path.join(process.cwd(), "src", "data", "embeddings_cache.json");
}

const KB_CSV_PATH = getKBPath();
const CACHE_PATH = getCachePath();

let kbRecords: KBRecord[] = [];
let embeddingCache: EmbeddingsCache = { version: "1.0", embeddings: {} };
let indexingStatus = {
  isIndexing: false,
  processed: 0,
  total: 0,
  error: null as string | null,
};

// Ensure directories exist safely without breaking in read-only serverless filesystems
try {
  const dataDir = path.dirname(CACHE_PATH);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
    console.log(`Created data directory successfully: ${dataDir}`);
  }
} catch (dirErr: any) {
  console.warn("Could not create data directory (this is normal on read-only environments like Vercel serverless):", dirErr.message);
}

// Complete Custom CSV Parser to handle nested quotes correctly
function parseCSVFile(filePath: string): KBRecord[] {
  try {
    if (!fs.existsSync(filePath)) {
      console.error(`CSV file not found at: ${filePath}`);
      return [];
    }
    const csvContent = fs.readFileSync(filePath, "utf-8");
    const records: KBRecord[] = [];
    
    // Split into lines first, handling quotes containing newlines properly
    const lines: string[] = [];
    let currentLine = "";
    let insideQuotes = false;
    for (let i = 0; i < csvContent.length; i++) {
      const char = csvContent[i];
      if (char === '"') {
        insideQuotes = !insideQuotes;
      } else if (char === "\n" && !insideQuotes) {
        lines.push(currentLine);
        currentLine = "";
        continue;
      } else if (char === "\r" && !insideQuotes) {
        continue; // skip carriage return
      }
      currentLine += char;
    }
    if (currentLine) {
      lines.push(currentLine);
    }

    // Parse lines starting from index 1 (skip header: Intent,Category,Example Queries,Required Info,Troubleshooting Steps,Assignment)
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (!line.trim()) continue;

      const fields: string[] = [];
      let field = "";
      let inQuotes = false;
      for (let j = 0; j < line.length; j++) {
        const char = line[j];
        if (char === '"') {
          inQuotes = !inQuotes;
        } else if (char === "," && !inQuotes) {
          fields.push(field);
          field = "";
        } else {
          field += char;
        }
      }
      fields.push(field);

      if (fields.length >= 6) {
        const intent = fields[0].trim();
        const category = fields[1].trim();
        const exampleQueries = fields[2].replace(/^"|"$/g, "").trim();
        const requiredInfo = fields[3].replace(/^"|"$/g, "").trim();
        const troubleshootingSteps = fields[4].replace(/^"|"$/g, "").trim();
        const assignment = fields[5].trim();

        // Create a representation for high-fidelity semantic parsing
        const combinedText = `Category: ${category}
Intent: ${intent}
Common Phrases: ${exampleQueries}
Required Data: ${requiredInfo}
Troubleshooting Guide: ${troubleshootingSteps}
Assigned Support Team: ${assignment}`;

        records.push({
          id: i, // line-relative index acts as perfect persistent ID
          intent,
          category,
          exampleQueries,
          requiredInfo,
          troubleshootingSteps,
          assignment,
          combinedText,
        });
      }
    }
    console.log(`Parsed ${records.length} records from Knowledge Base CSV.`);
    return records;
  } catch (error) {
    console.error("Error parsing CSV:", error);
    return [];
  }
}

// Load Embedding Cache from local storage
function loadCache() {
  try {
    if (fs.existsSync(CACHE_PATH)) {
      const raw = fs.readFileSync(CACHE_PATH, "utf-8");
      embeddingCache = JSON.parse(raw);
      console.log(`Loaded ${Object.keys(embeddingCache.embeddings).length} cached embeddings.`);
    } else {
      console.log("No embedding cache found. Created a fresh store.");
      saveCache();
    }
  } catch (error) {
    console.error("Error loading embedding cache:", error);
  }
}

// Save Embedding Cache back to disk for local permanence
function saveCache() {
  try {
    fs.writeFileSync(CACHE_PATH, JSON.stringify(embeddingCache, null, 2), "utf-8");
  } catch (error) {
    console.error("Error saving embedding cache to file:", error);
  }
}

// Math Utilities for TF-IDF Cosine Embedding Similarity
function getDotProduct(vA: number[], vB: number[]): number {
  let dp = 0;
  const len = Math.min(vA.length, vB.length);
  for (let i = 0; i < len; i++) {
    dp += vA[i] * vB[i];
  }
  return dp;
}

function getMagnitude(v: number[]): number {
  let sum = 0;
  for (let i = 0; i < v.length; i++) {
    sum += v[i] * v[i];
  }
  return Math.sqrt(sum);
}

function getSimilarity(vA: number[], vB: number[]): number {
  const dp = getDotProduct(vA, vB);
  const magA = getMagnitude(vA);
  const magB = getMagnitude(vB);
  if (magA === 0 || magB === 0) return 0;
  return dp / (magA * magB);
}

// High-fidelity Local Text Query Search Fallback (TF-IDF / Trigram matching)
// This ensures the application remains perfectly functional even if the user has no Gemini API key configured yet!
function computeKeywordScore(query: string, record: KBRecord): number {
  const qClean = query.toLowerCase();
  let score = 0;

  // Direct matches in example queries are highly valued
  const examples = record.exampleQueries.toLowerCase();
  if (examples.includes(qClean)) {
    score += 0.6;
  } else {
    // split words and match
    const queryWords = qClean.split(/[\s,._?/]+/);
    let wordMatches = 0;
    for (const w of queryWords) {
      if (w.length > 2 && examples.includes(w)) {
        wordMatches++;
      }
    }
    score += (wordMatches / Math.max(1, queryWords.length)) * 0.4;
  }

  // Intent checks
  const intent = record.intent.toLowerCase();
  const intentCleaned = intent.replace(/_/g, " ");
  if (intent.includes(qClean) || qClean.includes(intent) || qClean.includes(intentCleaned)) {
    score += 0.3;
  }

  // General text checks inside category or steps
  const generalText = (record.combinedText).toLowerCase();
  const words = qClean.split(/\s+/);
  let generalMatches = 0;
  for (const w of words) {
    if (w.length > 2 && generalText.includes(w)) {
      generalMatches++;
    }
  }
  score += (generalMatches / Math.max(1, words.length)) * 0.2;

  // Bound it nicely between 0 and 0.95
  return Math.min(0.95, score);
}

// Helper to extract embedding values robustly from EmbedContentResponse regardless of version differences
function extractEmbeddingValues(response: any): number[] | null {
  if (!response) return null;
  if (response.embedding && Array.isArray(response.embedding.values)) {
    return response.embedding.values;
  }
  if (response.embeddings && Array.isArray(response.embeddings.values)) {
    return response.embeddings.values;
  }
  if (Array.isArray(response.embeddings) && response.embeddings[0] && Array.isArray(response.embeddings[0].values)) {
    return response.embeddings[0].values;
  }
  if (Array.isArray(response.values)) {
    return response.values;
  }
  return null;
}

// Wrapper to call embedContent with robust retries, handling transient (e.g. 503, 429) errors gracefully
async function embedContentWithRetry(contents: string, retries = 5, delayMs = 1000): Promise<number[] | null> {
  if (!ai) return null;
  let attempt = 0;
  while (attempt < retries) {
    try {
      const response = await ai.models.embedContent({
        model: "gemini-embedding-2-preview",
        contents: contents,
      });
      const values = extractEmbeddingValues(response);
      if (values) {
        return values;
      }
    } catch (err: any) {
      attempt++;
      const errMsg = err.message || JSON.stringify(err);
      console.warn(`[Embed attempt ${attempt}/${retries} failed for row]: ${errMsg}`);
      
      if (attempt < retries) {
        // Exponential backoff with random jitter
        const curDelay = delayMs * Math.pow(2, attempt - 1) + Math.random() * 500;
        console.log(`Retrying embed in ${Math.round(curDelay)}ms...`);
        await new Promise((resolve) => setTimeout(resolve, curDelay));
      } else {
        throw err;
      }
    }
  }
  return null;
}

// Background builder with Rate Limits in mind
async function buildIndexInBackground() {
  if (indexingStatus.isIndexing) return;
  if (!ai) {
    console.log("Cannot start background matching index: GoogleGenAI is not ready (missing or empty key).");
    return;
  }

  indexingStatus.isIndexing = true;
  indexingStatus.error = null;
  indexingStatus.total = kbRecords.length;

  console.log(`Starting background semantic vector index for ${kbRecords.length} records...`);

  try {
    for (let i = 0; i < kbRecords.length; i++) {
      const record = kbRecords[i];
      const cacheKey = `row_${record.id}`;

      // Check if we already have it in persistent cache
      if (!embeddingCache.embeddings[cacheKey]) {
        try {
          // Compute embedding using modern embedContent model with retries
          const values = await embedContentWithRetry(record.combinedText);
          if (values) {
            embeddingCache.embeddings[cacheKey] = values;
            
            // Periodically save cache to disk (every 10 records)
            if (i % 10 === 0) {
              saveCache();
            }
          }
        } catch (innerErr: any) {
          console.error(`Error embedding row ${record.id} (${record.intent}):`, innerErr.message || innerErr);
          // If hit hard rate limits, pause operations
          const errMsg = (innerErr.message || "").toLowerCase();
          if (errMsg.includes("quota") || errMsg.includes("exhausted") || errMsg.includes("rate limit")) {
            console.log("Quota limits exceeded. Pausing automatic indexing.");
            indexingStatus.error = "Gemini API Quota reached. Please upgrade or resume sync later.";
            break;
          }
          // Resume indexing next elements on generic transient failures after retries are exhausted
        }

        // Beautiful standard pacing (cooldown) to protect free-tier Gemini API keys
        await new Promise((resolve) => setTimeout(resolve, i % 5 === 0 ? 1200 : 400));
      }

      indexingStatus.processed = i + 1;
    }

    // Final persistent save
    saveCache();
    console.log("Knowledge Base semantic sync indexing complete.");
  } catch (error: any) {
    console.error("Critical error in indexing thread:", error);
    indexingStatus.error = error.message || "An issue occurred during sync indexing.";
  } finally {
    indexingStatus.isIndexing = false;
  }
}

// Populate records and cache initially on boot
kbRecords = parseCSVFile(KB_CSV_PATH);
loadCache();

// Start incremental background indexing if key is valid
if (ai) {
  setTimeout(() => {
    buildIndexInBackground();
  }, 3000);
}

// ==========================================
// API Endpoints
// ==========================================

// Debug files, process, and memory parameters on Vercel
app.get("/api/debug-files", (req, res) => {
  try {
    const cwd = process.cwd();
    const serverFileDir = path.dirname(new URL(import.meta.url).pathname);
    
    const dirStructure: { [key: string]: string[] | string } = {};
    
    // Check root directory contents
    if (fs.existsSync(cwd)) {
      dirStructure["root"] = fs.readdirSync(cwd).slice(0, 30);
    }
    
    // Check src directory contents
    const srcPath = path.join(cwd, "src");
    if (fs.existsSync(srcPath)) {
      dirStructure["src"] = fs.readdirSync(srcPath).slice(0, 30);
      
      const dataPath = path.join(srcPath, "data");
      if (fs.existsSync(dataPath)) {
        dirStructure["src/data"] = fs.readdirSync(dataPath);
      }
    }

    // Check api directory contents
    const apiPath = path.join(cwd, "api");
    if (fs.existsSync(apiPath)) {
      dirStructure["api"] = fs.readdirSync(apiPath);
    }
    
    res.json({
      cwd,
      serverFileDir,
      envNodeEnv: process.env.NODE_ENV,
      envVercel: process.env.VERCEL,
      hasCsv: fs.existsSync(KB_CSV_PATH),
      hasCache: fs.existsSync(CACHE_PATH),
      csvPath: KB_CSV_PATH,
      cachePath: CACHE_PATH,
      kbRecordsLoaded: kbRecords.length,
      indexingStatus,
      cachedEmbeddingsCount: Object.keys(embeddingCache.embeddings).length,
      directories: dirStructure,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.stack || err.message || String(err) });
  }
});

// Get operational Index Health & Sync stats
app.get("/api/index-status", (req, res) => {
  const currentCachedCount = Object.keys(embeddingCache.embeddings).length;
  res.json({
    hasApiKey: !!ai,
    cachedCount: currentCachedCount,
    totalRecords: kbRecords.length,
    syncPercentage: kbRecords.length > 0 ? Math.round((currentCachedCount / kbRecords.length) * 100) : 0,
    isIndexing: indexingStatus.isIndexing,
    processed: indexingStatus.processed,
    error: indexingStatus.error,
  });
});

// Trigger a manual Index Sync build/resume thread
app.post("/api/index-build", async (req, res) => {
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return res.status(400).json({ error: "Missing valid GEMINI_API_KEY. Configure it under Settings > Secrets." });
  }

  if (!ai) {
    try {
      ai = new GoogleGenAI({
        apiKey: apiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      });
    } catch (err: any) {
      return res.status(500).json({ error: `Failed to open GenAI client: ${err.message}` });
    }
  }

  if (indexingStatus.isIndexing) {
    return res.json({ message: "Index process already running." });
  }

  // Launch async to maintain client responsiveness
  buildIndexInBackground();
  res.json({ message: "Semantic sync indexing initiated in the background." });
});

// Reset Index and Cache completely to test rebuilding
app.post("/api/index-reset", (req, res) => {
  embeddingCache.embeddings = {};
  saveCache();
  indexingStatus.processed = 0;
  indexingStatus.error = null;
  res.json({ message: "Indices wiped. Ready for fresh build." });
});

// Query Knowledge Base categories and simple details
app.get("/api/kb", (req, res) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 15;
  const filterCat = req.query.category as string;
  const searchQ = req.query.search as string;

  let filtered = kbRecords;

  if (filterCat && filterCat !== "All") {
    filtered = filtered.filter((r) => r.category === filterCat);
  }

  if (searchQ) {
    const term = searchQ.toLowerCase();
    filtered = filtered.filter(
      (r) =>
        r.intent.toLowerCase().includes(term) ||
        r.category.toLowerCase().includes(term) ||
        r.exampleQueries.toLowerCase().includes(term) ||
        r.assignment.toLowerCase().includes(term)
    );
  }

  const offset = (page - 1) * limit;
  const paginated = filtered.slice(offset, offset + limit);

  // Get distinct categories
  const categories = Array.from(new Set(kbRecords.map((r) => r.category)));

  res.json({
    records: paginated,
    categories,
    totalCount: filtered.length,
    totalPages: Math.ceil(filtered.length / limit),
    currentPage: page,
  });
});

// API: POST /api/search
// Handles Agent Query Matching with Confidence Score calculations
app.post("/api/search", async (req, res) => {
  const { query, threshold = 0.5, categoryFilter = "All" } = req.body;

  if (!query || !query.trim()) {
    return res.status(400).json({ error: "Agent query string cannot be empty." });
  }

  console.log(`Starting semantic search for query: "${query}" (category: ${categoryFilter})`);

  try {
    let matches: { record: KBRecord; score: number; method: "semantic" | "keyword" }[] = [];
    let queryEmbedding: number[] | null = null;

    // 1. Try to compute embedding for the search query if Gemini is enabled
    if (ai) {
      try {
        const values = await embedContentWithRetry(query, 3, 500); // 3 retries, 500ms initial delay for rapid response
        if (values) {
          queryEmbedding = values;
        }
      } catch (embErr) {
        console.error("Gemini embedding calculation failed, falling back to local text matches:", embErr);
      }
    }

    // 2. Compute Match scores
    for (const record of kbRecords) {
      // Apply category filter if specified
      if (categoryFilter && categoryFilter !== "All" && record.category !== categoryFilter) {
        continue;
      }

      const cacheKey = `row_${record.id}`;
      const savedEmbedding = embeddingCache.embeddings[cacheKey];

      if (queryEmbedding && savedEmbedding) {
        const semanticScore = getSimilarity(queryEmbedding, savedEmbedding);
        // Blend semantic similarity (85%) with a minor direct keyword bonus (15%) to prevent strict near-misses
        const keywordScore = computeKeywordScore(query, record);
        const blendedScore = semanticScore * 0.85 + keywordScore * 0.15;

        matches.push({
          record,
          score: Math.min(1.0, blendedScore),
          method: "semantic",
        });
      } else {
        // Fallback to high-quality metadata search
        const score = computeKeywordScore(query, record);
        matches.push({
          record,
          score,
          method: "keyword",
        });
      }
    }

    // 3. Filter and Sort
    matches.sort((a, b) => b.score - a.score);

    // Filter by threshold
    const filteredMatches = matches.filter((m) => m.score >= parseFloat(threshold as string));

    // Get Top 3 matches
    const topMatches = filteredMatches.slice(0, 3);

    // If query returned no elements above threshold, return top 3 general matches as "suggested alternatives" but with alert flags
    const hasPerfectMatches = topMatches.length > 0 && topMatches[0].score >= threshold;

    res.json({
      matches: topMatches.length > 0 ? topMatches : matches.slice(0, 3), // return highest if none passed threshold
      hasPerfectMatches,
      method: queryEmbedding ? "semantic" : "keyword",
    });
  } catch (error: any) {
    console.error("Search API error:", error);
    res.status(500).json({ error: error.message || "An issue occurred during search compilation." });
  }
});

// API: POST /api/synthesize
// Prompts Gemini utilizing the Ticket Intake Info + retrieved top 3 KB entries
app.post("/api/synthesize", async (req, res) => {
  const { query, matches, categoryOverride } = req.body;

  if (!query || !query.trim()) {
    return res.status(400).json({ error: "Ticket payload cannot be empty." });
  }

  if (!ai) {
    return res.status(400).json({
      error: "Gemini client is not initialized. Please add a valid API key in Settings > Secrets.",
    });
  }

  // Synthesize grounding text from top KB matches
  const groundingContext = matches && matches.length > 0
    ? matches.map((m: any, idx: number) => {
        const r = m.record;
        return `[KB Match #${idx + 1}] (Confidence: ${Math.round(m.score * 100)}%)
Category: ${r.category}
Intent: ${r.intent}
Assignment: ${r.assignment}
Required Information Checklist: ${r.requiredInfo}
Troubleshooting Procedure: ${r.troubleshootingSteps}`;
      }).join("\n---\n")
    : "No highly matching Knowledge Base entries were retrieved for this query.";

  const systemInstruction = `You are "AI SD Copilot", an expert Service Desk Technical Architect and intelligent triage consultant.
Your objective is to provide an elite, flawless, production-ready ticket resolution guide.

CRITICAL RULES FOR SECURITY & RETRIEVAL HONESTY:
1. EXCEL/KB RESULTS ARE YOUR PRIMARY SOURCE OF TRUTH: Utilize the provided "Internal KB Results" as the absolute authority. If the troubleshooting steps or team assignments are mentioned there, match them carefully.
2. MISSING DATA AND FILLING GAPS INTEGRITY: Look closely at the "Required Info" list in the matched KB items. Analyze the user's ticket query.
   - If any mandated data fields (such as Name, IP, Switch Number, Mailbox address, Device Name, Location, or Authorization approvals) are NOT provided in the agent's input, explicitly call them out under "MISSING INFORMATION TO REQUEST". Do not hallucinate values. Warn the agent that they must ask the customer for these details.
3. CONVERSATIONAL TONE: Write in a highly helpful, well-structured format with brief, actionable commands.
4. CONFIDENCE MATCHING: Do not pretend troubleshooting is guaranteed if the KB results show low similarity. Be transparent.

You must respond exclusively in structured JSON format with this exact object shape, do not add markdown prefix or blocks outside of valid JSON:
{
  "category": "Detected category",
  "intent": "Detected intent name",
  "confidenceAssessment": "Brief explanation of how well the retrieved KB matching records fit this issue (e.g. 'Highly accurate match for password issue')",
  "assignmentTeam": "Target Team / Department assigned to this category",
  "checklist": [
    "Verify/Acquire specific information from client",
    "Next checklist item..."
  ],
  "steps": [
    "Step-by-step technical instructions parsed nicely",
    "Next step..."
  ],
  "missingInformation": [
    {
      "field": "Device Name / Hostname",
      "reason": "Need to verify switch port alignment or verify status",
      "action": "Ask agent to request hostname from user"
    }
  ],
  "clientResponseTemplate": "A professional, polite response template the agent can copy and send directly to the customer, greeting them, describing steps, or asking for the missing info"
}`;

  const prompt = `Agent Ticket Description:
"${query}"

Detected Category Filter (if specified): ${categoryOverride || "None"}

Internal KB Results (Matches Found):
${groundingContext}

Synthesize a complete Resolution Guide strictly based on this context. Fill in gaps logically by raising exact questions for any piece of required information that is missing from the query description.`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash", // High-efficiency, fast response model
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        temperature: 0.2, // Keep it highly predictable and grounded to KB
      },
    });

    const textOutput = response.text || "{}";
    let jsonResult;
    try {
      jsonResult = JSON.parse(textOutput);
    } catch {
      // Try to clean markdown wrap if present
      const cleaned = textOutput.replace(/```json|```/g, "").trim();
      jsonResult = JSON.parse(cleaned);
    }

    res.json(jsonResult);
  } catch (error: any) {
    console.error("Synthesize API error:", error);
    res.status(500).json({ error: error.message || "An issue occurred during contextual synthesis." });
  }
});

// Configure Vite or Static files serving
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  // Only start the server listening if not deployed as a serverless environment (like Vercel)
  if (!process.env.VERCEL) {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`AI SD Copilot server running on port ${PORT}`);
    });
  }
}

startServer();

export default app;
