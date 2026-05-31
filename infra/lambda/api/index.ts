import { randomUUID } from "node:crypto";

import type { APIGatewayProxyEventV2WithJWTAuthorizer, APIGatewayProxyResultV2 } from "aws-lambda";

import { SUBJECTS, getSubject } from "./catalog";
import * as db from "./db";
import { HttpError, created, errorResponse, noContent, ok } from "./http";
import { answerQuestion, ocrImage } from "./openai";
import { presignDownload, presignUpload } from "./s3";

export async function handler(
  event: APIGatewayProxyEventV2WithJWTAuthorizer,
): Promise<APIGatewayProxyResultV2> {
  try {
    const uid = event.requestContext.authorizer?.jwt?.claims?.sub as string | undefined;
    if (!uid) throw new HttpError(401, "Unauthorized");

    const method = event.requestContext.http.method;
    const segments = (event.rawPath || "/").split("/").filter(Boolean);
    const body = event.body ? JSON.parse(event.body) : {};

    return await route(method, segments, body, uid);
  } catch (e) {
    return errorResponse(e);
  }
}

async function route(
  method: string,
  seg: string[],
  body: Record<string, unknown>,
  uid: string,
): Promise<APIGatewayProxyResultV2> {
  // GET /subjects
  if (method === "GET" && seg[0] === "subjects" && seg.length === 1) {
    return ok(SUBJECTS);
  }

  // /subjects/{subjectId}/chapters
  if (seg[0] === "subjects" && seg[2] === "chapters" && seg.length === 3) {
    const subjectId = seg[1];
    requireSubject(subjectId);
    if (method === "GET") {
      const chapters = await db.listChapters(uid, subjectId);
      return ok(chapters.map(toChapterDto));
    }
    if (method === "POST") {
      const title = String(body.title ?? "").trim();
      if (!title) throw new HttpError(400, "Chapter title is required");
      const chapter = await db.createChapter(uid, subjectId, title);
      return created(toChapterDto(chapter));
    }
  }

  // /enrollments
  if (seg[0] === "enrollments" && seg.length === 1) {
    if (method === "GET") return ok(await listEnrollmentsDto(uid));
    if (method === "POST") {
      const subjectId = String(body.subjectId ?? "");
      requireSubject(subjectId);
      await db.enroll(uid, subjectId);
      const [progress] = await Promise.all([db.getProgress(uid, subjectId)]);
      return created({
        subjectId,
        subject: getSubject(subjectId),
        progress,
        createdAt: new Date().toISOString(),
      });
    }
  }

  // DELETE /enrollments/{subjectId}
  if (method === "DELETE" && seg[0] === "enrollments" && seg.length === 2) {
    await db.unenroll(uid, seg[1]);
    return noContent();
  }

  // /chapters/{chapterId}...
  if (seg[0] === "chapters" && seg.length >= 2) {
    const chapterId = seg[1];
    const chapter = await db.getOwnedChapter(uid, chapterId);
    if (!chapter) throw new HttpError(404, "Chapter not found");

    // GET /chapters/{chapterId}
    if (method === "GET" && seg.length === 2) {
      const pages = await db.listPages(chapterId);
      return ok({ ...toChapterDto(chapter), pages });
    }

    // POST /chapters/{chapterId}/pages/upload-url
    if (method === "POST" && seg[2] === "pages" && seg[3] === "upload-url" && seg.length === 4) {
      const contentType = String(body.contentType ?? "image/jpeg");
      const pageId = randomUUID();
      const imageKey = `${uid}/${chapterId}/${pageId}.jpg`;
      const uploadUrl = await presignUpload(imageKey, contentType);
      return ok({ pageId, imageKey, uploadUrl });
    }

    // POST /chapters/{chapterId}/pages  (run OCR, cache result)
    if (method === "POST" && seg[2] === "pages" && seg.length === 3) {
      const pageId = String(body.pageId ?? "");
      const imageKey = String(body.imageKey ?? "");
      if (!pageId || !imageKey) throw new HttpError(400, "pageId and imageKey are required");
      if (!imageKey.startsWith(`${uid}/`)) throw new HttpError(403, "Forbidden image key");

      const existing = await db.listPages(chapterId);
      const position = existing.length;
      let page: db.PageItem;
      try {
        const downloadUrl = await presignDownload(imageKey);
        const text = await ocrImage(downloadUrl);
        page = {
          pageId,
          imageKey,
          ocrText: text || null,
          status: text ? "done" : "error",
          position,
        };
      } catch (e) {
        console.error("OCR failed:", e);
        page = { pageId, imageKey, ocrText: null, status: "error", position };
      }
      await db.savePage(chapterId, page);
      if (page.status === "done") await db.bumpProgress(uid, chapter.subjectId, "pagesIngested", 1);
      return created(page);
    }

    // /chapters/{chapterId}/qa
    if (seg[2] === "qa" && seg.length === 3) {
      if (method === "GET") return ok(await db.listQa(chapterId));
      if (method === "POST") {
        const question = String(body.question ?? "").trim();
        if (!question) throw new HttpError(400, "Question is required");
        const pages = await db.listPages(chapterId);
        const chapterText = pages
          .filter((p) => p.status === "done" && p.ocrText)
          .map((p) => p.ocrText)
          .join("\n\n");
        if (!chapterText) {
          throw new HttpError(400, "Add at least one page before asking questions");
        }
        const answer = await answerQuestion(chapterText, question);
        const entry = await db.saveQa(chapterId, question, answer);
        await db.bumpProgress(uid, chapter.subjectId, "questionsAsked", 1);
        return created(entry);
      }
    }
  }

  throw new HttpError(404, "Not found");
}

// ---- helpers --------------------------------------------------------------
function requireSubject(subjectId: string) {
  if (!getSubject(subjectId)) throw new HttpError(404, "Unknown subject");
}

function toChapterDto(c: db.ChapterItem) {
  return {
    chapterId: c.chapterId,
    subjectId: c.subjectId,
    title: c.title,
    position: c.position,
    createdAt: c.createdAt,
  };
}

async function listEnrollmentsDto(uid: string) {
  const enrollments = await db.listEnrollments(uid);
  return Promise.all(
    enrollments
      .filter((e) => getSubject(e.subjectId))
      .map(async (e) => ({
        subjectId: e.subjectId,
        subject: getSubject(e.subjectId),
        progress: await db.getProgress(uid, e.subjectId),
        createdAt: e.createdAt,
      })),
  );
}
