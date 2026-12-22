export interface InterviewQuestionItem {
  id: string;
  subTech: string;
  question: string;
  difficulty: "easy" | "medium" | "hard";
  expectedHint?: string;
}

export interface TechStackPreset {
  name: string;
  aliases: string[];
  subTechnologies: string[];
}

export interface CategorizedStackResult {
  techStack: string;
  subTechnologies: string[];
  questions: InterviewQuestionItem[];
  provider: "gemini" | "openai" | "catalog";
  confidence: "ai" | "catalog";
}

export const TECH_STACK_PRESETS: TechStackPreset[] = [
  {
    name: "MERN Stack",
    aliases: ["mern", "mongodb express react node", "mern full stack"],
    subTechnologies: ["MongoDB", "Express.js", "React", "Node.js"],
  },
  {
    name: "MEAN Stack",
    aliases: ["mean", "mongodb express angular node", "mean full stack"],
    subTechnologies: ["MongoDB", "Express.js", "Angular", "Node.js"],
  },
  {
    name: "Next.js & TypeScript",
    aliases: ["nextjs", "next.js", "next", "typescript", "t3"],
    subTechnologies: ["Next.js", "React", "TypeScript", "API Routes & SSR"],
  },
  {
    name: "Python Full Stack",
    aliases: ["python", "django", "flask", "fastapi", "python full stack"],
    subTechnologies: ["Python", "Django / FastAPI", "PostgreSQL", "REST APIs"],
  },
  {
    name: "Java Full Stack",
    aliases: ["java", "spring", "spring boot", "java full stack", "j2ee"],
    subTechnologies: ["Core Java", "Spring Boot", "Hibernate / JPA", "SQL"],
  },
  {
    name: "Data Science & Analytics",
    aliases: ["data science", "data analytics", "analytics", "bi", "power bi"],
    subTechnologies: ["Python", "Pandas & NumPy", "SQL", "Statistics & Visualization"],
  },
  {
    name: "AI & Machine Learning",
    aliases: ["ai", "ml", "ai/ml", "machine learning", "deep learning", "genai"],
    subTechnologies: ["Python", "Machine Learning", "Deep Learning / NLP", "LLMs & Prompting"],
  },
  {
    name: "React Native / Mobile",
    aliases: ["react native", "mobile", "flutter", "android", "ios"],
    subTechnologies: ["React Native / Flutter", "State Management", "APIs & Offline Sync", "Mobile Performance"],
  },
  {
    name: "DevOps & Cloud",
    aliases: ["devops", "cloud", "aws", "azure", "gcp", "docker", "kubernetes"],
    subTechnologies: ["Docker", "Kubernetes", "CI/CD Pipelines", "Cloud (AWS / Azure)"],
  },
  {
    name: "PHP & Laravel",
    aliases: ["php", "laravel", "lamp", "wordpress"],
    subTechnologies: ["PHP", "Laravel", "MySQL", "REST APIs"],
  },
  {
    name: "UI/UX Design",
    aliases: ["ui", "ux", "ui/ux", "figma", "product design"],
    subTechnologies: ["User Research", "Wireframing & Figma", "Design Systems", "Usability Testing"],
  },
  {
    name: "Digital Marketing",
    aliases: ["digital marketing", "seo", "sem", "marketing", "social media"],
    subTechnologies: ["SEO", "Paid Ads (PPC)", "Content Strategy", "Analytics & Funnels"],
  },
  {
    name: "Graphic Design",
    aliases: ["graphic design", "photoshop", "illustrator", "canva", "branding"],
    subTechnologies: ["Visual Hierarchy", "Typography & Color", "Branding", "Design Tools"],
  },
  {
    name: "Cyber Security",
    aliases: ["cyber security", "cybersecurity", "ethical hacking", "infosec", "network security"],
    subTechnologies: ["Network Security", "OWASP Top 10", "Incident Response", "IAM & Encryption"],
  },
  {
    name: "QA & Testing",
    aliases: ["qa", "testing", "selenium", "cypress", "playwright", "automation testing"],
    subTechnologies: ["Manual Testing", "Automation (Selenium/Playwright)", "API Testing", "Bug Tracking"],
  },
  {
    name: "Power BI & Excel",
    aliases: ["power bi", "excel", "tableau", "business intelligence"],
    subTechnologies: ["Power BI", "DAX & Data Modeling", "Advanced Excel", "Dashboards"],
  },
  {
    name: "Accounting & Tally",
    aliases: ["accounting", "tally", "gst", "finance", "bookkeeping"],
    subTechnologies: ["Financial Accounting", "Tally Prime", "GST & Taxation", "Reconciliation"],
  },
  {
    name: "PMP / Agile Scrum",
    aliases: ["pmp", "agile", "scrum", "project management", "kanban"],
    subTechnologies: ["Scrum Ceremonies", "Sprint Planning", "Risk Management", "Stakeholder Comms"],
  },
  {
    name: "HR & Management",
    aliases: ["hr", "human resources", "recruitment", "talent acquisition", "management"],
    subTechnologies: ["Talent Acquisition", "Employee Relations", "HR Policies", "Performance Reviews"],
  },
];

