import { randomUUID } from "node:crypto";

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";

const TABLE = process.env.TABLE_NAME!;
const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));

// ---- Key helpers (single-table design) ----------------------------------
const userPk = (uid: string) => `USER#${uid}`;
const enrollSk = (subjectId: string) => `ENROLL#${subjectId}`;
const progressSk = (subjectId: string) => `PROGRESS#${subjectId}`;
const chapterSk = (subjectId: string, chapterId: string) => `CHAP#${subjectId}#${chapterId}`;
const chapterPk = (chapterId: string) => `CHAP#${chapterId}`;
const pad = (n: number) => String(n).padStart(6, "0");

// ---- Types ----------------------------------------------------------------
export type ProgressItem = {
  subjectId: string;
  chaptersCount: number;
  pagesIngested: number;
  questionsAsked: number;
  lastActivityAt: string;
};

export type ChapterItem = {
  chapterId: string;
  subjectId: string;
  uid: string;
  title: string;
  position: number;
  createdAt: string;
};

export type PageItem = {
  pageId: string;
  imageKey: string;
  ocrText: string | null;
  status: "pending" | "done" | "error";
  position: number;
};

// ---- Enrollments ----------------------------------------------------------
export async function listEnrollments(uid: string) {
  const res = await doc.send(
    new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
      ExpressionAttributeValues: { ":pk": userPk(uid), ":sk": "ENROLL#" },
    }),
  );
  return (res.Items ?? []).map((i) => ({
    subjectId: i.subjectId as string,
    createdAt: i.createdAt as string,
  }));
}

export async function enroll(uid: string, subjectId: string) {
  const now = new Date().toISOString();
  await doc.send(
    new PutCommand({
      TableName: TABLE,
      Item: { PK: userPk(uid), SK: enrollSk(subjectId), subjectId, createdAt: now },
    }),
  );
  // Seed an empty progress row so the subject tracks independently from day one.
  await doc.send(
    new PutCommand({
      TableName: TABLE,
      Item: {
        PK: userPk(uid),
        SK: progressSk(subjectId),
        subjectId,
        chaptersCount: 0,
        pagesIngested: 0,
        questionsAsked: 0,
        lastActivityAt: now,
      },
      ConditionExpression: "attribute_not_exists(SK)",
    }),
  ).catch(() => undefined);
  return { subjectId, createdAt: now };
}

export async function unenroll(uid: string, subjectId: string) {
  await doc.send(
    new DeleteCommand({ TableName: TABLE, Key: { PK: userPk(uid), SK: enrollSk(subjectId) } }),
  );
  await doc.send(
    new DeleteCommand({ TableName: TABLE, Key: { PK: userPk(uid), SK: progressSk(subjectId) } }),
  );
}

export async function getProgress(uid: string, subjectId: string): Promise<ProgressItem> {
  const res = await doc.send(
    new GetCommand({ TableName: TABLE, Key: { PK: userPk(uid), SK: progressSk(subjectId) } }),
  );
  const i = res.Item;
  return {
    subjectId,
    chaptersCount: (i?.chaptersCount as number) ?? 0,
    pagesIngested: (i?.pagesIngested as number) ?? 0,
    questionsAsked: (i?.questionsAsked as number) ?? 0,
    lastActivityAt: (i?.lastActivityAt as string) ?? new Date(0).toISOString(),
  };
}

type Counter = "chaptersCount" | "pagesIngested" | "questionsAsked";

export async function bumpProgress(uid: string, subjectId: string, counter: Counter, by = 1) {
  await doc.send(
    new UpdateCommand({
      TableName: TABLE,
      Key: { PK: userPk(uid), SK: progressSk(subjectId) },
      UpdateExpression: "SET #c = if_not_exists(#c, :zero) + :by, lastActivityAt = :now, subjectId = :sid",
      ExpressionAttributeNames: { "#c": counter },
      ExpressionAttributeValues: {
        ":by": by,
        ":zero": 0,
        ":now": new Date().toISOString(),
        ":sid": subjectId,
      },
    }),
  );
}

