const key = 'quickweds.pending-tool';
const lifetime = 60 * 60 * 1000;

export type ToolDraft = { tool: string; title: string; result: string };
type Pending = ToolDraft & { userId: string | null; expiresAt: number };

export function stageTool(draft: ToolDraft, userId: string | null) {
  sessionStorage.setItem(key, JSON.stringify({ ...draft, userId, expiresAt: Date.now() + lifetime }));
}

export function clearToolDraft() {
  try { sessionStorage.removeItem(key); } catch { /* Storage can be disabled in private browsing. */ }
}

// Never use a draft as a destination or submit it on login. The signed-in
// couple chooses a workspace and reviews the text before saving it.
export function readToolDraft(userId: string): Pending | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw || !userId) return null;
    const item: Pending = JSON.parse(raw);
    if (!item || !Number.isFinite(item.expiresAt) || item.expiresAt <= Date.now()
        || item.expiresAt > Date.now() + lifetime || (item.userId !== null && item.userId !== userId)
        || typeof item.title !== 'string' || !item.title.trim() || item.title.length > 100
        || typeof item.result !== 'string' || !item.result.trim() || item.result.length > 5000
        || typeof item.tool !== 'string' || !/^[a-z-]{1,60}$/.test(item.tool)) {
      clearToolDraft();
      return null;
    }
    if (!item.userId) {
      item.userId = userId;
      sessionStorage.setItem(key, JSON.stringify(item));
    }
    return item;
  } catch {
    clearToolDraft();
    return null;
  }
}
