export interface Social {
  label: string;
  href: string;
}

export interface Award {
  id: string;
  title: string;
  issuer: string;
  date: string;
  description: string;
}

export interface Profile {
  name: string;
  role: string;
  location: string;
  email: string;
  githubUser: string;
  summary: string[];
  education: {
    school: string;
    degree: string;
    period: string;
    gpa: string;
    coursework: string[];
    awards: Award[];
  };
  socials: Social[];
  availability?: string;
  selectedWork: SelectedWork[];
  now: {
    updated: string;
    items: string[];
  };
}

export interface SelectedWork {
  title: string;
  context: string;
  outcome: string;
  href: string;
}

export interface Experience {
  id: string;
  title: string;
  company: string;
  location: string;
  period: string;
  highlights: string[];
  details?: ExperienceDetail[];
  subroles?: Experience[];
}

export interface ExperienceDetail {
  title: string;
  story: string[];
}

export type ProjectStatus = "shipped" | "in-progress" | "early" | "school";

export type ProjectTag =
  | "AI"
  | "RAG"
  | "Backend"
  | "Frontend"
  | "Data"
  | "Mobile"
  | "Computer Vision"
  | "Client work"
  | "Hackathon"
  | "Capstone";

export interface Project {
  id: string;
  title: string;
  tagline: string;
  description: string;
  status: ProjectStatus;
  tags: ProjectTag[];
  period?: string;
  technologies: string[];
  github?: string;
  live?: string;
  image?: Photo;
  video?: Video;
  story?: string[];
  architecture?: Architecture;
  decisions?: Decision[];
}

export interface Architecture {
  title?: string;
  summary?: string;
  assistant?: boolean;
  steps: ArchitectureStep[];
}

export interface Decision {
  id: string;
  title: string;
  date: string;
  status: "accepted" | "superseded";
  context: string;
  decision: string;
  consequences: string;
  alternatives?: string[];
}

export interface ArchitectureStep {
  id: string;
  label: string;
  detail?: string;
  why: string;
  instead?: string;
}

export interface SkillGroup {
  label: string;
  items: string[];
}

export type JourneyKind = "life" | "education" | "work" | "project" | "travel" | "volunteering";

export interface JourneyStop {
  id: string;
  date: string;
  place: string;
  lat: number;
  lng: number;
  kind: JourneyKind;
  title: string;
  description?: string;
  links?: Social[];
  logo?: Photo;
  photos?: Photo[];
  embed?: { src: string; title: string };
  remote?: boolean;
  now?: boolean;
  draft?: string;
}

export interface Photo {
  src: string;
  alt: string;
  width?: number;
  height?: number;
}

export interface Video {
  src: string;
  label: string;
}

export interface Paper {
  id: string;
  title: string;
  authors: string;
  year: number;
  venue?: string;
  url: string;
  takeaway?: string;
  tags: string[];
  summary?: PaperSummary;
  draft?: string;
}

export interface PaperSummary {
  overview: string;
  problem: string;
  approach: string[];
  findings: string[];
  stats?: { label: string; value: string }[];
  limitations?: string[];
}

export interface Book {
  id: string;
  title: string;
  authors: string;
  year: number;
  publisher?: string;
  url: string;
  takeaway?: string;
  tags: string[];
  draft?: string;
}

export interface Podcast {
  id: string;
  show: string;
  episode?: string;
  guest?: string;
  date?: string;
  url: string;
  embed?: "audio" | "video";
  about?: string;
  takeaway?: string;
  tags: string[];
  draft?: string;
}

export interface Dish {
  id: string;
  name: string;
  note?: string;
  cuisine?: string;
  photo?: Photo;
  draft?: string;
}

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  order: string;
  mapsUrl?: string;
  draft?: string;
}

export interface Activity {
  id: string;
  title: string;
  description: string;
  facts: string[];
  prs?: { label: string; value: string }[];
  photo?: Photo;
  href?: string;
  draft?: string;
}

export type RacketMesh = "frame" | "grommets" | "strings" | "shaft" | "cone" | "grip" | "cap";

export interface RacketPart {
  id: "frame" | "strings" | "shaft" | "cone" | "grip";
  name: string;
  meshes: RacketMesh[];
  material: string;
  role: string;
}

export interface RacketDimension {
  label: string;
  value: string;
  from: [number, number];
  to: [number, number];
}

export interface Racket {
  id: string;
  name: string;
  tagline: string;
  poster: Photo;
  surfaceMaps: boolean;
  specs: { label: string; value: string }[];
  parts: RacketPart[];
  dimensions: RacketDimension[];
  goodFor: string[];
  notFor: string[];
  modelNote: string;
  sources: Social[];
}

export interface AssistantFact {
  id: string;
  question: string;
  answer: string;
  draft?: string;
}

export interface Assistant {
  greeting: string;
  starters: string[];
  pageStarters: Record<string, string[]>;
  privacyNote: string;
  voice: string[];
  offLimits: string[];
  facts: AssistantFact[];
}
