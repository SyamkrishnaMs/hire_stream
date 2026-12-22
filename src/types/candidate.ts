import type {
  CandidateSource,
  CandidateStatus,
  EvaluationMode,
  OfferChannel,
} from "@/models/Candidate";

export interface PopulatedUserRef {
  _id: string;
  name: string;
  email: string;
  livePhoto?: string;
}

export interface QuestionResponseDTO {
  questionId: string;
  subTech: string;
  question: string;
  answer: "yes" | "no" | "skipped";
  accepted: boolean;
  transcript?: string;
  note?: string;
  answeredAt: string;
}

export interface AIEvaluationSummaryDTO {
  companyName?: string;
  mode: EvaluationMode;
  summary: string;
  strengths: string[];
  improvements: string[];
  recommendation: string;
  confidence: "ai" | "heuristic";
  analyzedAt: string;
}

export interface CandidateDTO {
  _id: string;
  fullName: string;
  email: string;
  phone: string;
  course?: string;
  qualification?: string;
  techStack?: string;
  subTechnologies?: string[];
  companyName?: string;
  position: string;
  source?: CandidateSource;
  resumeUrl: string;
  resumePublicId: string;
  status: CandidateStatus;
  evaluationMode?: EvaluationMode;
  questionResponses?: QuestionResponseDTO[];
  aiAnalysis?: AIEvaluationSummaryDTO;
  marks?: {
    technical: number;
    communication: number;
    problemSolving: number;
    totalScore: number;
    feedback?: string;
    evaluatedBy?: PopulatedUserRef;
    evaluatorSnapshot?: {
      id?: string;
      name: string;
      email: string;
      phone?: string;
      photo?: string;
      portalCode?: string;
    };
    evaluatedAt?: string;
  };
  practicalTest?: PracticalTestDTO;
  offerLetter?: {
    pdfUrl?: string;
    salary?: string;
    joiningDate?: string;
    sentVia?: OfferChannel[];
    sentAt?: string;
    sentBy?: PopulatedUserRef;
  };
  createdAt: string;
  updatedAt?: string;
}

export interface PracticalTestDTO {
  completed: boolean;
  language: string;
  questionTitle: string;
  questionPrompt: string;
  starterCode?: string;
  code: string;
  difficulty?: "easy" | "medium" | "hard";
  durationMinutes?: number;
  timeSpentSeconds?: number;
  score?: number;
  verdict?: string;
  summary?: string;
  strengths?: string[];
  improvements?: string[];
  confidence?: "ai" | "heuristic";
  generatedAt?: string;
  completedAt?: string;
}
