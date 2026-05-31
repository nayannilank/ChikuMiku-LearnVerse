export type SubjectCategory = "language" | "math" | "science" | "computers" | "other";

export type Subject = {
  id: string;
  name: string;
  category: SubjectCategory;
  locale: string;
};

export type Progress = {
  subjectId: string;
  chaptersCount: number;
  pagesIngested: number;
  questionsAsked: number;
  lastActivityAt: string;
};

export type Enrollment = {
  subjectId: string;
  subject: Subject;
  progress: Progress;
  createdAt: string;
};

export type PageStatus = "pending" | "done" | "error";

export type Page = {
  pageId: string;
  imageKey: string;
  ocrText: string | null;
  status: PageStatus;
  position: number;
};

export type Chapter = {
  chapterId: string;
  subjectId: string;
  title: string;
  position: number;
  createdAt: string;
};

export type ChapterDetail = Chapter & {
  pages: Page[];
};

export type QaEntry = {
  question: string;
  answer: string;
  createdAt: string;
};

export type UploadUrl = {
  pageId: string;
  imageKey: string;
  uploadUrl: string;
};
