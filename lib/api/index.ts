import { apiRequest } from "./client";
import type {
  Chapter,
  ChapterDetail,
  Enrollment,
  Page,
  QaEntry,
  Subject,
  UploadUrl,
} from "./types";

export * from "./types";
export { ApiError } from "./client";

export const api = {
  // Catalog
  listSubjects: () => apiRequest<Subject[]>("/subjects"),

  // Enrollments + progress
  listEnrollments: () => apiRequest<Enrollment[]>("/enrollments"),
  enroll: (subjectId: string) =>
    apiRequest<Enrollment>("/enrollments", { method: "POST", body: { subjectId } }),
  unenroll: (subjectId: string) =>
    apiRequest<void>(`/enrollments/${subjectId}`, { method: "DELETE" }),

  // Chapters
  listChapters: (subjectId: string) =>
    apiRequest<Chapter[]>(`/subjects/${subjectId}/chapters`),
  createChapter: (subjectId: string, title: string) =>
    apiRequest<Chapter>(`/subjects/${subjectId}/chapters`, {
      method: "POST",
      body: { title },
    }),
  getChapter: (chapterId: string) => apiRequest<ChapterDetail>(`/chapters/${chapterId}`),

  // Pages / OCR
  requestUploadUrl: (chapterId: string, contentType: string) =>
    apiRequest<UploadUrl>(`/chapters/${chapterId}/pages/upload-url`, {
      method: "POST",
      body: { contentType },
    }),
  ingestPage: (chapterId: string, pageId: string, imageKey: string) =>
    apiRequest<Page>(`/chapters/${chapterId}/pages`, {
      method: "POST",
      body: { pageId, imageKey },
    }),

  // Q&A
  listQa: (chapterId: string) => apiRequest<QaEntry[]>(`/chapters/${chapterId}/qa`),
  askQuestion: (chapterId: string, question: string) =>
    apiRequest<QaEntry>(`/chapters/${chapterId}/qa`, {
      method: "POST",
      body: { question },
    }),
};