const QUESTION_BANK: Record<string, Omit<InterviewQuestionItem, "id">[]> = {
  MongoDB: [
    {
      subTech: "MongoDB",
      question: "What is the difference between embedding documents and referencing documents in MongoDB?",
      difficulty: "easy",
      expectedHint: "Data locality & read speed vs document size & reuse across collections.",
    },
    {
      subTech: "MongoDB",
      question: "How do indexes improve query performance in MongoDB, and when would you use a compound index?",
      difficulty: "medium",
      expectedHint: "Avoids collection scans; ESR rule (Equality, Sort, Range).",
    },
    {
      subTech: "MongoDB",
      question: "Explain how the MongoDB aggregation pipeline works and name three common stages.",
      difficulty: "medium",
      expectedHint: "$match, $group, $lookup, $project, $sort.",
    },
  ],
  "Express.js": [
    {
      subTech: "Express.js",
      question: "What is middleware in Express.js and how does the next() function control execution flow?",
      difficulty: "easy",
      expectedHint: "Intercepts req/res cycle; calling next() passes control or errors.",
    },
    {
      subTech: "Express.js",
      question: "How do you implement centralized error handling in an Express.js REST API?",
      difficulty: "medium",
      expectedHint: "4-argument error middleware (err, req, res, next) registered last.",
    },
    {
      subTech: "Express.js",
      question: "How do you secure Express APIs against common vulnerabilities like CORS issues, injection, or brute force?",
      difficulty: "hard",
      expectedHint: "Helmet, rate limiting, CORS allowlist, input validation, parameterized queries.",
    },
  ],
  React: [
    {
      subTech: "React",
      question: "Explain the difference between props and state, and when a component re-renders in React.",
      difficulty: "easy",
      expectedHint: "Props are immutable inputs; state/context/parent changes trigger re-render.",
    },
    {
      subTech: "React",
      question: "How do useEffect dependencies work, and what causes stale closures or infinite render loops?",
      difficulty: "medium",
      expectedHint: "Dependency comparison, cleanup function, avoiding unmemoized state setters.",
    },
    {
      subTech: "React",
      question: "How would you optimize a React page that renders a large list or slow derived calculation?",
      difficulty: "hard",
      expectedHint: "Virtualization, React.memo, useMemo, useCallback, code splitting.",
    },
  ],
  "Node.js": [
    {
      subTech: "Node.js",
      question: "Explain the Node.js Event Loop and how asynchronous non-blocking I/O works.",
      difficulty: "medium",
      expectedHint: "Call stack, libuv thread pool, timers/poll/check phases, microtasks.",
    },
    {
      subTech: "Node.js",
      question: "What is the difference between Promises, async/await, and callbacks in Node.js?",
      difficulty: "easy",
      expectedHint: "Readability, error propagation with try/catch, avoiding callback hell.",
    },
    {
      subTech: "Node.js",
      question: "How do streams help when processing large file uploads or downloads in Node.js?",
      difficulty: "hard",
      expectedHint: "Backpressure, low memory footprint via chunks instead of buffering full file.",
    },
  ],
  Angular: [
    {
      subTech: "Angular",
      question: "Explain dependency injection and services in Angular.",
      difficulty: "easy",
      expectedHint: "Singleton/scoped providers, @Injectable, separation of business logic.",
    },
    {
      subTech: "Angular",
      question: "What is the difference between Observables (RxJS) and Promises in Angular?",
      difficulty: "medium",
      expectedHint: "Multiple emissions, cancellation, operators like switchMap/debounceTime.",
    },
    {
      subTech: "Angular",
      question: "How does Angular Change Detection work and what does OnPush improve?",
      difficulty: "hard",
      expectedHint: "Checks component only on new input reference, events, or async pipe.",
    },
  ],
  "Next.js": [
    {
      subTech: "Next.js",
      question: "Compare Server Components and Client Components in the Next.js App Router.",
      difficulty: "easy",
      expectedHint: "Zero client JS for RSC, interactivity/hooks require 'use client'.",
    },
    {
      subTech: "Next.js",
      question: "When would you choose SSR, SSG, or ISR for a Next.js page?",
      difficulty: "medium",
      expectedHint: "Freshness vs caching & build time trade-offs.",
    },
  ],
  TypeScript: [
    {
      subTech: "TypeScript",
      question: "What is the difference between `interface` and `type` in TypeScript?",
      difficulty: "easy",
      expectedHint: "Declaration merging vs unions/intersections/tuples.",
    },
    {
      subTech: "TypeScript",
      question: "Explain generics and utility types like Partial, Pick, and Omit.",
      difficulty: "medium",
      expectedHint: "Reusable type-safe abstractions without losing inference.",
    },
  ],
  Python: [
    {
      subTech: "Python",
      question: "Explain the difference between lists, tuples, sets, and dictionaries in Python.",
      difficulty: "easy",
      expectedHint: "Mutability, ordering, uniqueness, hash lookup.",
    },
    {
      subTech: "Python",
      question: "What are decorators and generators, and where do you use them in real projects?",
      difficulty: "medium",
      expectedHint: "Wrapping behavior (auth/logging) and lazy iteration via yield.",
    },
  ],
  "Django / FastAPI": [
    {
      subTech: "Django / FastAPI",
      question: "How does Django ORM or FastAPI dependency injection streamline backend development?",
      difficulty: "medium",
      expectedHint: "Migrations/QuerySets or Pydantic validation & OpenAPI docs.",
    },
    {
      subTech: "Django / FastAPI",
      question: "How do you prevent N+1 query problems in Django ORM?",
      difficulty: "hard",
      expectedHint: "select_related for FK/O2O, prefetch_related for M2M/reverse FK.",
    },
  ],
  "Core Java": [
    {
      subTech: "Core Java",
      question: "Explain the four pillars of OOP with a practical example in Java.",
      difficulty: "easy",
      expectedHint: "Encapsulation, Inheritance, Polymorphism, Abstraction.",
    },
    {
      subTech: "Core Java",
      question: "What is the difference between HashMap and ConcurrentHashMap?",
      difficulty: "medium",
      expectedHint: "Thread safety, locking granularity, null key handling.",
    },
  ],
  "Spring Boot": [
    {
      subTech: "Spring Boot",
      question: "How does Spring Boot auto-configuration work?",
      difficulty: "medium",
      expectedHint: "@EnableAutoConfiguration, conditional beans based on classpath.",
    },
    {
      subTech: "Spring Boot",
      question: "Explain the difference between @RestController, @Service, and @Repository.",
      difficulty: "easy",
      expectedHint: "Layered architecture stereotypes and exception translation.",
    },
  ],
  SQL: [
    {
      subTech: "SQL",
      question: "Explain INNER JOIN, LEFT JOIN, and when to use GROUP BY with HAVING.",
      difficulty: "easy",
      expectedHint: "Matching vs unmatched rows; HAVING filters aggregated groups.",
    },
    {
      subTech: "SQL",
      question: "What are database normalization and ACID transactions?",
      difficulty: "medium",
      expectedHint: "1NF-3NF redundancy control; Atomicity, Consistency, Isolation, Durability.",
    },
  ],
  PostgreSQL: [
    {
      subTech: "PostgreSQL",
      question: "When would you use JSONB vs normalized relational tables in PostgreSQL?",
      difficulty: "medium",
      expectedHint: "Flexible semi-structured attributes vs strict foreign keys & joins.",
    },
  ],
  Docker: [
    {
      subTech: "Docker",
      question: "What is the difference between a Docker image and a container, and how do multi-stage builds help?",
      difficulty: "easy",
      expectedHint: "Immutable blueprint vs running instance; smaller secure prod images.",
    },
  ],
  Kubernetes: [
    {
      subTech: "Kubernetes",
      question: "Explain the relationship between Pods, Deployments, and Services in Kubernetes.",
      difficulty: "medium",
      expectedHint: "Workload lifecycle, scaling/rollouts, stable networking.",
    },
  ],
  "CI/CD Pipelines": [
    {
      subTech: "CI/CD Pipelines",
      question: "Walk through the stages of a reliable CI/CD pipeline for a web app.",
      difficulty: "medium",
      expectedHint: "Lint, test, build, security scan, staging deploy, rollback strategy.",
    },
  ],
  "Cloud (AWS / Azure)": [
    {
      subTech: "Cloud (AWS / Azure)",
      question: "How do you manage secrets, IAM permissions, and autoscaling securely in the cloud?",
      difficulty: "medium",
      expectedHint: "Least privilege, secret manager, load balancer + autoscaling groups.",
    },
  ],
  "User Research": [
    {
      subTech: "User Research",
      question: "How do you plan and run a usability study or user interview to validate a design idea?",
      difficulty: "easy",
      expectedHint: "Defining goals, unbiased tasks, observing pain points, synthesizing insights.",
    },
  ],
  "Wireframing & Figma": [
    {
      subTech: "Wireframing & Figma",
      question: "What is the difference between low-fidelity wireframes, mockups, and interactive prototypes in Figma?",
      difficulty: "easy",
      expectedHint: "Structure & flow vs visual polish vs clickable user testing.",
    },
    {
      subTech: "Wireframing & Figma",
      question: "How do Auto Layout, variants, and components speed up responsive UI design in Figma?",
      difficulty: "medium",
      expectedHint: "Reusable tokens, consistent spacing, easy state switching across breakpoints.",
    },
  ],
  "Design Systems": [
    {
      subTech: "Design Systems",
      question: "How do you ensure accessibility (contrast, focus states, typography scale) across a design system?",
      difficulty: "medium",
      expectedHint: "WCAG AA contrast, scalable type hierarchy, semantic spacing & states.",
    },
  ],
  SEO: [
    {
      subTech: "SEO",
      question: "Explain the difference between on-page SEO, off-page SEO, and technical SEO.",
      difficulty: "easy",
      expectedHint: "Content/meta optimization vs backlinks/authority vs crawlability & Core Web Vitals.",
    },
    {
      subTech: "SEO",
      question: "How do you conduct keyword research and map keywords to user search intent?",
      difficulty: "medium",
      expectedHint: "Informational vs commercial/transactional intent, volume vs competition.",
    },
  ],
  "Paid Ads (PPC)": [
    {
      subTech: "Paid Ads (PPC)",
      question: "Which metrics do you track to measure ROI on Google Ads or Meta Ads campaigns?",
      difficulty: "easy",
      expectedHint: "CTR, CPC, CPA, ROAS, conversion rate, quality score.",
    },
  ],
  "Analytics & Funnels": [
    {
      subTech: "Analytics & Funnels",
      question: "How do you diagnose a high bounce rate or drop-off between landing page and conversion?",
      difficulty: "medium",
      expectedHint: "GA4 funnel tracking, page speed, message match, CTA clarity, A/B testing.",
    },
  ],
};

