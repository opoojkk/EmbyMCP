export type EmbyConfig = {
  baseUrl: string;
  apiKey?: string;
  username?: string;
  password?: string;
};

export type EmbyQueryValue = string | number | boolean | undefined | null;
export type EmbyRequestOptions = {
  auth?: boolean;
};

type AuthenticateByNameResponse = {
  AccessToken: string;
};

export class EmbyApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly responseText: string,
  ) {
    super(message);
    this.name = "EmbyApiError";
  }
}

export class EmbyClient {
  private readonly baseUrl: string;
  private readonly apiKey?: string;
  private readonly username?: string;
  private readonly password?: string;
  private accessToken?: string;

  constructor(config: EmbyConfig) {
    this.baseUrl = normalizeBaseUrl(config.baseUrl);
    this.apiKey = config.apiKey;
    this.username = config.username;
    this.password = config.password;
  }

  async get<T>(
    path: string,
    query: Record<string, EmbyQueryValue> = {},
    options: EmbyRequestOptions = {},
  ): Promise<T> {
    return this.request<T>("GET", path, query, undefined, options);
  }

  async post<T>(
    path: string,
    query: Record<string, EmbyQueryValue> = {},
    body?: unknown,
    options: EmbyRequestOptions = {},
  ): Promise<T> {
    return this.request<T>("POST", path, query, body, options);
  }

  async delete<T>(
    path: string,
    query: Record<string, EmbyQueryValue> = {},
    options: EmbyRequestOptions = {},
  ): Promise<T> {
    return this.request<T>("DELETE", path, query, undefined, options);
  }

  private async request<T>(
    method: "GET" | "POST" | "DELETE",
    path: string,
    query: Record<string, EmbyQueryValue>,
    body: unknown,
    options: EmbyRequestOptions,
  ): Promise<T> {
    const url = this.buildUrl(path, query);
    const headers = await this.buildHeaders(options.auth ?? true);
    const response = await fetch(url, {
      method,
      headers: body === undefined ? headers : { ...headers, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    if (!response.ok) {
      const responseText = await response.text();
      throw new EmbyApiError(
        `Emby API request failed: ${method} ${path} returned ${response.status}`,
        response.status,
        responseText,
      );
    }

    const responseText = await response.text();
    if (!responseText) {
      return { ok: true } as T;
    }

    return JSON.parse(responseText) as T;
  }

  private async authenticateByName(): Promise<string> {
    if (!this.username || !this.password) {
      throw new Error("Set EMBY_API_KEY or both EMBY_USERNAME and EMBY_PASSWORD for authenticated Emby API calls.");
    }

    const response = await fetch(this.buildUrl("/Users/AuthenticateByName", {}), {
      method: "POST",
      headers: {
        ...this.authorizationHeader(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        Username: this.username,
        Pw: this.password,
      }),
    });

    if (!response.ok) {
      const responseText = await response.text();
      throw new EmbyApiError(
        `Emby API authentication failed: POST /Users/AuthenticateByName returned ${response.status}`,
        response.status,
        responseText,
      );
    }

    const body = (await response.json()) as AuthenticateByNameResponse;
    this.accessToken = body.AccessToken;
    return body.AccessToken;
  }

  private async buildHeaders(auth: boolean): Promise<Record<string, string> | undefined> {
    if (!auth) {
      return undefined;
    }

    const token = this.apiKey ?? this.accessToken ?? (await this.authenticateByName());
    return {
      "X-Emby-Token": token,
    };
  }

  private authorizationHeader(): Record<string, string> {
    return {
      "X-Emby-Authorization":
        'MediaBrowser Client="Emby MCP", Device="MCP Client", DeviceId="emby-mcp", Version="0.1.0"',
    };
  }

  private buildUrl(path: string, query: Record<string, EmbyQueryValue>): URL {
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    const url = new URL(`${this.baseUrl}${normalizedPath}`);

    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    }

    return url;
  }
}

export function loadConfigFromEnv(): EmbyConfig {
  return {
    baseUrl: process.env.EMBY_URL ?? "http://192.168.2.231:8096",
    apiKey: process.env.EMBY_API_KEY,
    username: process.env.EMBY_USERNAME,
    password: process.env.EMBY_PASSWORD,
  };
}

function normalizeBaseUrl(value: string): string {
  const withProtocol = /^https?:\/\//i.test(value) ? value : `http://${value}`;
  return withProtocol.replace(/\/+$/, "");
}
