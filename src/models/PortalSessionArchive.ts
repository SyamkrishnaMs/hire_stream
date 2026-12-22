import mongoose, { Document, Model, Schema, Types } from "mongoose";

export interface IArchivedCandidate {
  candidateId: Types.ObjectId;
  fullName: string;
  email: string;
  phone: string;
  course?: string;
  qualification?: string;
  techStack?: string;
  subTechnologies?: string[];
  position?: string;
  source?: string;
  resumeUrl?: string;
  status: string;
  evaluationMode?: string;
  marks?: {
    technical: number;
    communication: number;
    problemSolving: number;
    totalScore: number;
    feedback?: string;
    evaluatedAt?: Date;
  };
  questionResponses?: Array<{
    questionId: string;
    subTech: string;
    question: string;
    answer: string;
    accepted: boolean;
    transcript?: string;
    note?: string;
    answeredAt?: Date;
  }>;
  aiAnalysis?: {
    companyName?: string;
    mode?: string;
    summary?: string;
    strengths?: string[];
    improvements?: string[];
    recommendation?: string;
    confidence?: string;
    analyzedAt?: Date;
  };
  createdAt?: Date;
}

export interface IPortalSessionArchive extends Document {
  companyId?: Types.ObjectId;
  companyName: string;
  hrUserId?: Types.ObjectId;
  interviewerId: Types.ObjectId;
  interviewerName: string;
  interviewerEmail: string;
  interviewerPhone?: string;
  portalCode: string;
  expired: boolean;
  finishedAt: Date;
  totalCandidates: number;
  evaluatedCandidates: number;
  candidates: IArchivedCandidate[];
  createdAt: Date;
  updatedAt: Date;
}

const ArchivedCandidateSchema = new Schema<IArchivedCandidate>(
  {
    candidateId: { type: Schema.Types.ObjectId, ref: "Candidate", required: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, default: "", trim: true },
    course: { type: String, default: "", trim: true },
    qualification: { type: String, default: "", trim: true },
    techStack: { type: String, default: "", trim: true },
    subTechnologies: { type: [String], default: [] },
    position: { type: String, default: "", trim: true },
    source: { type: String, default: "manual", trim: true },
    resumeUrl: { type: String, default: "", trim: true },
    status: { type: String, default: "pending", trim: true },
    evaluationMode: { type: String, default: "ai", trim: true },
    marks: { type: Schema.Types.Mixed, default: undefined },
    questionResponses: { type: [Schema.Types.Mixed], default: [] },
    aiAnalysis: { type: Schema.Types.Mixed, default: undefined },
    createdAt: { type: Date, default: undefined },
  },
  { _id: false }
);

const PortalSessionArchiveSchema = new Schema<IPortalSessionArchive>(
  {
    companyId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      index: true,
      default: undefined,
    },
    companyName: {
      type: String,
      required: [true, "Company name is required for data isolation"],
      trim: true,
      index: true,
    },
    hrUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: undefined,
      index: true,
    },
    interviewerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    interviewerName: { type: String, required: true, trim: true },
    interviewerEmail: { type: String, required: true, trim: true, lowercase: true },
    interviewerPhone: { type: String, default: "", trim: true },
    portalCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    expired: { type: Boolean, default: true },
    finishedAt: { type: Date, required: true, default: Date.now },
    totalCandidates: { type: Number, default: 0 },
    evaluatedCandidates: { type: Number, default: 0 },
    candidates: { type: [ArchivedCandidateSchema], default: [] },
  },
  {
    timestamps: true,
  }
);

const cachedArchiveModel = mongoose.models.PortalSessionArchive as
  | Model<IPortalSessionArchive>
  | undefined;
if (cachedArchiveModel && !cachedArchiveModel.schema.path("companyId")) {
  cachedArchiveModel.schema.add({
    companyId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      index: true,
      default: undefined,
    },
  } as never);
}

export const PortalSessionArchive: Model<IPortalSessionArchive> =
  cachedArchiveModel ||
  mongoose.model<IPortalSessionArchive>(
    "PortalSessionArchive",
    PortalSessionArchiveSchema
  );
