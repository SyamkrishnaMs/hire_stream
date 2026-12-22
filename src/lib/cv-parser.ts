import zlib from "zlib";

export type CvParserProvider = "gemini" | "openai" | "heuristic";

export interface ParsedCandidateDetails {
  fullName: string;
  email: string;
  phone: string;
  course: string;
  qualification: string;
  position: string;
  summary: string;
  provider: CvParserProvider;
  confidence: "ai" | "heuristic";
  warnings: string[];
}

export interface CvParserStatus {
  aiConfigured: boolean;
  provider: CvParserProvider;
  whatsappConfigured: boolean;
}

const EXTRACTION_PROMPT = `You are an expert HR & Recruitment CV parser.
Extract the candidate's details from the attached CV / resume or WhatsApp message text and return STRICT JSON matching this exact schema (no markdown, no explanation):
{
  "fullName": "Candidate's full name or empty string",
  "email": "Candidate's email address or empty string",
  "phone": "Candidate's mobile/WhatsApp phone number (include country code if present) or empty string",
  "course": "Specific course, branch, specialization, or certification (e.g. Computer Science Engineering, Full Stack Web Development, Data Science, Finance) or empty string",
  "qualification": "Highest academic qualification/degree (e.g. B.Tech, M.Tech, BCA, MCA, B.Sc, M.Sc, MBA, BBA, B.Com, Diploma, PhD) or empty string",
  "position": "Target job role or headline if mentioned (e.g. Frontend Developer, Software Engineer) or empty string",
  "summary": "Brief 1-sentence summary of the candidate's profile or empty string"
}
Rules:
- Use empty string "" for any field not clearly present; do NOT fabricate values.
- Normalize email to lowercase.
- Keep phone digits with optional leading +.`;

const GEMINI_INLINE_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const OPENAI_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

export function getCvParserStatus(): CvParserStatus {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY?.trim());
  const provider: CvParserProvider = hasGemini
    ? "gemini"
    : hasOpenAI
      ? "openai"
      : "heuristic";

  return {
    aiConfigured: hasGemini || hasOpenAI,
    provider,
    whatsappConfigured: Boolean(
      process.env.WHATSAPP_ACCESS_TOKEN?.trim() &&
        process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
    ),
  };
}

