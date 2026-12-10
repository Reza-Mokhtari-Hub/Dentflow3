export class ApiError extends Error {
  status: number;
  data?: unknown;
  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

export async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit & { token?: string | null } = {}
): Promise<T> {
  const { token, headers: customHeaders, ...rest } = options;
  const headers = new Headers(customHeaders || {});

  if (!headers.has("Content-Type") && rest.body && typeof rest.body === "string") {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(url, {
    credentials: "include",
    ...rest,
    headers,
  });

  const contentType = res.headers.get("content-type") || "";
  let parsed: any = null;
  if (contentType.includes("application/json")) {
    parsed = await res.json();
  } else {
    const text = await res.text();
    parsed = text ? { message: text } : null;
  }

  if (!res.ok) {
    const message =
      (parsed && (parsed.error || parsed.message)) ||
      `خطا در ارتباط با سرور (کد ${res.status})`;
    throw new ApiError(message, res.status, parsed);
  }

  return parsed as T;
}
