import AsyncStorage from '@react-native-async-storage/async-storage';

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;
const TOKEN_KEY = 'eat_smart_token';

export async function setToken(t: string) { await AsyncStorage.setItem(TOKEN_KEY, t); }
export async function getToken(): Promise<string | null> { return AsyncStorage.getItem(TOKEN_KEY); }
export async function clearToken() { await AsyncStorage.removeItem(TOKEN_KEY); }

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = await getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE}/api${path}`, { ...options, headers });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try { const j = await res.json(); msg = j.detail || JSON.stringify(j); } catch {}
    throw new Error(msg);
  }
  return res.json();
}

export const api = {
  register: (email: string, password: string, name: string) =>
    request<any>('/auth/register', { method: 'POST', body: JSON.stringify({ email, password, name }) }),
  login: (email: string, password: string) =>
    request<any>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  me: () => request<any>('/auth/me'),
  updatePrefs: (prefs: any) => request<any>('/user/preferences', { method: 'PUT', body: JSON.stringify(prefs) }),

  lookupFood: (query: string) => request<any>('/food/lookup', { method: 'POST', body: JSON.stringify({ query }) }),
  barcodeFood: (barcode: string) => request<any>('/food/barcode', { method: 'POST', body: JSON.stringify({ barcode }) }),
  compare: (food_a: string, food_b: string) =>
    request<any>('/food/compare', { method: 'POST', body: JSON.stringify({ food_a, food_b }) }),
  logChoice: (chosen: any, rejected: any) =>
    request<any>('/choice/log', { method: 'POST', body: JSON.stringify({ chosen, rejected }) }),

  journalAdd: (query: string, meal_type: string) =>
    request<any>('/journal', { method: 'POST', body: JSON.stringify({ query, meal_type }) }),
  journalAddDirect: (food: any, meal_type: string) =>
    request<any>('/journal/direct', { method: 'POST', body: JSON.stringify({ food, meal_type }) }),
  journalList: (date?: string) => request<any>(`/journal${date ? `?date=${date}` : ''}`),
  journalDelete: (id: string) => request<any>(`/journal/${id}`, { method: 'DELETE' }),

  insights: () => request<any>('/insights/weekly'),
};
