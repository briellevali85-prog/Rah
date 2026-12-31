const tokenKeys = {
  customer: "rihla_customer_token",
  operations: "rihla_operations_token",
};

let refreshPromise = null;
const inMemoryTokens = { customer: "", operations: "" };

// Access tokens remain JavaScript-memory only; the rotating refresh token is HttpOnly.
export const getAuthToken = (scope) => inMemoryTokens[scope] || "";
export const setAuthToken = (scope, token) => {
  inMemoryTokens[scope] = token || "";
  sessionStorage.removeItem(tokenKeys[scope]);
};
export const clearAuthToken = (scope) => {
  inMemoryTokens[scope] = "";
  sessionStorage.removeItem(tokenKeys[scope]);
};

export async function refreshAuth(scope) {
  if (!refreshPromise) {
    refreshPromise = fetch(`/api/auth/refresh?scope=${encodeURIComponent(scope)}`, {
      method: "POST",
      credentials: "include",
    })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.token) {
          clearAuthToken(scope);
          const error = new Error(data.message || "Session expired.");
          error.code = data.code || "SESSION_EXPIRED";
          throw error;
        }
        setAuthToken(scope, data.token);
        return data.token;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function authFetch(url, options = {}, scope = "customer") {
  const attempt = async (token, retry = false) => fetch(url, {
    ...options,
    credentials: "include",
    headers: {
      ...(options.body && !(options.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  }).then(async (response) => {
    if (response.status !== 401 || retry) return response;
    const nextToken = await refreshAuth(scope);
    return attempt(nextToken, true);
  });
  return attempt(getAuthToken(scope));
}

export async function logoutAuth(scope) {
  const token = getAuthToken(scope);
  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  } finally {
    clearAuthToken(scope);
  }
}
