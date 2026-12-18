import type { AuthResponse, CreateJobInput, JobDetail, JobSummary } from './types';

const TOKEN_KEY = 'clippilot.token';

let memoryToken: string | null = localStorage.getItem(TOKEN_KEY);

export function getToken(): string | null {
  return memoryToken;
}

export function setToken(token: string | null): void {
  memoryToken = token;
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const response = await fetch(path, { ...init, headers });
  if (response.status === 204) return undefined as T;

  const data = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) {
    const publicAuth = path.startsWith('/api/auth/login') || path.startsWith('/api/auth/register');
    if (response.status === 401 && !publicAuth) {
      setToken(null);
      window.dispatchEvent(new Event('clippilot-unauthorized'));
    }
    throw new ApiError(data.error || 'Request failed.', response.status);
  }
  return data as T;
}

export const api = {
  register: (email: string, password: string) =>
    request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  login: (email: string, password: string) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  me: () => request<{ user: AuthResponse['user'] }>('/api/auth/me'),
  jobs: () => request<{ jobs: JobSummary[] }>('/api/jobs'),
  job: (id: string) => request<JobDetail>(`/api/jobs/${id}`),
  createJob: (input: CreateJobInput) =>
    request<JobSummary>('/api/jobs', { method: 'POST', body: JSON.stringify(input) }),
  uploadJob: (file: File, input: Omit<CreateJobInput, 'url'>, onProgress: (percent: number) => void) =>
    uploadFile(file, input, onProgress),
  deleteJob: (id: string) => request<void>(`/api/jobs/${id}`, { method: 'DELETE' }),
};

function uploadFile(file: File, input: Omit<CreateJobInput, 'url'>, onProgress: (percent: number) => void): Promise<JobSummary> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append('clipCount', String(input.clipCount));
    form.append('minDuration', String(input.minDuration));
    form.append('maxDuration', String(input.maxDuration));
    if (input.startTime) form.append('startTime', input.startTime);
    if (input.endTime) form.append('endTime', input.endTime);
    if (input.preset) form.append('preset', input.preset);
    form.append('file', file, file.name);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/jobs/upload');
    const token = getToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      let data: JobSummary & { error?: string };
      try {
        data = JSON.parse(xhr.responseText || '{}') as JobSummary & { error?: string };
      } catch {
        reject(new ApiError('Upload failed.', xhr.status));
        return;
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data);
        return;
      }
      if (xhr.status === 401) {
        setToken(null);
        window.dispatchEvent(new Event('clippilot-unauthorized'));
      }
      reject(new ApiError(data.error || 'Upload failed.', xhr.status));
    };
    xhr.onerror = () => reject(new ApiError('Upload failed. Check the file and try again.', 0));
    xhr.send(form);
  });
}

export function mediaUrl(path: string): string {
  const token = getToken();
  if (!token) return path;
  const join = path.includes('?') ? '&' : '?';
  return `${path}${join}token=${encodeURIComponent(token)}`;
}