function normalizeMimeType(mimeType: string, fileName: string): string {
  const cleaned = mimeType.toLowerCase().split(";")[0].trim();
  if (cleaned && cleaned !== "application/octet-stream") {
    return cleaned === "image/jpg" ? "image/jpeg" : cleaned;
  }

  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  switch (ext) {
    case "pdf":
      return "application/pdf";
    case "docx":
      return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    case "doc":
      return "application/msword";
    case "png":
      return "image/png";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "webp":
      return "image/webp";
    case "txt":
      return "text/plain";
    default:
      return cleaned || "application/octet-stream";
  }
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

/**
 * Extracts readable text from a .docx ZIP buffer's word/document.xml using
 * built-in Node zlib without external dependencies.
 */
function extractTextFromDocxBuffer(buffer: Buffer): string {
  try {
    let offset = 0;
    const localHeaderSig = 0x04034b50;

    while (offset + 30 <= buffer.length) {
      if (buffer.readUInt32LE(offset) !== localHeaderSig) {
        // Jump to next possible local header
        const nextIdx = buffer.indexOf(
          Buffer.from([0x50, 0x4b, 0x03, 0x04]),
          offset + 1
        );
        if (nextIdx === -1) break;
        offset = nextIdx;
      }

      const compressionMethod = buffer.readUInt16LE(offset + 8);
      const compressedSize = buffer.readUInt32LE(offset + 18);
      const fileNameLength = buffer.readUInt16LE(offset + 26);
      const extraFieldLength = buffer.readUInt16LE(offset + 28);
      const nameStart = offset + 30;
      const nameEnd = nameStart + fileNameLength;
      const dataStart = nameEnd + extraFieldLength;

      if (nameEnd > buffer.length || dataStart > buffer.length) break;

      const entryName = buffer.subarray(nameStart, nameEnd).toString("utf8");
      const dataEnd =
        compressedSize > 0
          ? Math.min(dataStart + compressedSize, buffer.length)
          : buffer.length;

      if (entryName === "word/document.xml") {
        const compressedData = buffer.subarray(dataStart, dataEnd);
        let xml = "";

        if (compressionMethod === 0) {
          xml = compressedData.toString("utf8");
        } else if (compressionMethod === 8) {
          xml = zlib.inflateRawSync(compressedData).toString("utf8");
        }

        if (xml) {
          return decodeXmlEntities(
            xml
              .replace(/<\/w:p>/g, "\n")
              .replace(/<w:br[^>]*\/>/g, "\n")
              .replace(/<w:tab[^>]*\/>/g, "\t")
              .replace(/<[^>]+>/g, " ")
          )
            .replace(/[ \t]+/g, " ")
            .replace(/\n{3,}/g, "\n\n")
            .trim();
        }
      }

      if (compressedSize === 0) break;
      offset = dataEnd;
    }
  } catch {
    // Fall through to empty string if zip structure uses data descriptors or is malformed
  }
  return "";
}

/**
 * Best-effort ASCII text extraction for legacy/uncompressed PDFs or DOC files
 * when no multimodal AI API key is configured.
 */
function extractFallbackReadableText(buffer: Buffer, mimeType: string): string {
  if (mimeType === "text/plain") {
    return buffer.toString("utf8").trim();
  }

  if (
    mimeType ===
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return extractTextFromDocxBuffer(buffer);
  }

  const latin = buffer.toString("latin1");
  const matches = latin.match(/[A-Za-z0-9@._+:/(),\-\s]{4,}/g) || [];
  const filtered = matches
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter(
      (s) =>
        s.length >= 4 &&
        !/^(obj|endobj|stream|endstream|xref|trailer|startxref|BT|ET|Tf|Td|TJ|cm|rg|RG)/.test(
          s
        )
    );

  return filtered.slice(0, 400).join("\n");
}

function safeString(value: unknown, maxLen = 200): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

function normalizePhone(raw: string): string {
  const cleaned = raw.trim().replace(/[^\d+\s()-]/g, "");
  return cleaned.slice(0, 30);
}

function extractJsonObject(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  const fencedMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;

  try {
    const parsed = JSON.parse(candidate);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        const parsed = JSON.parse(candidate.slice(start, end + 1));
        return parsed && typeof parsed === "object"
          ? (parsed as Record<string, unknown>)
          : null;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function normalizeParsedPayload(
  raw: Record<string, unknown>,
  provider: CvParserProvider,
  confidence: "ai" | "heuristic",
  warnings: string[] = []
): ParsedCandidateDetails {
  const email = safeString(raw.email, 160).toLowerCase();
  const validEmail = /^\S+@\S+\.\S+$/.test(email) ? email : "";

  return {
    fullName: safeString(raw.fullName, 120),
    email: validEmail,
    phone: normalizePhone(safeString(raw.phone, 40)),
    course: safeString(raw.course, 140),
    qualification: safeString(raw.qualification, 100),
    position: safeString(raw.position, 120),
    summary: safeString(raw.summary, 300),
    provider,
    confidence,
    warnings,
  };
}

function parseWithHeuristics(
  text: string,
  warnings: string[]
): ParsedCandidateDetails {
  const emailMatch = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/.exec(
    text
  );
  const phoneMatch =
    /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{5,10}\b/.exec(
      text.replace(/20\d{2}\s*[-–]\s*(?:20\d{2}|present)/gi, "")
    );

  const qualificationRegex =
    /\b(Ph\.?D|M\.?Tech|M\.?E\.?|M\.?Sc|MCA|MBA|M\.?Com|B\.?Tech|B\.?E\.?|B\.?Sc|BCA|BBA|B\.?Com|Diploma|High School|12th|HSC|SSC|Bachelor(?:'s)?|Master(?:'s)?)\b/i;
  const qualificationMatch = qualificationRegex.exec(text);

  let course = "";
  const courseLabelMatch =
    /(?:course|branch|specialization|major|stream|program(?:me)?)\s*[:\-]\s*([^\n,|]{2,80})/i.exec(
      text
    );
  if (courseLabelMatch) {
    course = courseLabelMatch[1].trim();
  } else {
    const commonCourseMatch =
      /\b(Computer Science(?: & Engineering)?|Information Technology|Software Engineering|Full Stack(?: Web Development)?|Data Science|Artificial Intelligence|Machine Learning|Electronics(?: & Communication)?|Mechanical Engineering|Civil Engineering|Electrical Engineering|Business Administration|Finance|Marketing|Human Resources|Cyber Security|Cloud Computing)\b/i.exec(
        text
      );
    if (commonCourseMatch) {
      course = commonCourseMatch[1].trim();
    }
  }

  let fullName = "";
  const nameLabelMatch = /(?:name|candidate)\s*[:\-]\s*([A-Za-z][A-Za-z .'-]{2,60})/i.exec(
    text
  );
  if (nameLabelMatch) {
    fullName = nameLabelMatch[1].trim();
  } else {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length >= 3 && l.length <= 50);
    for (const line of lines.slice(0, 8)) {
      if (
        /^(resume|curriculum vitae|cv|bio[\s-]*data|profile|contact|email|phone|mobile|address|objective|summary)$/i.test(
          line
        )
      ) {
        continue;
      }
      if (/^[A-Za-z]+(?: [A-Za-z.']+){1,3}$/.test(line)) {
        fullName = line;
        break;
      }
    }
  }

  const rawPhone = phoneMatch ? phoneMatch[0].trim() : "";
  const phoneDigits = rawPhone.replace(/\D/g, "");
  const cleanPhone = phoneDigits.length >= 8 && phoneDigits.length <= 15 ? rawPhone : "";

  return normalizeParsedPayload(
    {
      fullName,
      email: emailMatch ? emailMatch[0] : "",
      phone: cleanPhone,
      course,
      qualification: qualificationMatch ? qualificationMatch[0] : "",
      position: "",
      summary: "",
    },
    "heuristic",
    "heuristic",
    warnings
  );
}

async function parseWithGemini(params: {
  buffer?: Buffer;
  mimeType: string;
  textContent?: string;
}): Promise<ParsedCandidateDetails> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const parts: Array<Record<string, unknown>> = [{ text: EXTRACTION_PROMPT }];

  if (params.buffer && GEMINI_INLINE_MIME_TYPES.has(params.mimeType)) {
    parts.push({
      inline_data: {
        mime_type: params.mimeType,
        data: params.buffer.toString("base64"),
      },
    });
  }

  if (params.textContent) {
    parts.push({
      text: `Extracted / provided CV text:\n\n${params.textContent.slice(0, 30000)}`,
    });
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(
      `Gemini API error (${response.status}): ${errText.slice(0, 240)}`
    );
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const responseText =
    data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || "")
      .join("\n")
      .trim() || "";

  const parsedJson = extractJsonObject(responseText);
  if (!parsedJson) {
    throw new Error("Gemini returned an unreadable JSON payload.");
  }

  return normalizeParsedPayload(parsedJson, "gemini", "ai");
}

async function parseWithOpenAI(params: {
  buffer?: Buffer;
  mimeType: string;
  textContent?: string;
}): Promise<ParsedCandidateDetails> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured.");
  }

  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
  const content: Array<Record<string, unknown>> = [
    { type: "text", text: EXTRACTION_PROMPT },
  ];

  if (params.buffer && OPENAI_IMAGE_MIME_TYPES.has(params.mimeType)) {
    content.push({
      type: "image_url",
      image_url: {
        url: `data:${params.mimeType};base64,${params.buffer.toString("base64")}`,
      },
    });
  }

  if (params.textContent) {
    content.push({
      type: "text",
      text: `Extracted / provided CV text:\n\n${params.textContent.slice(0, 30000)}`,
    });
  }

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [{ role: "user", content }],
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(
      `OpenAI API error (${response.status}): ${errText.slice(0, 240)}`
    );
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  const responseText = data.choices?.[0]?.message?.content?.trim() || "";
  const parsedJson = extractJsonObject(responseText);
  if (!parsedJson) {
    throw new Error("OpenAI returned an unreadable JSON payload.");
  }

  return normalizeParsedPayload(parsedJson, "openai", "ai");
}

export async function parseCandidateCV(input: {
  buffer?: Buffer;
  mimeType?: string;
  fileName?: string;
  rawText?: string;
}): Promise<ParsedCandidateDetails> {
  const fileName = input.fileName || "resume";
  const mimeType = normalizeMimeType(input.mimeType || "", fileName);
  const warnings: string[] = [];

  let textContent = (input.rawText || "").trim();
  if (input.buffer && !GEMINI_INLINE_MIME_TYPES.has(mimeType)) {
    const extracted = extractFallbackReadableText(input.buffer, mimeType);
    if (extracted) {
      textContent = textContent ? `${textContent}\n\n${extracted}` : extracted;
    }
  } else if (
    input.buffer &&
    mimeType === "application/pdf" &&
    !process.env.GEMINI_API_KEY?.trim()
  ) {
    // OpenAI chat completions & heuristic fallback need text extraction for PDFs
    const extracted = extractFallbackReadableText(input.buffer, mimeType);
    if (extracted) {
      textContent = textContent ? `${textContent}\n\n${extracted}` : extracted;
    }
  }

  const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
  const hasOpenAI = Boolean(process.env.OPENAI_API_KEY?.trim());

  if (hasGemini) {
    const canSendBinary =
      Boolean(input.buffer) && GEMINI_INLINE_MIME_TYPES.has(mimeType);
    if (canSendBinary || textContent) {
      try {
        return await parseWithGemini({
          buffer: canSendBinary ? input.buffer : undefined,
          mimeType,
          textContent: textContent || undefined,
        });
      } catch (error) {
        const msg =
          error instanceof Error ? error.message : "Gemini parsing failed.";
        warnings.push(`${msg} Fell back to basic extraction.`);
      }
    } else {
      warnings.push(
        "Could not extract text from this file format. Please upload PDF, DOCX, TXT, or an image (PNG/JPG/WEBP)."
      );
    }
  } else if (hasOpenAI) {
    const canSendImage =
      Boolean(input.buffer) && OPENAI_IMAGE_MIME_TYPES.has(mimeType);
    if (canSendImage || textContent) {
      try {
        return await parseWithOpenAI({
          buffer: canSendImage ? input.buffer : undefined,
          mimeType,
          textContent: textContent || undefined,
        });
      } catch (error) {
        const msg =
          error instanceof Error ? error.message : "OpenAI parsing failed.";
        warnings.push(`${msg} Fell back to basic extraction.`);
      }
    } else {
      warnings.push(
        "For scanned PDFs with OpenAI, please configure GEMINI_API_KEY or upload a CV image/DOCX/text."
      );
    }
  } else {
    warnings.push(
      "No AI API key configured yet. Add GEMINI_API_KEY (recommended for PDF/images/WhatsApp CVs) or OPENAI_API_KEY to .env.local for high-accuracy automatic extraction."
    );
  }

  const fallbackText =
    textContent ||
    (input.buffer && !mimeType.startsWith("image/")
      ? extractFallbackReadableText(input.buffer, mimeType)
      : "");

  if (!fallbackText && mimeType.startsWith("image/")) {
    warnings.push(
      "Image CVs (such as WhatsApp photos/screenshots) require GEMINI_API_KEY or OPENAI_API_KEY to extract text."
    );
  }

  return parseWithHeuristics(fallbackText, warnings);
}
