/**
 * Static subject catalog. Kept in code (not the DB) so there is no seed step
 * and reads are free. Subjects map cleanly onto the "Subject_Module" concept in
 * the requirements; new subjects can be added here and shipped via CI.
 */
export type SubjectCategory = "language" | "math" | "science" | "computers" | "other";

export type Subject = {
  id: string;
  name: string;
  category: SubjectCategory;
  locale: string;
};

export const SUBJECTS: Subject[] = [
  { id: "kannada", name: "Kannada", category: "language", locale: "kn" },
  { id: "hindi", name: "Hindi", category: "language", locale: "hi" },
  { id: "english", name: "English", category: "language", locale: "en" },
  { id: "maths", name: "Maths", category: "math", locale: "en" },
  { id: "science", name: "Science", category: "science", locale: "en" },
  { id: "computers", name: "Computers", category: "computers", locale: "en" },
];

const byId = new Map(SUBJECTS.map((s) => [s.id, s]));

export const getSubject = (id: string): Subject | undefined => byId.get(id);
