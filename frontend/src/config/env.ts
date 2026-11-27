// ============================================================================
// SnapPass — Runtime Environment & Mock Mode Switch Configuration
// ============================================================================

const RAW_API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

const ENV_USE_MOCK =
  import.meta.env.VITE_USE_MOCK !== undefined
    ? String(import.meta.env.VITE_USE_MOCK).trim().toLowerCase() === 'true'
    : false;

// Scope override key to the build-time default so deploying with VITE_USE_MOCK=false
// always boots in Live Relayer mode even if a browser previously toggled Mock Sandbox.
const MOCK_OVERRIDE_KEY = `snappass_use_mock_override_${ENV_USE_MOCK ? 'mock' : 'live'}_v2`;

export function getApiBaseUrl(): string {
  return String(RAW_API_BASE_URL).trim().replace(/\/+$/, '');
}

export function isMockModeEnabled(): boolean {
  try {
    const stored = localStorage.getItem(MOCK_OVERRIDE_KEY);
    if (stored === 'true') return true;
    if (stored === 'false') return false;
  } catch {
    // ignore storage errors
  }
  return ENV_USE_MOCK;
}

export function setMockModeEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(MOCK_OVERRIDE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}
