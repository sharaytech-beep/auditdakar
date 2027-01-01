'use client';
import { useCallback, useEffect, useState } from 'react';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}
export async function api<T = void>(
  path: string,
  init: { method?: string; body?: unknown; form?: FormData } = {},
): Promise<T> {
  const res = await fetch(`/api/v1${path}`, {
    method: init.method ?? 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      'x-requested-with': 'audit',
      ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    body: init.form ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
  }).catch(() => {
    throw new ApiError(0, 'RESEAU', 'Connexion au serveur impossible, vérifiez votre réseau');
  });
  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    throw new ApiError(res.status, 'REPONSE', 'Le serveur est momentanément indisponible');
  }
  if (res.ok) return data as T;
  const p = (data ?? {}) as { code?: string; title?: string; details?: unknown };
  const code = p.code ?? '';
  if (res.status === 401 && !path.startsWith('/auth/') && typeof window !== 'undefined')
    window.location.assign('/connexion');
  if (code === 'MOT_DE_PASSE_A_CHANGER' && window.location.pathname !== '/compte')
    window.location.assign('/compte');
  throw new ApiError(res.status, code, p.title ?? 'Une erreur est survenue, réessayez', p.details);
}
export const post = <T = void>(path: string, body?: unknown) =>
  api<T>(path, { method: 'POST', body });
export const put = <T = void>(path: string, body?: unknown) =>
  api<T>(path, { method: 'PUT', body });
export const patch = <T = void>(path: string, body?: unknown) =>
  api<T>(path, { method: 'PATCH', body });
export const del = (path: string, body?: unknown) => api(path, { method: 'DELETE', body });

/** Charge une ressource ; reload() la rafraîchit sans vider l'écran. path null : rien à charger. */
export function useApi<T>(path: string | null) {
  const [state, setState] = useState<{ path: string | null; data?: T; error?: ApiError }>({
    path: null,
  });
  const load = useCallback(async () => {
    if (!path) return;
    try {
      const data = await api<T>(path);
      setState({ path, data });
    } catch (e) {
      setState((s) => ({ path, data: s.path === path ? s.data : undefined, error: e as ApiError }));
    }
  }, [path]);
  useEffect(() => {
    let current = true;
    if (path)
      api<T>(path).then(
        (data) => current && setState({ path, data }),
        (e: ApiError) => current && setState({ path, error: e }),
      );
    return () => {
      current = false;
    };
  }, [path]);
  const fresh = state.path === path;
  return {
    data: fresh ? state.data : undefined,
    error: fresh ? state.error : undefined,
    reload: load,
  };
}

interface Job<R> {
  status: 'EN_ATTENTE' | 'EN_COURS' | 'TERMINEE' | 'ECHEC';
  error: string | null;
  result: R;
}
/** Suit une tâche de fond jusqu'à sa fin (10 minutes au plus). */
export async function waitJob<R>(jobId: string): Promise<R> {
  for (let i = 0; i < 600; i++) {
    const job = await api<Job<R>>(`/jobs/${jobId}`);
    if (job.status === 'TERMINEE') return job.result;
    if (job.status === 'ECHEC')
      throw new ApiError(409, 'TACHE', job.error ?? 'Le traitement a échoué');
    await new Promise((r) => setTimeout(r, i < 10 ? 300 : 1000));
  }
  throw new ApiError(504, 'TACHE', 'Le traitement continue en arrière-plan, revenez plus tard');
}

export async function uploadDocument(
  missionId: string,
  file: File,
  target: {
    worksheetId?: string;
    procedureId?: string;
    permanentItemId?: string;
    replacesId?: string;
  },
) {
  const types: Record<string, string> = {
    pdf: 'application/pdf',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    csv: 'text/csv',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  };
  const mimeType = types[file.name.split('.').pop()?.toLowerCase() ?? ''];
  if (!mimeType)
    throw new ApiError(400, 'TYPE', 'Types acceptés : PDF, PNG, JPG, XLSX, DOCX et CSV');
  const { id, upload } = await post<{
    id: string;
    upload: { url: string; headers: Record<string, string> };
  }>(`/missions/${missionId}/documents`, { name: file.name, mimeType, size: file.size, ...target });
  const sent = await fetch(upload.url, {
    method: 'PUT',
    headers: upload.headers,
    body: file,
  }).catch(() => null);
  if (!sent?.ok) throw new ApiError(0, 'ENVOI', "L'envoi du fichier a échoué, réessayez");
  const { jobId } = await post<{ jobId: string }>(`/documents/${id}/complete`);
  const r = await waitJob<{ status: string; reason?: string }>(jobId);
  if (r.status !== 'DISPONIBLE') throw new ApiError(400, 'REJETEE', r.reason ?? 'Fichier refusé');
}
export const openDocument = (id: string, inline: boolean) =>
  openLink(`/documents/${id}/link${inline ? '?inline=1' : ''}`, inline);
export async function openLink(path: string, inline: boolean) {
  // Onglet ouvert dans le clic, sinon le navigateur le bloque ; noopener empêcherait ensuite de le diriger.
  const tab = inline ? window.open('about:blank', '_blank') : null;
  if (tab) tab.opener = null;
  try {
    const { url } = await post<{ url: string }>(path);
    if (tab) tab.location.href = url;
    else window.location.assign(url);
  } catch (e) {
    tab?.close();
    throw e;
  }
}
export const date = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('fr-FR', { timeZone: 'Africa/Dakar' }) : '—';
export const dateTime = (d?: string | null) =>
  d
    ? new Date(d).toLocaleString('fr-FR', {
        timeZone: 'Africa/Dakar',
        dateStyle: 'short',
        timeStyle: 'short',
      })
    : '—';
