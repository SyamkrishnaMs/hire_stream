import mongoose, { Document, Model, Schema, Types } from "mongoose";

export type CandidateStatus =
  | "pending"
  | "interviewed"
  | "shortlisted"
  | "offered"
  | "rejected";

export type OfferChannel = "email" | "whatsapp";

export type CandidateSource = "manual" | "cv_upload" | "whatsapp";

export type EvaluationMode = "ai" | "voice";

export interface IQuestionResponse {
  questionId: string;
  subTech: string;
  question: string;
  answer: "yes" | "no" | "skipped";
  accepted: boolean;
  transcript?: string;
  note?: string;
  answeredAt: Date;
}

export interface IAIEvaluationSummary {
  companyName?: string;
  mode: EvaluationMode;
  summary: string;
  strengths: string[];
  improvements: string[];
  recommendation: string;
  confidence: "ai" | "heuristic";
  analyzedAt: Date;
}

export interface IEvaluatorSnapshot {
  id?: string;
  name: string;
  email: string;
  phone?: string;
  photo?: string;
  portalCode?: string;
}

export interface ICandidateMarks {
  technical: number;
  communication: number;
  problemSolving: number;
  totalScore: number;
  feedback?: string;
  evaluatedBy?: Types.ObjectId;
  evaluatorSnapshot?: IEvaluatorSnapshot;
  evaluatedAt?: Date;
}

export interface IOfferLetterMeta {
  pdfUrl?: string;
  pdfPublicId?: string;
  salary?: string;
  joiningDate?: string;
  sentVia?: OfferChannel[];
  sentAt?: Date;
  sentBy?: Types.ObjectId;
}

export interface IPracticalTest {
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
  generatedAt?: Date;
  completedAt?: Date;
}

