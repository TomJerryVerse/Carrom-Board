import type { F4TMessagePayload } from '../types/game';

export const F4T_PARENT_ORIGIN = 'https://www.free4talk.com';

export interface F4TUser {
  id: string;
  role?: 'OWNER' | 'GUEST' | string;
}

export type F4TDisplayMode = 'NORMAL' | 'MINIMIZED';

class Free4TalkSDK {
  private readySent = false;
  public inFree4Talk = false;
  public hasParticipantList = false;
  public me: F4TUser | null = null;
  public participants: F4TUser[] = [];
  public displayMode: F4TDisplayMode = 'NORMAL';
  private initialized = false;
  private onUpdateCb: (() => void) | null = null;
  private onMessageCb: ((fromId: string, payload: F4TMessagePayload) => void) | null = null;

  public init(
    onUpdate: () => void,
    onMessage: (fromId: string, payload: F4TMessagePayload) => void
  ): () => void {
    this.onUpdateCb = onUpdate;
    this.onMessageCb = onMessage;

    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== F4T_PARENT_ORIGIN && event.source !== window.parent) return;
      const data = event.data;
      if (!data || typeof data !== 'object') return;

      if (data.cmd === 'ME' && data.data?.id) {
        this.inFree4Talk = true;
        this.me = {
          id: String(data.data.id),
          role: typeof data.data.role === 'string' ? data.data.role : undefined,
        };
        this.onUpdateCb?.();
      } else if (data.cmd === 'PARTICIPANT_LIST' && Array.isArray(data.data)) {
        this.inFree4Talk = true;
        this.hasParticipantList = true;
        this.participants = data.data
          .filter((u: unknown): u is Record<string, unknown> => !!u && typeof u === 'object' && 'id' in u)
          .map((u: Record<string, unknown>) => ({
            id: String(u.id),
            role: typeof u.role === 'string' ? u.role : undefined,
          }));
        this.onUpdateCb?.();
      } else if (data.cmd === 'DISPLAY_MODE') {
        const mode = typeof data.data === 'string' ? data.data : data.data?.mode;
        if (mode === 'MINIMIZED' || mode === 'NORMAL') {
          this.displayMode = mode;
          this.onUpdateCb?.();
        }
      } else if (data.cmd === 'MESSAGE' && data.data) {
        const rawFrom =
          data.from ??
          data.fromId ??
          data.sender ??
          (typeof data.data === 'object' && data.data !== null ? data.data.from : '') ??
          '';
        const fromId = String(rawFrom || '');
        const inner =
          typeof data.data === 'object' && data.data !== null && 'payload' in data.data
            ? (data.data as { payload: unknown }).payload
            : data.data;
        if (inner && typeof inner === 'object' && 'type' in inner) {
          this.onMessageCb?.(fromId, inner as F4TMessagePayload);
        }
      }
    };

    window.addEventListener('message', handleMessage);

    if (!this.initialized) {
      this.initialized = true;
      if (!this.readySent && window.parent && window.parent !== window) {
        this.readySent = true;
        try {
          window.parent.postMessage({ cmd: 'READY' }, F4T_PARENT_ORIGIN);
        } catch {
          // Ignore when outside iframe sandbox
        }
      }
    }

    return () => {
      window.removeEventListener('message', handleMessage);
    };
  }

  public getAllUsers(): F4TUser[] {
    const map = new Map<string, F4TUser>();
    for (const p of this.participants) map.set(p.id, p);
    if (this.me) map.set(this.me.id, this.me);
    return Array.from(map.values());
  }

  /**
   * Returns explicit OWNER first. If no explicit OWNER is present, waits until
   * PARTICIPANT_LIST arrives before falling back to lowest userId so Guests
   * never flash Owner-only buttons during initialization.
   */
  public getOwnerId(): string | null {
    if (!this.inFree4Talk) return null;
    const list = this.getAllUsers();
    const explicit = list.find((u) => u.role === 'OWNER');
    if (explicit) return explicit.id;
    if (!this.hasParticipantList) return null;
    if (list.length === 0) return null;
    list.sort((a, b) => a.id.localeCompare(b.id));
    return list[0].id;
  }

  public isMeOwner(): boolean {
    if (!this.inFree4Talk) return true; // Standalone allows local host control
    if (!this.me) return false;
    if (this.me.role === 'OWNER') return true;
    if (!this.hasParticipantList) return false;
    return this.getOwnerId() === this.me.id;
  }

  public isParticipantPresent(userId: string): boolean {
    if (!this.inFree4Talk || !this.hasParticipantList) return true;
    if (this.me?.id === userId) return true;
    return this.participants.some((p) => p.id === userId);
  }

  public sendTo(targetId: string, payload: F4TMessagePayload, protocol: 'TCP' | 'UDP' = 'TCP') {
    if (!this.inFree4Talk || !this.me || !targetId || targetId === this.me.id) return;
    try {
      window.parent.postMessage(
        { cmd: 'MESSAGE', protocol, to: targetId, data: payload },
        F4T_PARENT_ORIGIN
      );
    } catch {
      // Safe no-op outside Free4Talk
    }
  }

  public broadcast(payload: F4TMessagePayload, protocol: 'TCP' | 'UDP' = 'TCP') {
    if (!this.inFree4Talk || !this.me) return;
    for (const p of this.participants) {
      if (p.id !== this.me.id) {
        this.sendTo(p.id, payload, protocol);
      }
    }
  }

  public getAvatarUrl(userId: string): string {
    const params = new URLSearchParams({
      id: userId,
      type: 'avatar',
      width: '100%',
      height: '100%',
    });
    return `${F4T_PARENT_ORIGIN}/external-app-client.html?${params.toString()}`;
  }

  public getNameUrl(userId: string, opts: Record<string, string> = {}): string {
    const params = new URLSearchParams({
      id: userId,
      type: 'name',
      width: '100%',
      height: '100%',
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif",
      fontSize: '13px',
      fontWeight: '700',
      lineHeight: '18px',
      color: '#F4F1E8',
      ...opts,
    });
    return `${F4T_PARENT_ORIGIN}/external-app-client.html?${params.toString()}`;
  }
}

export const f4tSdk = new Free4TalkSDK();
