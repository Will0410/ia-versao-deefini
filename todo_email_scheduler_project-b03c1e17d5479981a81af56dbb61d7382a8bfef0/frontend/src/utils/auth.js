// src/utils/auth.js

const TOKEN_KEY = "token";
const USER_KEY = "user";

export function saveAuth({ token, user }) {
  if (token) localStorage.setItem(TOKEN_KEY, String(token));
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function getToken() {
  const t = localStorage.getItem(TOKEN_KEY);
  return t && t.trim() ? t : null;
}

export function getUser() {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw);
    // opcional: valida formato mínimo
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch {
    // se estiver corrompido, limpa pra não travar o app
    localStorage.removeItem(USER_KEY);
    return null;
  }
}

export function hasAuth() {
  // Fonte de verdade: token
  return !!getToken();
}

export function clearAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}
