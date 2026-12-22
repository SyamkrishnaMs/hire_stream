import mongoose, { Document, Model, Schema, Types } from "mongoose";
import type { OfferChannel } from "@/models/Candidate";

export interface IHiringRecord extends Document {
  companyId: Types.ObjectId;
  candidateId: Types.ObjectId;
  dateKey: string;
  status: "shortlisted" | "offered";
  candidate: {
    fullName: string;
    email: string;
    phone: string;
    qualification?: string;
    course?: string;
    techStack?: string;
    category: string;
    position?: string;
    resumeUrl?: string;
  };
  interviewer: {
    id?: string;
    name: string;
    email: string;
    phone?: string;
    photo?: string;
    portalCode?: string;
  };
  marks?: {
    technical: number;
    communication: number;
    problemSolving: number;
    totalScore: number;
    feedback?: string;
    evaluatedAt?: Date;
  };
  practicalTest?: {
    completed: boolean;
    score?: number;
    language?: string;
    questionTitle?: string;
    verdict?: string;
  };
  offerLetter?: {
    pdfUrl?: string;
    salary?: string;
    joiningDate?: string;
    sentVia?: OfferChannel[];
    sentAt?: Date;
  };
  recordedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const HiringRecordSchema = new Schema<IHiringRecord>(
  {
    companyId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    candidateId: {
      type: Schema.Types.ObjectId,
      ref: "Candidate",
      required: true,
    },
    dateKey: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ["shortlisted", "offered"],
      required: true,
      index: true,
    },
    candidate: {
      fullName: { type: String, required: true, trim: true },
      email: { type: String, required: true, trim: true, lowercase: true },
      phone: { type: String, default: "", trim: true },
      qualification: { type: String, default: "", trim: true },
      course: { type: String, default: "", trim: true },
      techStack: { type: String, default: "", trim: true },
      category: { type: String, default: "General", trim: true },
      position: { type: String, default: "", trim: true },
      resumeUrl: { type: String, default: "", trim: true },
    },
    interviewer: {
      id: { type: String, default: "", trim: true },
      name: { type: String, default: "Unassigned", trim: true },
      email: { type: String, default: "", trim: true, lowercase: true },
      phone: { type: String, default: "", trim: true },
      photo: { type: String, default: "", trim: true },
      portalCode: { type: String, default: "", trim: true, uppercase: true },
    },
    marks: {
      type: Schema.Types.Mixed,
      default: undefined,
    },
    practicalTest: {
      type: Schema.Types.Mixed,
      default: undefined,
    },
    offerLetter: {
      type: Schema.Types.Mixed,
      default: undefined,
    },
    recordedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

HiringRecordSchema.index({ companyId: 1, candidateId: 1 }, { unique: true });
HiringRecordSchema.index({ companyId: 1, dateKey: -1 });

export const HiringRecord: Model<IHiringRecord> =
  (mongoose.models.HiringRecord as Model<IHiringRecord>) ||
  mongoose.model<IHiringRecord>("HiringRecord", HiringRecordSchema);