function buildQuestionId(subTech: string, idx: number): string {
  const slug = subTech
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${slug}-${idx + 1}`;
}

export function matchTechStackPreset(rawInput: string): TechStackPreset | null {
  const normalized = rawInput.trim().toLowerCase();
  if (!normalized) return null;

  for (const preset of TECH_STACK_PRESETS) {
    if (
      preset.name.toLowerCase() === normalized ||
      preset.aliases.some((alias) => normalized.includes(alias))
    ) {
      return preset;
    }
  }
  return null;
}

export function getLocalCategorizedStack(rawInput: string): CategorizedStackResult {
  const trimmed = rawInput.trim();
  const preset = matchTechStackPreset(trimmed);

  let stackName = preset ? preset.name : trimmed || "General Technical";
  let subTechnologies: string[] = [];

  if (preset) {
    subTechnologies = [...preset.subTechnologies];
  } else if (trimmed.includes(",") || trimmed.includes("/") || trimmed.includes("+")) {
    subTechnologies = trimmed
      .split(/[,/+]+/)
      .map((item) => item.trim())
      .filter((item) => item.length > 0)
      .slice(0, 6);
  } else if (trimmed) {
    subTechnologies = [trimmed, "Core Fundamentals", "Problem Solving", "Project Experience"];
  } else {
    stackName = "General Technical";
    subTechnologies = ["Core Fundamentals", "Problem Solving", "Communication"];
  }

  const questions: InterviewQuestionItem[] = [];
  for (const subTech of subTechnologies) {
    const bankMatch =
      QUESTION_BANK[subTech] ||
      Object.entries(QUESTION_BANK).find(
        ([key]) =>
          key.toLowerCase() === subTech.toLowerCase() ||
          subTech.toLowerCase().includes(key.toLowerCase()) ||
          key.toLowerCase().includes(subTech.toLowerCase())
      )?.[1];

    if (bankMatch && bankMatch.length > 0) {
      bankMatch.forEach((item, idx) => {
        questions.push({
          id: buildQuestionId(subTech, idx),
          subTech,
          question: item.question,
          difficulty: item.difficulty,
          expectedHint: item.expectedHint,
        });
      });
    } else {
      questions.push(
        {
          id: buildQuestionId(subTech, 0),
          subTech,
          question: `Explain the core concepts of ${subTech} and where you have applied it in a real project.`,
          difficulty: "easy",
          expectedHint: "Clarity on fundamentals and hands-on usage.",
        },
        {
          id: buildQuestionId(subTech, 1),
          subTech,
          question: `What common challenges or performance issues occur in ${subTech}, and how do you solve them?`,
          difficulty: "medium",
          expectedHint: "Debugging workflow, best practices, trade-offs.",
        }
      );
    }
  }

  return {
    techStack: stackName,
    subTechnologies,
    questions,
    provider: "catalog",
    confidence: "catalog",
  };
}

function parseAiJson(raw: string): Record<string, unknown> | null {
  const cleaned = raw.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(cleaned);
  const candidate = fenced ? fenced[1].trim() : cleaned;
  try {
    return JSON.parse(candidate) as Record<string, unknown>;
  } catch {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1)) as Record<
          string,
          unknown
        >;
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * Automatically categorizes a tech stack into sub-technologies and generates
 * tailored interview questions using Gemini / OpenAI when configured, falling
 * back cleanly to the curated question catalog.
 */
export async function categorizeTechStackWithAI(params: {
  techStack: string;
  course?: string;
  position?: string;
  companyName?: string;
}): Promise<CategorizedStackResult> {
  const fallback = getLocalCategorizedStack(params.techStack || params.course || "");
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openAiKey = process.env.OPENAI_API_KEY?.trim();

  if (!geminiKey && !openAiKey) {
    return fallback;
  }

  const prompt = `You are a senior technical interviewer at ${params.companyName || "TalentBridge"}.
Given the tech stack "${params.techStack || params.course || "General"}", course "${params.course || ""}", and role "${params.position || ""}":
1. Automatically categorize the tech stack into 3 to 5 clear sub-technologies (for example: "MERN" -> ["MongoDB", "Express.js", "React", "Node.js"]).
2. Generate 2 concise, practical interview questions per sub-technology.

Return STRICT JSON only:
{
  "techStack": "Canonical stack name",
  "subTechnologies": ["SubTech1", "SubTech2"],
  "questions": [
    {
      "subTech": "SubTech1",
      "question": "Clear spoken-friendly interview question",
      "difficulty": "easy" | "medium" | "hard",
      "expectedHint": "Short 1-line hint of what a good answer covers"
    }
  ]
}`;

  try {
    let text = "";
    let provider: "gemini" | "openai" = "gemini";

    if (geminiKey) {
      const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: "application/json",
            },
          }),
        }
      );
      if (!res.ok) return fallback;
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      text =
        data.candidates?.[0]?.content?.parts
          ?.map((p) => p.text || "")
          .join("\n") || "";
      provider = "gemini";
    } else if (openAiKey) {
      const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openAiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          response_format: { type: "json_object" },
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (!res.ok) return fallback;
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      text = data.choices?.[0]?.message?.content || "";
      provider = "openai";
    }

    const parsed = parseAiJson(text);
    if (!parsed) return fallback;

    const subTechnologies = Array.isArray(parsed.subTechnologies)
      ? parsed.subTechnologies
          .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
          .map((item) => item.trim())
          .slice(0, 6)
      : fallback.subTechnologies;

    const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions : [];
    const questions: InterviewQuestionItem[] = rawQuestions
      .map((item, idx): InterviewQuestionItem | null => {
        if (!item || typeof item !== "object") return null;
        const q = item as Record<string, unknown>;
        const subTech =
          typeof q.subTech === "string" && q.subTech.trim()
            ? q.subTech.trim()
            : subTechnologies[0] || "General";
        const question = typeof q.question === "string" ? q.question.trim() : "";
        if (!question) return null;
        const difficulty: InterviewQuestionItem["difficulty"] =
          q.difficulty === "easy" ||
          q.difficulty === "medium" ||
          q.difficulty === "hard"
            ? q.difficulty
            : "medium";
        return {
          id: buildQuestionId(subTech, idx),
          subTech,
          question,
          difficulty,
          expectedHint:
            typeof q.expectedHint === "string" ? q.expectedHint.trim() : "",
        };
      })
      .filter((item): item is InterviewQuestionItem => item !== null);

    if (questions.length === 0) return fallback;

    return {
      techStack:
        typeof parsed.techStack === "string" && parsed.techStack.trim()
          ? parsed.techStack.trim()
          : fallback.techStack,
      subTechnologies,
      questions,
      provider,
      confidence: "ai",
    };
  } catch {
    return fallback;
  }
}
