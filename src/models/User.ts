import mongoose, { Document, Model, Schema } from "mongoose";
import type { UserRole } from "@/lib/roles";

export interface CompanyLocation {
  address: string;
  lat: number;
  lng: number;
}

export interface IUser extends Document {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  companyId?: mongoose.Types.ObjectId;
  phone?: string;
  department?: string;
  companyName?: string;
  companyLogo?: string;
  registrationNumber?: string;
  companyLocation?: CompanyLocation;
  portalCode?: string;
  portalActivated?: boolean;
  portalExpired?: boolean;
  activatedAt?: Date;
  lastLoginAt?: Date;
  portalFinishedAt?: Date;
  livePhoto?: string;
  createdByHr?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const CompanyLocationSchema = new Schema<CompanyLocation>(
  {
    address: { type: String, trim: true, default: "" },
    lat: { type: Number, default: 28.6139 },
    lng: { type: Number, default: 77.209 },
  },
  { _id: false }
);

const UserSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Please provide a valid email address"],
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: 6,
      select: false,
    },
    role: {
      type: String,
      enum: ["hr", "interviewer"],
      required: [true, "Role must be either hr or interviewer"],
    },
    companyId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      index: true,
      default: undefined,
    },
    phone: {
      type: String,
      trim: true,
      default: "",
    },
    department: {
      type: String,
      trim: true,
      default: "",
    },
    companyName: {
      type: String,
      trim: true,
      default: "",
    },
    companyLogo: {
      type: String,
      trim: true,
      default: "",
    },
    registrationNumber: {
      type: String,
      trim: true,
      default: "",
    },
    companyLocation: {
      type: CompanyLocationSchema,
      default: undefined,
    },
    portalCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },
    portalActivated: {
      type: Boolean,
      default: false,
    },
    portalExpired: {
      type: Boolean,
      default: false,
    },
    activatedAt: {
      type: Date,
      default: undefined,
    },
    lastLoginAt: {
      type: Date,
      default: undefined,
    },
    portalFinishedAt: {
      type: Date,
      default: undefined,
    },
    livePhoto: {
      type: String,
      trim: true,
      default: "",
    },
    createdByHr: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: undefined,
    },
  },
  {
    timestamps: true,
  }
);

const cachedUserModel = mongoose.models.User as Model<IUser> | undefined;
if (cachedUserModel) {
  for (const [pathName, definition] of Object.entries(
    UserSchema.obj as Record<string, unknown>
  )) {
    if (!cachedUserModel.schema.path(pathName)) {
      cachedUserModel.schema.add({ [pathName]: definition } as never);
    }
  }
}

export const User: Model<IUser> =
  cachedUserModel || mongoose.model<IUser>("User", UserSchema);
