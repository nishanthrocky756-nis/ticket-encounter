import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Server,
  Zap,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  Search,
  BookOpen,
  Send,
  Sliders,
  Copy,
  Check,
  User,
  Cpu,
  Mail,
  ShieldCheck,
  Award,
  ArrowRight,
  Database,
  HelpCircle,
  FileSpreadsheet,
  Layers,
  Sparkles,
  ChevronRight,
  CornerDownRight,
  Info
} from "lucide-react";
import {
  KBRecord,
  SearchMatch,
  SynthesisResult,
  IndexStatus
} from "./types";

export default function App() {
  // Input Ticket query states
  const [ticketQuery, setTicketQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [threshold, setThreshold] = useState(0.5);

  // Search results & loading states
  const [matches, setMatches] = useState<SearchMatch[]>([]);
  const [hasPerfectMatches, setHasPerfectMatches] = useState(false);
  const [searchMethod, setSearchMethod] = useState<"semantic" | "keyword">("keyword");
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // AI Synthesis states
  const [synthesisResult, setSynthesisResult] = useState<SynthesisResult | null>(null);
  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [synthesisError, setSynthesisError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"matches" | "plan">("matches");

  // KB Browser state
  const [kbRecords, setKbRecords] = useState<KBRecord[]>([]);
  const [kbTotalCount, setKbTotalCount] = useState(0);
  const [kbCurrentPage, setKbCurrentPage] = useState(1);
  const [kbSearchTerm, setKbSearchTerm] = useState("");
  const [kbCategoryFilter, setKbCategoryFilter] = useState("All");
  const [kbCategories, setKbCategories] = useState<string[]>([]);
  const [isLoadingKB, setIsLoadingKB] = useState(false);
  const [showKbBrowser, setShowKbBrowser] = useState(false);

  // Indexing status
  const [indexStatus, setIndexStatus] = useState<IndexStatus | null>(null);
  const [isSyncingIndex, setIsSyncingIndex] = useState(false);

  // Clipboard copies
  const [copiedResponse, setCopiedResponse] = useState(false);
  const [copiedSynthesis, setCopiedSynthesis] = useState(false);

  const categoriesList = [
    "All",
    "Network",
    "Messaging",
    "Wintel",
    "Asset Management",
    "Azure",
    "Endpoint Security"
  ];

  // Simulated incidents for quick testing
  const quickScenarios = [
    {
      title: "Guest WiFi Connect Fails",
      category: "Network",
      icon: <Layers className="w-4 h-4 text-emerald-400" />,
      query: "The guest router is refusing connections on the 2nd floor showroom. Clients cannot authenticate and get timed out. Need temporary login password to share."
    },
    {
      title: "Mailbox Capacity Warning",
      category: "Messaging",
      icon: <Mail className="w-4 h-4 text-sky-400" />,
      query: "My Outlook is throwing alerts that my storage is completely full in my primary email! I can't receive any client invoice PDFs. Please expand my storage limit or set up archiving as soon as possible."
    },
    {
      title: "Critical Server CPU Alert",
      category: "Wintel",
      icon: <Cpu className="w-4 h-4 text-purple-400" />,
      query: "Server VPROD-623 is showing extremely sluggish performance. Our monitoring agents triggered a warning that CPU utilization has spikes sustained above 98% for the main IIS service worker process."
    },
    {
      title: "Malware Alert on Laptop",
      category: "Endpoint Security",
      icon: <ShieldCheck className="w-4 h-4 text-pink-400" />,
      query: "SentinelOne antivirus just popped up a critical threats quarantine warning on user machine NES202-348614 for a suspicious executable called PesadasEmail.exe. Is it fully quarantined?"
    },
    {
      title: "Contractor Onboarding Request",
      category: "Azure",
      icon: <User className="w-4 h-4 text-amber-400" />,
      query: "Access to Performance Hub spares module and Active Directory account requested for our new external database contractor starting next Monday morning."
    }
  ];

  // Load Status, KB and Index metrics on mount
  useEffect(() => {
    fetchIndexStatus();
    fetchKBRecords();
  }, [kbCurrentPage, kbSearchTerm, kbCategoryFilter]);

  // Periodic polling if indexing is actively running
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (indexStatus?.isIndexing) {
      interval = setInterval(() => {
        fetchIndexStatus();
      }, 3000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [indexStatus?.isIndexing]);

  const fetchIndexStatus = async () => {
    try {
      const res = await fetch("/api/index-status");
      const data = await res.json();
      setIndexStatus(data);
    } catch (err) {
      console.error("Error retrieving indexing status:", err);
    }
  };

  const fetchKBRecords = async () => {
    setIsLoadingKB(true);
    try {
      const queryParams = new URLSearchParams({
        page: kbCurrentPage.toString(),
        limit: "8",
        search: kbSearchTerm,
        category: kbCategoryFilter
      });
      const res = await fetch(`/api/kb?${queryParams}`);
      const data = await res.json();
      setKbRecords(data.records || []);
      setKbTotalCount(data.totalCount || 0);
      if (data.categories) {
        setKbCategories(data.categories);
      }
    } catch (err) {
      console.error("Error fetching Knowledge Base records:", err);
    } finally {
      setIsLoadingKB(false);
    }
  };

  const triggerIndexBuild = async () => {
    setIsSyncingIndex(true);
    try {
      const res = await fetch("/api/index-build", { method: "POST" });
      const data = await res.json();
      fetchIndexStatus();
    } catch (err) {
      console.error("Cloud Run index compile error:", err);
    } finally {
      setIsSyncingIndex(false);
    }
  };

  const triggerIndexReset = async () => {
    if (!window.confirm("Are you sure you want to clear the precomputed index? This will require rebuilding.")) {
      return;
    }
    try {
      await fetch("/api/index-reset", { method: "POST" });
      fetchIndexStatus();
    } catch (err) {
      console.error("Error clearing context indexes:", err);
    }
  };

  const handleQuickLoad = (item: typeof quickScenarios[0]) => {
    setTicketQuery(item.query);
    setSelectedCategory(item.category);
    // Clear previous outputs
    setMatches([]);
    setSynthesisResult(null);
    setSearchError(null);
    setSynthesisError(null);
    setActiveTab("matches");
  };

  const handleRetrieveAndSync = async () => {
    if (!ticketQuery.trim()) {
      setSearchError("Please articulate a ticket prompt or select one of the baseline scripts.");
      return;
    }

    setIsSearching(true);
    setSearchError(null);
    setSynthesisResult(null);
    setSynthesisError(null);
    setActiveTab("matches");

    try {
      const searchRes = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: ticketQuery,
          threshold: threshold,
          categoryFilter: selectedCategory
        })
      });

      if (!searchRes.ok) {
        throw new Error("Local semantic router endpoint rejected request.");
      }

      const data = await searchRes.json();
      setMatches(data.matches || []);
      setHasPerfectMatches(data.hasPerfectMatches);
      setSearchMethod(data.method);

      // Automatically switch tab
      setActiveTab("matches");
    } catch (err: any) {
      setSearchError(err.message || "Unknown error searching index.");
    } finally {
      setIsSearching(false);
    }
  };

  const handleSynthesizePlan = async () => {
    if (!ticketQuery.trim()) {
      setSynthesisError("Intake parameters missing.");
      return;
    }

    setIsSynthesizing(true);
    setSynthesisError(null);
    setActiveTab("plan");

    try {
      const res = await fetch("/api/synthesize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: ticketQuery,
          matches: matches,
          categoryOverride: selectedCategory === "All" ? null : selectedCategory
        })
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || "Synthesis service rejected request.");
      }

      const data = await res.json();
      if (data.error) {
        throw new Error(data.error);
      }
      setSynthesisResult(data);
    } catch (err: any) {
      setSynthesisError(err.message || "Failed to trigger contextual synthesis framework.");
      setActiveTab("matches"); // Fallback to matches if Gemini fails
    } finally {
      setIsSynthesizing(false);
    }
  };

  const copyToClipboard = (text: string, type: "response" | "synthesis") => {
    navigator.clipboard.writeText(text);
    if (type === "response") {
      setCopiedResponse(true);
      setTimeout(() => setCopiedResponse(false), 2000);
    } else {
      setCopiedSynthesis(true);
      setTimeout(() => setCopiedSynthesis(false), 2000);
    }
  };

  const formatPercentage = (val: number) => {
    return `${Math.round(val * 100)}%`;
  };

  const getScoreColor = (score: number) => {
    if (score >= 0.8) return "text-emerald-400 bg-emerald-500/10 border-emerald-500/20";
    if (score >= 0.6) return "text-cyan-400 bg-cyan-500/10 border-cyan-500/20";
    if (score >= 0.49) return "text-amber-400 bg-amber-500/10 border-amber-500/20";
    return "text-rose-400 bg-rose-500/10 border-rose-500/20";
  };

  const getScoreProgressColor = (score: number) => {
    if (score >= 0.8) return "bg-emerald-500 shadow-emerald-500/50";
    if (score >= 0.6) return "bg-cyan-500 shadow-cyan-500/50";
    if (score >= 0.49) return "bg-amber-500 shadow-amber-500/50";
    return "bg-rose-500 shadow-rose-500/50";
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans antialiased selection:bg-blue-500/30 selection:text-blue-200">
      {/* Background glow effects */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-600/10 rounded-full filter blur-[120px] pointer-events-none" />
      <div className="absolute top-1/3 right-1/4 w-80 h-80 bg-cyan-600/5 rounded-full filter blur-[100px] pointer-events-none" />

      {/* Top Console Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-800 bg-slate-950/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-lg shadow-blue-500/30">
              <Zap className="w-5 h-5" />
              <div className="absolute -top-1 -right-1 w-3 h-3 bg-cyan-400 rounded-full animate-ping" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight bg-gradient-to-r from-white via-slate-200 to-slate-400 bg-clip-text text-transparent">
                  AI SD Copilot
                </h1>
                <span className="text-[10px] uppercase tracking-widest bg-blue-500/10 border border-blue-500/20 px-1.5 py-0.5 rounded-full font-mono text-blue-400">
                  Active Release
                </span>
              </div>
              <p className="text-xs text-slate-400 hidden sm:block">Intelligent Service Desk Incident Layer</p>
            </div>
          </div>

          {/* Index & API Key Health Monitor */}
          <div className="flex items-center gap-3">
            {indexStatus && (
              <div className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 flex items-center gap-4 text-xs">
                {/* Api Key Status */}
                <div className="flex items-center gap-1.5">
                  <div className={`w-2 h-2 rounded-full ${indexStatus.hasApiKey ? "bg-emerald-500 animate-pulse" : "bg-rose-500"}`} />
                  <span className="text-slate-400 font-mono text-[11px] hidden md:inline">Gemini API:</span>
                  <span className={`font-semibold ${indexStatus.hasApiKey ? "text-emerald-400" : "text-rose-400"}`}>
                    {indexStatus.hasApiKey ? "ONLINE" : "OFFLINE"}
                  </span>
                </div>

                {/* Persistent database cache health */}
                <div className="h-4 w-[1px] bg-slate-800" />

                <div className="flex items-center gap-2">
                  <Database className="w-3.5 h-3.5 text-blue-400" />
                  <div className="text-left">
                    <div className="flex items-center gap-1">
                      <span className="text-slate-200 font-mono">
                        {indexStatus.cachedCount}/{indexStatus.totalRecords}
                      </span>
                      <span className="text-slate-500">Indexed</span>
                    </div>
                  </div>

                  {/* Sync progress graphic */}
                  <div className="w-16 h-1.5 bg-slate-800 rounded-full overflow-hidden hidden sm:block border border-slate-700/50">
                    <div
                      className="h-full bg-blue-500 transition-all duration-500"
                      style={{ width: `${indexStatus.syncPercentage}%` }}
                    />
                  </div>
                </div>

                {/* Sync Actions */}
                <div className="flex items-center gap-1">
                  {indexStatus.isIndexing ? (
                    <div className="flex items-center gap-1 text-cyan-400 animate-pulse ml-1 text-[11px]">
                      <RefreshCw className="w-3 h-3 animate-spin" />
                      <span>{indexStatus.processed}/{indexStatus.totalRecords}</span>
                    </div>
                  ) : (
                    <>
                      {indexStatus.syncPercentage < 100 && indexStatus.hasApiKey && (
                        <button
                          onClick={triggerIndexBuild}
                          disabled={isSyncingIndex}
                          title="Sync/Resume Vector Index Calculation"
                          className="p-1 hover:bg-slate-800 rounded-md text-blue-400 hover:text-blue-300 transition-colors cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isSyncingIndex ? "animate-spin" : ""}`} />
                        </button>
                      )}
                      
                      <button
                        onClick={triggerIndexReset}
                        title="Reset vector store index"
                        className="p-1 hover:bg-rose-950/20 text-slate-500 hover:text-rose-400 rounded-md transition-colors font-mono text-[10px] uppercase border border-transparent hover:border-rose-500/20"
                      >
                        Reset Index
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 py-6">
        
        {/* Offline Warning banner if API key is missing */}
        {indexStatus && !indexStatus.hasApiKey && (
          <div className="mb-6 p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-amber-500/20 shrink-0">
                <AlertTriangle className="w-5 h-5 text-amber-400 animate-bounce" />
              </div>
              <div className="text-left text-slate-300">
                <strong className="text-amber-400 block sm:inline">Demo Mode Alert: </strong>
                The server detected no credentials inside the environment. To protect performance, we have activated an
                <span className="text-amber-300 font-bold"> offline fallback algorithm (Keyword, Metadata & Tri-gram analysis)</span>. To unleash AI power, simply paste your key into
                <span className="font-semibold text-white bg-slate-900 border border-slate-700 font-mono px-1.5 py-0.5 rounded mx-1 text-xs">GEMINI_API_KEY</span>
                inside the Settings panel.
              </div>
            </div>
            <a 
              href="https://ai.studio/build" 
              target="_blank" 
              rel="noopener noreferrer"
              className="px-3 py-1.5 bg-slate-900 text-slate-200 border border-slate-700 hover:border-slate-500 hover:text-white rounded-lg transition-colors text-xs inline-flex items-center gap-1"
            >
              Learn Setup <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        {/* Console Workspace Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* LEFT: Incident Intake Desk (5 cols) */}
          <section className="lg:col-span-5 space-y-6">
            
            {/* Simulation Deck */}
            <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4">
              <div className="flex items-center justify-between mb-3 text-xs font-semibold text-slate-400">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-blue-400" />
                  <span>PRE-LOAD SIMULATION INCIDENTS</span>
                </div>
                <span className="text-[10px] font-mono bg-slate-800 px-1.5 py-0.5 rounded text-slate-300">Fast Demo</span>
              </div>
              
              <div className="space-y-2">
                {quickScenarios.map((item, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleQuickLoad(item)}
                    className="w-full text-left p-2.5 rounded-xl border border-slate-800 hover:border-slate-700 bg-slate-950/40 hover:bg-slate-900/50 transition-all text-xs flex items-center justify-between group cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 max-w-[85%]">
                      <span className="p-1 rounded-lg bg-slate-900 group-hover:bg-slate-800 transition-colors">
                        {item.icon}
                      </span>
                      <div className="truncate">
                        <p className="font-semibold text-slate-200 truncate">{item.title}</p>
                        <p className="text-[10px] text-slate-500 truncate">{item.category}</p>
                      </div>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-slate-400 transition-all group-hover:translate-x-0.5" />
                  </button>
                ))}
              </div>
            </div>

            {/* Incident intake Input Console */}
            <div className="bg-slate-900 border border-slate-800/80 rounded-2xl p-5 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/5 rounded-full filter blur-xl" />
              
              <h2 className="text-sm font-bold text-slate-200 mb-4 flex items-center gap-2">
                <Send className="w-4 h-4 text-blue-400" />
                INCIDENT TICKETING CONSOLE
              </h2>

              <div className="space-y-4 text-slate-300">
                
                {/* Description input */}
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                    TICKET COMPLAINT / INCIDENT LOGS
                  </label>
                  <textarea
                    value={ticketQuery}
                    onChange={(e) => setTicketQuery(e.target.value)}
                    placeholder="Describe user ticket in details, including hostnamse, IP addresses, error screenshots summary, emails, device types, or locations..."
                    className="w-full h-44 bg-slate-950 border border-slate-800 focus:border-blue-500 rounded-xl p-3 text-xs leading-relaxed text-slate-200 placeholder:text-slate-600 focus:outline-none transition-all resize-none font-sans"
                  />
                  <div className="flex justify-between items-center text-[10px] text-slate-500 mt-1">
                    <span>Be descriptive for high semantic accuracy</span>
                    <span>{ticketQuery.length} characters</span>
                  </div>
                </div>

                {/* Scope Filters */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">
                      KB CATEGORY FILTER
                    </label>
                    <div className="relative">
                      <select
                        value={selectedCategory}
                        onChange={(e) => setSelectedCategory(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500 text-xs px-2.5 py-2.5 rounded-xl text-slate-300 focus:outline-none appearance-none cursor-pointer"
                      >
                        {categoriesList.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                      <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none text-slate-500">
                        <Sliders className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-xs font-semibold text-slate-400">
                        CONFIDENCE THRESHOLD
                      </label>
                      <span className="text-[11px] font-mono text-cyan-400 font-bold">
                        {Math.round(threshold * 100)}%
                      </span>
                    </div>
                    <div className="pt-2">
                      <input
                        type="range"
                        min="0.2"
                        max="0.85"
                        step="0.05"
                        value={threshold}
                        onChange={(e) => setThreshold(parseFloat(e.target.value))}
                        className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500 focus:outline-none"
                      />
                      <div className="flex justify-between text-[8px] text-slate-600 mt-1 uppercase tracking-widest font-mono">
                        <span>Fuzzy (20%)</span>
                        <span>Strict (85%)</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Primary search trigger */}
                <button
                  onClick={handleRetrieveAndSync}
                  disabled={isSearching}
                  className="w-full py-3 bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white font-semibold text-xs rounded-xl shadow-lg shadow-blue-500/20 active:scale-[0.98] transition-all disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isSearching ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin text-white" />
                      <span>Retrieving Matching Knowledge...</span>
                    </>
                  ) : (
                    <>
                      <Search className="w-4 h-4 text-white" />
                      <span>RETRIEVE MATCHING KB SOLUTIONS</span>
                    </>
                  )}
                </button>

                {searchError && (
                  <p className="text-xs bg-rose-500/10 border border-rose-500/20 text-rose-400 p-3 rounded-xl animate-fade-in flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" /> {searchError}
                  </p>
                )}
              </div>
            </div>

            {/* Quick KB Explorer Drawer Trigger */}
            <button
              onClick={() => setShowKbBrowser(!showKbBrowser)}
              className="w-full p-4 rounded-xl border border-slate-800 bg-slate-900/40 text-slate-300 text-xs flex items-center justify-between group transition-all hover:bg-slate-900 hover:text-white cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                <span>Browse Complete Excel Knowledge Base (341 Entries)</span>
              </div>
              <div className="bg-slate-800 group-hover:bg-slate-700 px-2 py-1 rounded text-[10px] text-slate-400 group-hover:text-slate-200 transition-colors font-mono">
                {showKbBrowser ? "COLLAPSE" : "OPEN RECORD PANEL"}
              </div>
            </button>
          </section>

          {/* RIGHT: Agent Workspace Desk (7 cols) */}
          <section className="lg:col-span-7">
            
            {/* Output Workspace Board */}
            <div className="bg-slate-900 border border-slate-800/80 rounded-2xl min-h-[580px] overflow-hidden flex flex-col">
              
              {/* Tabs header */}
              <div className="border-b border-slate-800 bg-slate-950/40 p-1.5 flex items-center justify-between">
                <div className="flex gap-1.5">
                  <button
                    onClick={() => setActiveTab("matches")}
                    className={`px-4 py-2 text-xs font-semibold rounded-xl transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                      activeTab === "matches"
                        ? "bg-slate-800 text-white shadow-inner"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    KB Matches ({matches.length})
                  </button>
                  
                  <button
                    onClick={() => {
                      if (matches.length > 0) handleSynthesizePlan();
                      else setActiveTab("plan");
                    }}
                    className={`px-4 py-2 text-xs font-semibold rounded-xl transition-all inline-flex items-center gap-1.5 relative cursor-pointer ${
                      activeTab === "plan"
                        ? "bg-slate-800 text-white shadow-inner"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                    AI Resolution Workspace
                    {matches.length > 0 && !synthesisResult && !isSynthesizing && (
                      <span className="absolute top-1 right-2 flex h-1.5 w-1.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-cyan-500"></span>
                      </span>
                    )}
                  </button>
                </div>

                <div className="text-[10px] tracking-wider font-mono text-slate-500 uppercase px-2">
                  Dispatch Workspace
                </div>
              </div>

              {/* Workspace Content panes */}
              <div className="p-5 flex-1 flex flex-col justify-between">
                
                <AnimatePresence mode="wait">
                  {/* TAB 1: KB Matches List */}
                  {activeTab === "matches" && (
                    <motion.div
                      key="matches-pane"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="space-y-4 flex-1 flex flex-col justify-between"
                    >
                      <div>
                        {matches.length === 0 ? (
                          <div className="py-24 text-center text-slate-500 max-w-sm mx-auto space-y-3">
                            <div className="w-12 h-12 bg-slate-950 border border-slate-800 text-slate-600 rounded-full flex items-center justify-center mx-auto">
                              <Search className="w-5 h-5 text-slate-500" />
                            </div>
                            <div>
                              <p className="font-semibold text-slate-400 text-sm">Station Idle</p>
                              <p className="text-xs text-slate-500 mt-1">
                                Enter a customer ticket description or load a simulated incident on the left to pull historical matches from the Excel KB.
                              </p>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-3.5">
                            <div className="flex items-center justify-between text-xs text-slate-400 border-b border-slate-800/80 pb-2.5">
                              <span className="flex items-center gap-1">
                                <Database className="w-3.5 h-3.5 text-blue-400" />
                                Top Semantic Knowledge Matches
                              </span>
                              <span className="bg-slate-800/50 px-2 py-0.5 rounded text-[10px] font-mono">
                                Match Engine: {searchMethod === "semantic" ? "Gemini Embeddings" : "Keyword Filter"}
                              </span>
                            </div>

                            {matches.map((item, index) => (
                              <div
                                key={item.record.id}
                                className="border border-slate-800/60 rounded-xl p-4 bg-slate-950/40 hover:bg-slate-950/80 transition-all relative overflow-hidden text-left"
                              >
                                {/* Micro gradient on first item */}
                                {index === 0 && (
                                  <div className="absolute top-0 left-0 w-[3px] h-full bg-gradient-to-b from-blue-500 to-cyan-400" />
                                )}

                                <div className="flex justify-between items-start gap-4 mb-2.5">
                                  <div>
                                    <div className="flex items-center gap-2 flex-wrap text-[11px] mb-1">
                                      <span className="bg-blue-500/10 text-blue-400 px-1.5 py-0.5 rounded font-medium border border-blue-500/10">
                                        {item.record.category}
                                      </span>
                                      <span className="text-slate-500">/</span>
                                      <span className="text-slate-300 font-mono font-semibold">
                                        {item.record.intent}
                                      </span>
                                    </div>
                                    <h4 className="font-bold text-slate-200 text-sm leading-tight">
                                      Match #{index + 1}: {item.record.intent.replace(/_/g, " ").toUpperCase()}
                                    </h4>
                                  </div>

                                  {/* Confidence Level Badge */}
                                  <div
                                    className={`px-2.5 py-1 text-xs font-bold rounded-lg border font-mono ${getScoreColor(
                                      item.score
                                    )} flex flex-col items-center shrink-0 min-w-[70px]`}
                                  >
                                    <span className="text-[9px] uppercase tracking-wider text-slate-400 font-sans font-normal">
                                      Match
                                    </span>
                                    <span>{formatPercentage(item.score)}</span>
                                  </div>
                                </div>

                                {/* Custom Match Score Bar graphic */}
                                <div className="w-full h-1 bg-slate-900 rounded-full overflow-hidden mb-3">
                                  <div
                                    className={`h-full transition-all duration-700 ${getScoreProgressColor(
                                      item.score
                                    )}`}
                                    style={{ width: `${item.score * 100}%` }}
                                  />
                                </div>

                                {/* Checklist and teams */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                                  <div className="space-y-1.5">
                                    <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider">
                                      Mandated Input Data
                                    </p>
                                    <div className="flex flex-wrap gap-1">
                                      {item.record.requiredInfo.split(/[,?]+/).map((info, infoIdx) => (
                                        <span
                                          key={infoIdx}
                                          className="bg-slate-900 text-slate-300 border border-slate-800/80 px-2 py-0.5 rounded text-[11px] font-medium"
                                        >
                                          {info.trim()}
                                        </span>
                                      ))}
                                    </div>
                                  </div>

                                  <div className="space-y-1 text-slate-300">
                                    <p className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider">
                                      Dispatch Targets
                                    </p>
                                    <div className="flex items-center gap-1.5 text-blue-300 font-semibold">
                                      <Zap className="w-3.5 h-3.5 text-cyan-400" />
                                      <span>{item.record.assignment}</span>
                                    </div>
                                  </div>

                                  <div className="md:col-span-2 border-t border-slate-900/60 pt-2 text-[11px]">
                                    <p className="text-slate-400 font-semibold uppercase tracking-wider mb-1">
                                      Baseline Troubleshooting Steps
                                    </p>
                                    <div className="flex flex-wrap gap-1.5 items-center">
                                      {item.record.troubleshootingSteps.split(/[?]+/).map((step, stepIdx) => (
                                        <React.Fragment key={stepIdx}>
                                          <span className="text-slate-300">{step.trim()}</span>
                                          {stepIdx < item.record.troubleshootingSteps.split(/[?]+/).length - 1 && (
                                            <ChevronRight className="w-3 h-3 text-slate-700 shrink-0" />
                                          )}
                                        </React.Fragment>
                                      ))}
                                    </div>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Matching Footer action button */}
                      {matches.length > 0 && (
                        <div className="mt-6 border-t border-slate-800 pt-4 flex justify-between items-center bg-slate-950/20 px-3 py-2.5 rounded-xl border">
                          <div className="text-xs text-slate-400 text-left">
                            <span className="font-semibold text-slate-200">
                              Matches acquired.
                            </span>{" "}
                            Run Gemini AI optimization to extract the troubleshooting blueprint and auto-draft customer communication.
                          </div>
                          
                          <button
                            onClick={handleSynthesizePlan}
                            disabled={isSynthesizing}
                            className="px-5 py-2.5 bg-gradient-to-r from-cyan-600 to-blue-500 hover:from-cyan-500 hover:to-blue-400 text-white font-bold text-xs rounded-lg active:scale-[0.98] transition-all flex items-center gap-1.5 shrink-0 animate-pulse hover:animate-none cursor-pointer"
                          >
                            {isSynthesizing ? (
                              <>
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                <span>Generating...</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>Synthesize Route</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </motion.div>
                  )}

                  {/* TAB 2: AI Resolution Synthesis */}
                  {activeTab === "plan" && (
                    <motion.div
                      key="synthesis-pane"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="space-y-4 text-left"
                    >
                      {isSynthesizing ? (
                        <div className="py-24 text-center space-y-4 max-w-sm mx-auto">
                          <div className="relative w-16 h-16 mx-auto flex items-center justify-center">
                            <div className="absolute inset-0 border-4 border-cyan-500/10 border-t-cyan-400 rounded-full animate-spin" />
                            <Sparkles className="w-6 h-6 text-cyan-400 animate-pulse" />
                          </div>
                          <div className="space-y-1">
                            <p className="font-semibold text-slate-200 text-sm">Synthesizing Resolution Plan</p>
                            <p className="text-xs text-slate-400 leading-relaxed">
                              Gemini is mapping incident details against the Knowledge Base, cross-checking parameters, and formulating step-by-step instructions.
                            </p>
                          </div>
                        </div>
                      ) : synthesisError ? (
                        <div className="py-12 text-center text-slate-300 max-w-md mx-auto space-y-4">
                          <div className="w-12 h-12 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-full flex items-center justify-center mx-auto">
                            <AlertTriangle className="w-5 h-5 text-rose-400" />
                          </div>
                          <div className="space-y-1">
                            <p className="font-bold text-rose-400 text-sm">Generation Refused</p>
                            <p className="text-xs text-slate-400">{synthesisError}</p>
                          </div>
                          <button
                            onClick={handleSynthesizePlan}
                            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-slate-300 font-semibold text-xs border border-slate-700/80 rounded-lg transition-colors cursor-pointer"
                          >
                            Retry Generation Plan
                          </button>
                        </div>
                      ) : !synthesisResult ? (
                        <div className="py-24 text-center text-slate-500 max-w-sm mx-auto space-y-3">
                          <div className="w-12 h-12 bg-slate-950 border border-slate-800 text-slate-700 rounded-full flex items-center justify-center mx-auto">
                            <Sparkles className="w-5 h-5 text-slate-600" />
                          </div>
                          <div>
                            <p className="font-semibold text-slate-400 text-sm">Resolution Workspace Empty</p>
                            <p className="text-xs text-slate-500 mt-1">
                              Acquire historical KB Matches first, then select "Synthesize Resolution Plan" to generate structured resolution instructions.
                            </p>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          
                          {/* Top synthesized diagnosis banner */}
                          <div className="bg-gradient-to-br from-slate-900 to-slate-950 border border-slate-800 p-4 rounded-xl relative overflow-hidden">
                            <div className="flex justify-between items-start gap-4 mb-2">
                              <div>
                                <span className="text-[10px] uppercase font-mono tracking-widest text-[#22c55e] font-bold">
                                  SYNTHESIS DIAGNOSIS
                                </span>
                                <h3 className="text-base font-bold text-slate-200 mt-0.5">
                                  {synthesisResult.intent.toUpperCase().replace(/_/g, " ")}
                                </h3>
                              </div>
                              
                              <div className="bg-blue-500/10 border border-blue-500/25 text-blue-300 text-xs px-2.5 py-1 rounded-md font-semibold text-right">
                                <span className="text-[9px] text-slate-400 block font-normal uppercase">Category</span>
                                {synthesisResult.category}
                              </div>
                            </div>
                            
                            <p className="text-xs text-slate-400 italic">
                              "{synthesisResult.confidenceAssessment}"
                            </p>

                            <div className="mt-3 pt-3 border-t border-slate-800/80 flex justify-between items-center text-xs">
                              <span className="text-slate-400 inline-flex items-center gap-1">
                                <Zap className="w-3.5 h-3.5 text-cyan-400" /> Correct Assignment Queue:
                              </span>
                              <strong className="text-slate-100 bg-slate-900 border border-slate-800 px-2 py-0.5 rounded font-mono text-[11px] font-bold uppercase text-right">
                                {synthesisResult.assignmentTeam}
                              </strong>
                            </div>
                          </div>

                          {/* Dual split: Steps vs Missing Info */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            
                            {/* Steps to resolve */}
                            <div className="border border-slate-800 bg-slate-950/40 p-4 rounded-xl space-y-3">
                              <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-800/80 pb-2">
                                <CheckCircle className="w-3.5 h-3.5 text-emerald-400" /> Actionable Resolution Steps
                              </h4>
                              <ol className="space-y-2 text-xs text-slate-300 max-h-[220px] overflow-y-auto pr-1">
                                {synthesisResult.steps.map((st, i) => (
                                  <li key={i} className="flex gap-2 items-start leading-relaxed bg-slate-950/60 p-2 rounded-lg border border-slate-900/50">
                                    <span className="font-mono text-cyan-400 font-bold bg-cyan-950/20 w-4 h-4 rounded flex items-center justify-center shrink-0 border border-cyan-800/20">
                                      {i + 1}
                                    </span>
                                    <span>{st}</span>
                                  </li>
                                ))}
                              </ol>
                            </div>

                            {/* Missing info / Agent Validation */}
                            <div className="border border-slate-800 bg-slate-950/40 p-4 rounded-xl space-y-3">
                              <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-800/80 pb-2">
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                                Missing Information Gaps
                              </h4>
                              
                              <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1 text-xs">
                                {synthesisResult.missingInformation.length === 0 ? (
                                  <div className="py-8 text-center text-slate-500 flex flex-col items-center gap-1">
                                    <CheckCircle className="w-8 h-8 text-emerald-500/40" />
                                    <p className="font-medium text-slate-400">All Parameters Provided</p>
                                    <p className="text-[10px] text-slate-500 text-center max-w-[180px]">
                                      The customer ticket contains all necessary fields requested by KB!
                                    </p>
                                  </div>
                                ) : (
                                  synthesisResult.missingInformation.map((item, i) => (
                                    <div key={i} className="bg-amber-950/10 border border-amber-500/10 rounded-lg p-2.5">
                                      <div className="flex items-center justify-between font-semibold text-amber-300 mb-1">
                                        <span className="flex items-center gap-1">
                                          <HelpCircle className="w-3 h-3 text-amber-400" />
                                          {item.field}
                                        </span>
                                      </div>
                                      <p className="text-[11px] text-slate-400 leading-normal mb-1">
                                        <strong>Why required:</strong> {item.reason}
                                      </p>
                                      <div className="text-[10px] text-slate-300 italic flex items-center gap-1 font-mono bg-slate-900/60 p-1 rounded border border-slate-800/30">
                                        <CornerDownRight className="w-3 h-3 text-cyan-400 shrink-0" />
                                        <span>Action: {item.action}</span>
                                      </div>
                                    </div>
                                  ))
                                )}
                              </div>
                            </div>

                          </div>

                          {/* Customer communications script block */}
                          <div className="border border-slate-800 bg-slate-900/40 p-4 rounded-xl space-y-2.5">
                            <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                              <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                                <Mail className="w-3.5 h-3.5 text-blue-400" /> Drafting Client Response Template
                              </h4>

                              <button
                                onClick={() => copyToClipboard(synthesisResult.clientResponseTemplate, "response")}
                                className="px-2.5 py-1 bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[10px] rounded flex items-center gap-1 text-slate-300 hover:text-white transition-all cursor-pointer"
                              >
                                {copiedResponse ? (
                                  <>
                                    <Check className="w-3 h-3 text-emerald-400" />
                                    <span className="text-emerald-400 font-bold">Copied!</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3 text-slate-400" />
                                    <span>Copy Template</span>
                                  </>
                                )}
                              </button>
                            </div>

                            <div className="bg-slate-950/80 border border-slate-900 rounded-lg p-3 text-xs font-mono text-slate-300 leading-relaxed h-[120px] overflow-y-auto whitespace-pre-wrap select-all">
                              {synthesisResult.clientResponseTemplate}
                            </div>
                          </div>

                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

              </div>
            </div>

          </section>

        </div>

        {/* BOTTOM: Expandable Complete KB Records database explorer (The 341 rows) */}
        <AnimatePresence>
          {showKbBrowser && (
            <motion.section
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-8 border border-slate-800 bg-slate-900/40 rounded-2xl p-6 text-left overflow-hidden"
            >
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-4 border-b border-slate-800 pb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-200 flex items-center gap-2">
                    <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
                    KNOWLEDGE BASE VISUAL EXPLORER
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Real-time catalog representing the Excel KB records database holding {kbTotalCount} rows compiled on server.
                  </p>
                </div>

                {/* Filters */}
                <div className="flex flex-wrap gap-2 Items-center w-full md:w-auto">
                  <div className="relative flex-1 md:flex-none">
                    <input
                      type="text"
                      value={kbSearchTerm}
                      onChange={(e) => {
                        setKbSearchTerm(e.target.value);
                        setKbCurrentPage(1); // reset page
                      }}
                      placeholder="Search records..."
                      className="bg-slate-950 border border-slate-800 focus:border-blue-500 rounded-lg pl-8 pr-3 py-1.5 text-xs focus:outline-none placeholder:text-slate-600 font-sans text-slate-200 w-full md:w-48"
                    />
                    <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
                  </div>

                  <select
                    value={kbCategoryFilter}
                    onChange={(e) => {
                      setKbCategoryFilter(e.target.value);
                      setKbCurrentPage(1); // reset page
                    }}
                    className="bg-slate-950 border border-slate-800 text-xs px-2.5 py-1.5 rounded-lg focus:outline-none cursor-pointer"
                  >
                    <option value="All">All Categories</option>
                    {kbCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {isLoadingKB ? (
                <div className="py-24 text-center">
                  <RefreshCw className="w-8 h-8 text-emerald-400 animate-spin mx-auto mb-2" />
                  <p className="text-xs text-slate-400">Syncing database page results...</p>
                </div>
              ) : kbRecords.length === 0 ? (
                <div className="py-16 text-center text-slate-500">
                  <p className="font-semibold">No records match filter options.</p>
                  <p className="text-xs text-slate-600 mt-1">Try resetting search parameters.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="overflow-x-auto rounded-xl border border-slate-800/60">
                    <table className="w-full text-left text-xs text-slate-300">
                      <thead className="bg-slate-950 text-slate-400 font-mono text-[10px] tracking-wider uppercase border-b border-slate-800">
                        <tr>
                          <th className="p-3 pl-4">ID</th>
                          <th className="p-3">Category</th>
                          <th className="p-3">Intent Name</th>
                          <th className="p-3">Example Queries</th>
                          <th className="p-3">Required Info Details</th>
                          <th className="p-3">Troubleshooting Checklist</th>
                          <th className="p-3 text-right pr-4">Team</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/40 bg-slate-900/10">
                        {kbRecords.map((rec) => (
                          <tr key={rec.id} className="hover:bg-slate-900/30 transition-colors">
                            <td className="p-3 pl-4 font-mono text-slate-500 font-bold">
                              #{rec.id}
                            </td>
                            <td className="p-3">
                              <span className="bg-slate-800 text-slate-300 px-2 py-0.5 rounded text-[10px]">
                                {rec.category}
                              </span>
                            </td>
                            <td className="p-3 font-mono font-bold text-slate-200">
                              {rec.intent}
                            </td>
                            <td className="p-3 text-slate-400 max-w-xs truncate" title={rec.exampleQueries}>
                              {rec.exampleQueries}
                            </td>
                            <td className="p-3 text-slate-300 max-w-xs truncate" title={rec.requiredInfo}>
                              {rec.requiredInfo}
                            </td>
                            <td className="p-3 text-slate-400 max-w-sm truncate" title={rec.troubleshootingSteps}>
                              {rec.troubleshootingSteps.replace(/\?/g, "➔")}
                            </td>
                            <td className="p-3 text-right pr-4 font-semibold text-blue-400 font-mono">
                              {rec.assignment}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Table pagination navigation */}
                  <div className="flex justify-between items-center text-xs text-slate-400 border-t border-slate-800/80 pt-4">
                    <div>
                      Showing page <span className="font-semibold text-slate-200">{kbCurrentPage}</span> of{" "}
                      <span className="font-semibold text-slate-200">{Math.ceil(kbTotalCount / 8)}</span> (
                      <span className="text-slate-300 font-bold">{kbTotalCount} records total</span>)
                    </div>

                    <div className="flex gap-1">
                      <button
                        onClick={() => setKbCurrentPage(Math.max(1, kbCurrentPage - 1))}
                        disabled={kbCurrentPage === 1}
                        className="px-3 py-1 bg-slate-950 border border-slate-800 rounded disabled:opacity-30 disabled:pointer-events-none hover:bg-slate-800 text-slate-200 cursor-pointer"
                      >
                        Prev Page
                      </button>
                      <button
                        onClick={() => setKbCurrentPage(Math.min(Math.ceil(kbTotalCount / 8), kbCurrentPage + 1))}
                        disabled={kbCurrentPage >= Math.ceil(kbTotalCount / 8)}
                        className="px-3 py-1 bg-slate-950 border border-slate-800 rounded disabled:opacity-30 disabled:pointer-events-none hover:bg-slate-800 text-slate-200 cursor-pointer"
                      >
                        Next Page
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </motion.section>
          )}
        </AnimatePresence>

      </main>


    </div>
  );
}
