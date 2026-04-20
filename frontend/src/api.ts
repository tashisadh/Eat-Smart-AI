import AsyncStorage from '@react-native-async-storage/async-storage';

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;
const TOKEN_KEY = 'eat_smart_token';

export async function setToken(t: string) {
  await AsyncStorage.setItem(TOKEN_KEY, t);
}

export async function getToken(): Promise<string | null> {
  return AsyncStorage.getItem(TOKEN_KEY);
}

export async function clearToken() {
  await AsyncStorage.removeItem(TOKEN_KEY);
}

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
    try {
      const j = await res.json();
      msg = j.detail || JSON.stringify(j);
    } catch {}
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

  mealPlan: () => request<any>('/meals/plan'),
  suggest: (meal_type?: string) => request<any>(`/meals/suggest${meal_type ? `?meal_type=${meal_type}` : ''}`),

  trackerToday: () => request<any>('/tracker/today'),
  setMeal: (meal_type: string, done: boolean) =>
    request<any>('/tracker/meal', { method: 'POST', body: JSON.stringify({ meal_type, done }) }),
  setWater: (glasses: number) =>
    request<any>('/tracker/water', { method: 'POST', body: JSON.stringify({ glasses }) }),
  setJunk: (had_junk: boolean) =>
    request<any>('/tracker/junk', { method: 'POST', body: JSON.stringify({ had_junk }) }),

  insights: () => request<any>('/insights/weekly'),
  nudge: () => request<any>('/nudge'),
};
