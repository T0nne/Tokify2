/**
 * Ponte com a casca Android (APK). No navegador comum, nada disso existe e tudo vira no-op.
 * A casca só aceita mensagens da origem do site, e só do frame principal.
 */
type NativeBridge = { postMessage?: (s: string) => void; onmessage?: ((e: { data: string }) => void) | null };

const bridge = (): NativeBridge | undefined => (window as unknown as { TokifyNative?: NativeBridge }).TokifyNative;

export const isNative = (): boolean => !!bridge()?.postMessage;

export function nativeSend(msg: Record<string, unknown>): void {
  try { bridge()?.postMessage?.(JSON.stringify(msg)); } catch { /* ignora */ }
}

let seq = 0;
let hooked = false;
const pending = new Map<number, (text: string) => void>();

function hookReplies(): void {
  const b = bridge();
  if (!b || hooked) return;
  hooked = true;
  b.onmessage = (e) => {
    try {
      const r = JSON.parse(e.data) as { id: number; text?: string };
      const cb = pending.get(r.id);
      if (cb) { pending.delete(r.id); cb(String(r.text ?? '')); }
    } catch { /* ignora */ }
  };
}

/** Lê a área de transferência pela casca nativa (o WebView não permite isso sozinho). */
export function nativeRead(): Promise<string> {
  return new Promise((resolve, reject) => {
    hookReplies();
    const id = ++seq;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error('timeout')); }, 4000);
    pending.set(id, (text) => { clearTimeout(timer); resolve(text); });
    nativeSend({ t: 'paste', id });
  });
}

/** Salva um arquivo pelo menu de compartilhar do Android. */
export function nativeSave(name: string, text: string): void {
  nativeSend({ t: 'save', name, text });
}
