export type SectionState = "EMPTY" | "COLLECTING" | "DRAFTED" | "REFINED" | "FINAL";

export type InterviewAction = "ask_question" | "update_resume" | "warning";

export type ProjectEntry = {
  id: string;
  name: string;
  problem: string;
  solution: string;
  tech_stack: string[];
  impact_metrics: string[];
  role: string;
  bullets: string[];
};

export type ExperienceEntry = {
  id: string;
  company: string;
  title: string;
  start_date: string;
  end_date: string;
  location: string;
  bullets: string[];
};

export type EducationEntry = {
  id: string;
  institution: string;
  degree: string;
  field: string;
  start_date: string;
  end_date: string;
  details: string[];
};

export type CertificationEntry = {
  id: string;
  name: string;
  issuer: string;
  year: string;
};

export type InvolvementEntry = {
  id: string;
  role: string;
  organization: string;
  bullets: string[];
};

export type ContactInfo = {
  full_name: string;
  email: string;
  linkedin: string;
  github: string;
  location: string;
};

export type ResumeMetadata = {
  target_role?: string | null;
  years_experience?: number | null;
  location?: string | null;
  phone?: string | null;
  email?: string | null;
  extras?: Record<string, unknown>;
  [key: string]: unknown;
};

export type ResumeDocument = {
  contact: ContactInfo;
  summary: string;
  experience: ExperienceEntry[];
  projects: ProjectEntry[];
  education: EducationEntry[];
  certifications: CertificationEntry[];
  involvement: InvolvementEntry[];
  skills: string[];
  metadata: ResumeMetadata;
};

export type ResumeSectionState = {
  contact: SectionState;
  summary: SectionState;
  experience: SectionState;
  projects: SectionState;
  education: SectionState;
  certifications: SectionState;
  involvement: SectionState;
  skills: SectionState;
};

export type ChatMessageResponse = {
  action: InterviewAction;
  question: string;
  updates: Record<string, unknown>;
  analysis: {
    impact_score: number;
    clarity_score: number;
    missing_fields: string[];
    warnings: string[];
  };
  section_state: ResumeSectionState;
  resume: ResumeDocument;
  version_number: number;
  updated_section: string | null;
  request_id: string;
};

export type ResumeResponse = {
  resume_id: string;
  version_number: number;
  updated_at: string;
  resume: ResumeDocument;
  section_state: ResumeSectionState;
};

export type ScoreResponse = {
  resume_id: string;
  overall: {
    impact: number;
    clarity: number;
    ats: number;
    seniority: number;
  };
  section_scores: Record<
    string,
    {
      impact: number;
      clarity: number;
      ats: number;
      seniority: number;
    }
  >;
};

export type ChatItem = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
};

export type ChatHistoryResponse = {
  resume_id: string;
  messages: Array<{
    role: "user" | "assistant" | "system";
    content: string;
    section: string | null;
    created_at: string;
  }>;
};

export type UserProfile = {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  headline: string | null;
  location: string | null;
  years_experience: number | null;
  target_role: string | null;
  created_at: string | null;
  updated_at: string | null;
};

export type ResumeSession = {
  resume_id: string;
  title: string;
  target_role: string | null;
  version_number: number;
  updated_at: string | null;
  created_at: string | null;
  section_state: ResumeSectionState;
  completion_percent: number;
};

export type ResumeSessionsResponse = {
  sessions: ResumeSession[];
};
