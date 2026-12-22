/**
 * Seamless bridge that uses zero-port Electron IPC inside the desktop EXE
 * and falls back to the local /api/* endpoints when running in a browser.
 */

export interface DesktopBridgeApi {
  platform: string;
  isDesktop: boolean;
  appVersion: string;
  getCompilerInfo?: () => Promise<{ version: string; openZeppelin?: { version: string; totalContracts: number } }>;
  compile?: (payload: Record<string, unknown>) => Promise<{ ok: boolean; status: number; data: Record<string, unknown> }>;
  getOpenZeppelinIndex?: () => Promise<Record<string, unknown>>;
  getOpenZeppelinSource?: (importPath: string) => Promise<{ path: string; content: string } | { error: string }>;
}

declare global {
  interface Window {
    evmStudioDesktop?: DesktopBridgeApi;
  }
}

export async function fetchCompilerInfo(): Promise<{ version?: string; openZeppelin?: { version: string; totalContracts: number } } | null> {
  if (typeof window !== 'undefined' && window.evmStudioDesktop?.getCompilerInfo) {
    return window.evmStudioDesktop.getCompilerInfo();
  }
  const r = await fetch('/api/compiler-info');
  return r.ok ? r.json() : null;
}

export async function compileWithEngine(
  payload: Record<string, unknown>,
): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  if (typeof window !== 'undefined' && window.evmStudioDesktop?.compile) {
    return window.evmStudioDesktop.compile(payload);
  }
  const resp = await fetch('/api/compile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await resp.json().catch(() => ({}));
  return { ok: resp.ok, status: resp.status, data };
}

export async function fetchOpenZeppelinIndex<T = Record<string, unknown>>(): Promise<T> {
  if (typeof window !== 'undefined' && window.evmStudioDesktop?.getOpenZeppelinIndex) {
    return (await window.evmStudioDesktop.getOpenZeppelinIndex()) as T;
  }
  const r = await fetch('/api/openzeppelin-index');
  return r.json();
}

export async function fetchOpenZeppelinSource(importPath: string): Promise<{ content?: string; error?: string }> {
  if (typeof window !== 'undefined' && window.evmStudioDesktop?.getOpenZeppelinSource) {
    return window.evmStudioDesktop.getOpenZeppelinSource(importPath);
  }
  const r = await fetch(`/api/openzeppelin-source?path=${encodeURIComponent(importPath)}`);
  return r.json();
}