export interface ICandidate extends Document {
  companyId?: Types.ObjectId;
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
  questionResponses?: IQuestionResponse[];
  aiAnalysis?: IAIEvaluationSummary;
  marks?: ICandidateMarks;
  practicalTest?: IPracticalTest;
  offerLetter?: IOfferLetterMeta;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const EvaluatorSnapshotSchema = new Schema<IEvaluatorSnapshot>(
  {
    id: { type: String, trim: true, default: "" },
    name: { type: String, trim: true, default: "" },
    email: { type: String, trim: true, lowercase: true, default: "" },
    phone: { type: String, trim: true, default: "" },
    photo: { type: String, trim: true, default: "" },
    portalCode: { type: String, trim: true, uppercase: true, default: "" },
  },
  { _id: false }
);

const CandidateMarksSchema = new Schema<ICandidateMarks>(
  {
    technical: { type: Number, min: 0, max: 100, required: true },
    communication: { type: Number, min: 0, max: 100, required: true },
    problemSolving: { type: Number, min: 0, max: 100, required: true },
    totalScore: { type: Number, min: 0, max: 100, required: true },
    feedback: { type: String, trim: true, default: "" },
    evaluatedBy: { type: Schema.Types.ObjectId, ref: "User" },
    evaluatorSnapshot: { type: EvaluatorSnapshotSchema, default: undefined },
    evaluatedAt: { type: Date },
  },
  { _id: false }
);

const OfferLetterSchema = new Schema<IOfferLetterMeta>(
  {
    pdfUrl: { type: String, trim: true },
    pdfPublicId: { type: String, trim: true },
    salary: { type: String, trim: true },
    joiningDate: { type: String, trim: true },
    sentVia: [{ type: String, enum: ["email", "whatsapp"] }],
    sentAt: { type: Date },
    sentBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { _id: false }
);

const QuestionResponseSchema = new Schema<IQuestionResponse>(
  {
    questionId: { type: String, required: true, trim: true },
    subTech: { type: String, default: "General", trim: true },
    question: { type: String, required: true, trim: true },
    answer: {
      type: String,
      enum: ["yes", "no", "skipped"],
      required: true,
    },
    accepted: { type: Boolean, default: false },
    transcript: { type: String, default: "", trim: true },
    note: { type: String, default: "", trim: true },
    answeredAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const AIEvaluationSummarySchema = new Schema<IAIEvaluationSummary>(
  {
    companyName: { type: String, default: "", trim: true },
    mode: { type: String, enum: ["ai", "voice"], default: "ai" },
    summary: { type: String, default: "", trim: true },
    strengths: [{ type: String, trim: true }],
    improvements: [{ type: String, trim: true }],
    recommendation: { type: String, default: "", trim: true },
    confidence: {
      type: String,
      enum: ["ai", "heuristic"],
      default: "heuristic",
    },
    analyzedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const PracticalTestSchema = new Schema<IPracticalTest>(
  {
    completed: { type: Boolean, default: false },
    language: { type: String, default: "javascript", trim: true },
    questionTitle: { type: String, default: "", trim: true },
    questionPrompt: { type: String, default: "", trim: true },
    starterCode: { type: String, default: "" },
    code: { type: String, default: "" },
    difficulty: {
      type: String,
      enum: ["easy", "medium", "hard"],
      default: "medium",
    },
    durationMinutes: { type: Number, min: 1, max: 180, default: 15 },
    timeSpentSeconds: { type: Number, min: 0, default: 0 },
    score: { type: Number, min: 0, max: 100 },
    verdict: { type: String, default: "", trim: true },
    summary: { type: String, default: "", trim: true },
    strengths: [{ type: String, trim: true }],
    improvements: [{ type: String, trim: true }],
    confidence: {
      type: String,
      enum: ["ai", "heuristic"],
      default: "heuristic",
    },
    generatedAt: { type: Date },
    completedAt: { type: Date },
  },
  { _id: false }
);

const CandidateSchema = new Schema<ICandidate>(
  {
    companyId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      index: true,
      default: undefined,
    },
    fullName: {
      type: String,
      required: [true, "Candidate full name is required"],
      trim: true,
    },
    email: {
      type: String,
      required: [true, "Candidate email is required"],
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      required: [true, "Candidate phone number is required for WhatsApp/contact"],
      trim: true,
    },
    course: {
      type: String,
      required: false,
      default: "",
      trim: true,
    },
    qualification: {
      type: String,
      required: false,
      default: "",
      trim: true,
    },
    techStack: {
      type: String,
      required: false,
      default: "",
      trim: true,
    },
    subTechnologies: {
      type: [String],
      default: [],
    },
    companyName: {
      type: String,
      required: false,
      default: "",
      trim: true,
    },
    position: {
      type: String,
      required: false,
      default: "",
      trim: true,
    },
    source: {
      type: String,
      enum: ["manual", "cv_upload", "whatsapp"],
      default: "manual",
    },
    resumeUrl: {
      type: String,
      required: false,
      default: "",
      trim: true,
    },
    resumePublicId: {
      type: String,
      required: false,
      default: "",
      trim: true,
    },
    status: {
      type: String,
      enum: ["pending", "interviewed", "shortlisted", "offered", "rejected"],
      default: "pending",
    },
    evaluationMode: {
      type: String,
      enum: ["ai", "voice"],
      default: "ai",
    },
    questionResponses: {
      type: [QuestionResponseSchema],
      default: [],
    },
    aiAnalysis: {
      type: AIEvaluationSummarySchema,
      default: undefined,
    },
    marks: {
      type: CandidateMarksSchema,
      default: undefined,
    },
    practicalTest: {
      type: PracticalTestSchema,
      default: undefined,
    },
    offerLetter: {
      type: OfferLetterSchema,
      default: undefined,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

const cachedCandidateModel = mongoose.models.Candidate as
  | Model<ICandidate>
  | undefined;
if (cachedCandidateModel) {
  for (const [pathName, definition] of Object.entries(
    CandidateSchema.obj as Record<string, unknown>
  )) {
    if (!cachedCandidateModel.schema.path(pathName)) {
      cachedCandidateModel.schema.add({ [pathName]: definition } as never);
    }
  }
  for (const optionalField of [
    "position",
    "resumeUrl",
    "resumePublicId",
  ] as const) {
    const schemaPath = cachedCandidateModel.schema.path(optionalField);
    if (schemaPath) {
      schemaPath.required(false);
    }
  }
}

export const Candidate: Model<ICandidate> =
  cachedCandidateModel ||
  mongoose.model<ICandidate>("Candidate", CandidateSchema);