// ---- Chapters -------------------------------------------------------------
export async function listChapters(uid: string, subjectId: string): Promise<ChapterItem[]> {
  const res = await doc.send(
    new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
      ExpressionAttributeValues: { ":pk": userPk(uid), ":sk": `CHAP#${subjectId}#` },
    }),
  );
  return (res.Items ?? []).map(toChapter).sort((a, b) => a.position - b.position);
}

export async function createChapter(uid: string, subjectId: string, title: string) {
  const chapterId = randomUUID();
  const now = new Date().toISOString();
  const existing = await listChapters(uid, subjectId);
  const position = existing.length;
  await doc.send(
    new PutCommand({
      TableName: TABLE,
      Item: {
        PK: userPk(uid),
        SK: chapterSk(subjectId, chapterId),
        GSI1PK: chapterPk(chapterId),
        GSI1SK: "META",
        chapterId,
        subjectId,
        uid,
        title,
        position,
        createdAt: now,
      },
    }),
  );
  await bumpProgress(uid, subjectId, "chaptersCount", 1);
  return { chapterId, subjectId, uid, title, position, createdAt: now } satisfies ChapterItem;
}

/** Look up a chapter by id via GSI1 and verify the caller owns it. */
export async function getOwnedChapter(uid: string, chapterId: string): Promise<ChapterItem | null> {
  const res = await doc.send(
    new QueryCommand({
      TableName: TABLE,
      IndexName: "GSI1",
      KeyConditionExpression: "GSI1PK = :pk AND GSI1SK = :sk",
      ExpressionAttributeValues: { ":pk": chapterPk(chapterId), ":sk": "META" },
    }),
  );
  const item = res.Items?.[0];
  if (!item || item.uid !== uid) return null;
  return toChapter(item);
}

// ---- Pages ----------------------------------------------------------------
export async function listPages(chapterId: string): Promise<PageItem[]> {
  const res = await doc.send(
    new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
      ExpressionAttributeValues: { ":pk": chapterPk(chapterId), ":sk": "PAGE#" },
    }),
  );
  return (res.Items ?? [])
    .map((i) => ({
      pageId: i.pageId as string,
      imageKey: i.imageKey as string,
      ocrText: (i.ocrText as string) ?? null,
      status: i.status as PageItem["status"],
      position: i.position as number,
    }))
    .sort((a, b) => a.position - b.position);
}

export async function savePage(chapterId: string, page: PageItem) {
  await doc.send(
    new PutCommand({
      TableName: TABLE,
      Item: {
        PK: chapterPk(chapterId),
        SK: `PAGE#${pad(page.position)}#${page.pageId}`,
        ...page,
      },
    }),
  );
}

// ---- Q&A ------------------------------------------------------------------
export async function listQa(chapterId: string) {
  const res = await doc.send(
    new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
      ExpressionAttributeValues: { ":pk": chapterPk(chapterId), ":sk": "QA#" },
    }),
  );
  return (res.Items ?? []).map((i) => ({
    question: i.question as string,
    answer: i.answer as string,
    createdAt: i.createdAt as string,
  }));
}

export async function saveQa(chapterId: string, question: string, answer: string) {
  const createdAt = new Date().toISOString();
  await doc.send(
    new PutCommand({
      TableName: TABLE,
      Item: { PK: chapterPk(chapterId), SK: `QA#${createdAt}`, question, answer, createdAt },
    }),
  );
  return { question, answer, createdAt };
}

function toChapter(i: Record<string, unknown>): ChapterItem {
  return {
    chapterId: i.chapterId as string,
    subjectId: i.subjectId as string,
    uid: i.uid as string,
    title: i.title as string,
    position: (i.position as number) ?? 0,
    createdAt: i.createdAt as string,
  };
}
