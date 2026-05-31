import type { APIGatewayProxyResultV2 } from "aws-lambda";

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const baseHeaders = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
};

export const json = (status: number, body: unknown): APIGatewayProxyResultV2 => ({
  statusCode: status,
  headers: baseHeaders,
  body: JSON.stringify(body),
});

export const ok = (body: unknown) => json(200, body);
export const created = (body: unknown) => json(201, body);
export const noContent = (): APIGatewayProxyResultV2 => ({
  statusCode: 204,
  headers: baseHeaders,
  body: "",
});

export const errorResponse = (e: unknown): APIGatewayProxyResultV2 => {
  if (e instanceof HttpError) return json(e.status, { message: e.message });
  console.error("Unhandled error:", e);
  return json(500, { message: "Internal server error" });
};
