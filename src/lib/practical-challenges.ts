export interface PracticalChallengeItem {
  title: string;
  prompt: string;
  language: string;
  fileName: string;
  starterCode: string;
  difficulty: "easy" | "medium" | "hard";
  expectedPoints: string[];
}

export const LANGUAGE_OPTIONS = [
  { id: "javascript", label: "JavaScript", ext: "js" },
  { id: "typescript", label: "TypeScript", ext: "ts" },
  { id: "python", label: "Python", ext: "py" },
  { id: "java", label: "Java", ext: "java" },
  { id: "sql", label: "SQL", ext: "sql" },
  { id: "html", label: "HTML / CSS", ext: "html" },
];

export function getFileExtForLanguage(language: string): string {
  const found = LANGUAGE_OPTIONS.find(
    (l) => l.id.toLowerCase() === (language || "").toLowerCase()
  );
  return found ? found.ext : "txt";
}

export function inferLanguageForCategory(category: string): string {
  const lower = (category || "").toLowerCase();
  if (lower.includes("python") || lower.includes("data science") || lower.includes("ai") || lower.includes("ml")) {
    return "python";
  }
  if (lower.includes("java") && !lower.includes("javascript")) {
    return "java";
  }
  if (lower.includes("sql") || lower.includes("power bi") || lower.includes("analytics")) {
    return "sql";
  }
  if (lower.includes("typescript") || lower.includes("next")) {
    return "typescript";
  }
  if (lower.includes("ui") || lower.includes("ux") || lower.includes("html") || lower.includes("graphic")) {
    return "html";
  }
  return "javascript";
}

