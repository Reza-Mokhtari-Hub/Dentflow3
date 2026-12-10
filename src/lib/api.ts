import type { ApiError, ApiSuccess } from "../types";

export class ApiClientError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    },
    ...init
  });

  let payload: ApiSuccess<T> | ApiError | null = null;
  try {
    payload = (await res.json()) as ApiSuccess<T> | ApiError;
  } catch {
    payload = null;
  }

  if (!res.ok) {
    const errorCode = payload && "error" in payload ? payload.error.code : "REQUEST_FAILED";
    const errorMsg =
      payload && "error" in payload ? payload.error.message : "خطا در برقراری ارتباط با سرور.";
    throw new ApiClientError(res.status, errorCode, errorMsg);
  }

  if (!payload || !("data" in payload)) {
    throw new ApiClientError(res.status, "INVALID_RESPONSE", "پاسخ نامعتبر از سرور دریافت شد.");
  }

  return payload.data;
}

export function apiGet<T>(url: string): Promise<T> {
  return request<T>(url, { method: "GET" });
}

export function apiPost<T>(url: string, body?: unknown): Promise<T> {
  return request<T>(url, {
    method: "POST",
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}

export function apiPut<T>(url: string, body?: unknown): Promise<T> {
  return request<T>(url, {
    method: "PUT",
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}

export function apiPatch<T>(url: string, body?: unknown): Promise<T> {
  return request<T>(url, {
    method: "PATCH",
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}

export function apiDelete<T>(url: string): Promise<T> {
  return request<T>(url, { method: "DELETE" });
}
