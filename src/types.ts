export interface KBRecord {
  id: number;
  intent: string;
  category: string;
  exampleQueries: string;
  requiredInfo: string;
  troubleshootingSteps: string;
  assignment: string;
  combinedText: string;
}

export interface SearchMatch {
  record: KBRecord;
  score: number;
  method: "semantic" | "keyword";
}

export interface MissingInfoItem {
  field: string;
  reason: string;
  action: string;
}

export interface SynthesisResult {
  category: string;
  intent: string;
  confidenceAssessment: string;
  assignmentTeam: string;
  checklist: string[];
  steps: string[];
  missingInformation: MissingInfoItem[];
  clientResponseTemplate: string;
}

export interface IndexStatus {
  hasApiKey: boolean;
  cachedCount: number;
  totalRecords: number;
  syncPercentage: number;
  isIndexing: boolean;
  processed: number;
  error: string | null;
}