export function getLocalPracticalChallenge(params: {
  category: string;
  language?: string;
}): PracticalChallengeItem {
  const lang = (
    params.language ||
    inferLanguageForCategory(params.category)
  ).toLowerCase();
  const catLower = (params.category || "").toLowerCase();

  if (catLower.includes("react") || catLower.includes("mern") || catLower.includes("next")) {
    if (lang === "typescript") {
      return {
        title: "Build a Debounced Search & Filter Hook / Helper",
        prompt:
          "Write a clean TypeScript solution to filter a list of candidates by name or skill (case-insensitive) and sort matching results by score descending. Also implement a simple debounce helper function that delays invoking a callback until after `delayMs` milliseconds.",
        language: "typescript",
        fileName: "candidateFilter.ts",
        difficulty: "medium",
        expectedPoints: [
          "Typed interfaces for Candidate and return values",
          "Case-insensitive filtering across name and skills",
          "Non-mutating sort by score descending",
          "Proper timer cleanup in debounce using clearTimeout",
        ],
        starterCode: `interface Candidate {\n  id: string;\n  name: string;\n  skills: string[];\n  score: number;\n}\n\nexport function filterAndRankCandidates(\n  candidates: Candidate[],\n  query: string\n): Candidate[] {\n  // TODO: filter by name or skill (case-insensitive) and sort by score desc\n  return [];\n}\n\nexport function debounce<T extends (...args: unknown[]) => void>(\n  fn: T,\n  delayMs: number\n) {\n  // TODO: implement debounce with clearTimeout\n  return (...args: Parameters<T>) => {\n    fn(...args);\n  };\n}\n`,
      };
    }
    return {
      title: "Create an Express/React API Response Normalizer & Pagination Helper",
      prompt:
        "Implement a function `paginateItems(items, page, limit)` that returns `{ data, page, limit, total, totalPages, hasNext, hasPrev }` safely handling invalid page/limit inputs. Then write `groupByCategory(candidates)` returning an object mapping each category name to its candidates sorted by score descending.",
      language: "javascript",
      fileName: "solution.js",
      difficulty: "medium",
      expectedPoints: [
        "Boundary validation for page and limit",
        "Correct slice start/end indices and totalPages calculation",
        "Grouping logic using reduce or Map without mutating inputs",
        "Sorting each group by score descending",
      ],
      starterCode: `function paginateItems(items, page = 1, limit = 5) {\n  // TODO: validate page/limit and return paginated result object\n}\n\nfunction groupByCategory(candidates) {\n  // TODO: group by candidate.category and sort each group by score desc\n}\n\nmodule.exports = { paginateItems, groupByCategory };\n`,
    };
  }

  if (lang === "python") {
    return {
      title: "Analyze & Rank Candidate Scores",
      prompt:
        "Write a Python function `summarize_scores(records)` that accepts a list of dicts `{ 'name': str, 'category': str, 'score': int }`. Return a dict containing the overall average score (rounded to 2 decimals), the top scorer's name, and per-category pass counts (score >= 60). Handle an empty list gracefully.",
      language: "python",
      fileName: "solution.py",
      difficulty: "medium",
      expectedPoints: [
        "Empty input edge-case guard",
        "Accurate average calculation rounded to 2 decimals",
        "Correct top-scorer selection",
        "Per-category pass count aggregation",
      ],
      starterCode: `def summarize_scores(records: list[dict]) -> dict:\n    \"\"\"\n    records example:\n    [{\"name\": \"Aarav\", \"category\": \"Python\", \"score\": 82}]\n    \"\"\"\n    # TODO: implement summary logic\n    pass\n`,
    };
  }

  if (lang === "java") {
    return {
      title: "Find First Non-Repeating Character & Group Frequencies",
      prompt:
        "In Java, implement `firstUniqueChar(String input)` returning the index of the first non-repeating character (or -1 if none exists), ignoring case. Keep time complexity O(n) using a LinkedHashMap or frequency array.",
      language: "java",
      fileName: "Solution.java",
      difficulty: "medium",
      expectedPoints: [
        "Null/empty string check",
        "Case-insensitive frequency counting in O(n)",
        "Preserves original character order",
        "Returns -1 when all characters repeat",
      ],
      starterCode: `import java.util.*;\n\npublic class Solution {\n    public static int firstUniqueChar(String input) {\n        // TODO: return index of first non-repeating character or -1\n        return -1;\n    }\n\n    public static void main(String[] args) {\n        System.out.println(firstUniqueChar(\"HireStream\"));\n    }\n}\n`,
    };
  }

  if (lang === "sql") {
    return {
      title: "Query Top Scoring Candidates Per Category",
      prompt:
        "Given table `candidates(id, full_name, category, score, status, created_at)`, write two SQL queries:\n1. Find each category's average score and total candidates where status != 'rejected', ordered by average score descending.\n2. Return the top 3 scoring candidates across the company with their rank.",
      language: "sql",
      fileName: "queries.sql",
      difficulty: "medium",
      expectedPoints: [
        "Correct WHERE filter excluding rejected status",
        "Proper GROUP BY and ORDER BY with AVG/COUNT aggregates",
        "Window function RANK()/DENSE_RANK() or LIMIT 3 ordering",
        "Clean readable SQL aliases",
      ],
      starterCode: `-- Table: candidates(id, full_name, category, score, status, created_at)\n\n-- Query 1: Category average score & count (excluding rejected)\n\n\n-- Query 2: Top 3 scoring candidates with rank\n\n`,
    };
  }

  if (lang === "html") {
    return {
      title: "Build a Responsive Candidate Status Card",
      prompt:
        "Create a clean, accessible HTML + CSS card component displaying a candidate's name, role, match score progress bar (e.g., 85%), and two action buttons (Select and Reject). Use Flexbox/Grid and ensure good contrast and hover states.",
      language: "html",
      fileName: "card.html",
      difficulty: "easy",
      expectedPoints: [
        "Semantic HTML structure and accessible button labels",
        "Flexbox or CSS Grid responsive layout",
        "Visual progress bar for score",
        "Clear hover/focus states and readable contrast",
      ],
      starterCode: `<!-- Responsive Candidate Card -->\n<article class="candidate-card">\n  <!-- TODO: add candidate name, role, score bar, and Select/Reject buttons -->\n</article>\n\n<style>\n  .candidate-card {\n    max-width: 360px;\n    padding: 20px;\n    border-radius: 16px;\n    font-family: system-ui, sans-serif;\n  }\n</style>\n`,
    };
  }

  return {
    title: "Implement Deduplication & Frequency Counter",
    prompt:
      "Write a JavaScript function `analyzeSkills(list)` that takes an array of skill strings (which may contain duplicates and mixed casing). Return `{ uniqueSkills, counts, topSkill }` where `uniqueSkills` is normalized to lowercase without duplicates, `counts` tracks occurrences, and `topSkill` is the most frequent skill.",
    language: "javascript",
    fileName: "solution.js",
    difficulty: "easy",
    expectedPoints: [
      "Handles empty/invalid input safely",
      "Case-insensitive normalization and trimming",
      "Accurate frequency count map",
      "Identifies topSkill properly",
    ],
    starterCode: `function analyzeSkills(list) {\n  // TODO: normalize, deduplicate, count frequencies, and find topSkill\n}\n\n// Example:\n// analyzeSkills(['React', 'Node', 'react', 'MongoDB', 'REACT'])\n`,
  };
}
