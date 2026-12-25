import { papers, projects } from "@/data";
import { projectText, type SectionId } from "./serialize";

export interface PageContext {
  label: string;
  detail?: string;
  section?: SectionId;
}

const PAGES: Record<string, string> = {
  "/": "the home page: who Anthony is, his selected work and what he's doing now",
  "/experience": "the Experience page: his jobs, volunteering and leadership roles",
  "/projects": "the Projects page: all his projects",
  "/journey": "the Journey page: a globe of the places he's lived, studied, worked and travelled",
  "/interests": "the Interests page",
  "/interests/ai": "the AI interests page: the papers, books and podcasts he follows",
  "/interests/food": "the Food interests page",
  "/interests/active": "the Staying active interests page",
  "/interests/active/badminton": "the Badminton page: his rackets as 3D models, with their specs",
  "/resume": "his resume",
};

export function pageContext(path: string | null): PageContext | null {
  if (!path) return null;
  const clean = path.replace(/\/+$/, "") || "/";
  if (Object.hasOwn(PAGES, clean)) return { label: PAGES[clean] };

  const [, projectId] = /^\/projects\/([^/]+)$/.exec(clean) ?? [];
  const project = projects.find((p) => p.id === projectId && p.architecture);
  if (project) {
    return { label: `the page about his project ${project.title}`, detail: projectText(project), section: "projects" };
  }

  const [, paperId] = /^\/interests\/ai\/papers\/([^/]+)$/.exec(clean) ?? [];
  const paper = papers.find((p) => p.id === paperId && p.summary && !p.draft);
  if (paper?.summary) {
    const { overview, problem, approach, findings, limitations = [] } = paper.summary;
    return {
      label: `a summary of the paper "${paper.title}", which Anthony read but didn't write`,
      detail: [
        `### Paper: ${paper.title} (${paper.authors}, ${paper.year})`,
        overview,
        `Problem: ${problem}`,
        `Approach: ${approach.join(" ")}`,
        `Findings: ${findings.join(" ")}`,
        limitations.length > 0 && `Limitations: ${limitations.join(" ")}`,
      ]
        .filter(Boolean)
        .join("\n"),
    };
  }
  return null;
}
