import { useEffect, useRef, useState } from "react";
import { api, type TokenOut } from "./api";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() as string | undefined;
export const googleLoginAvailable = Boolean(CLIENT_ID);

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (options: Record<string, unknown>) => void;
          renderButton: (element: HTMLElement, options: Record<string, unknown>) => void;
        };
      };
    };
  }
}

function loadGoogleScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve();

    const src = "https://accounts.google.com/gsi/client";
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject();
    document.head.appendChild(script);
  });
}

type Props = { onSuccess: (session: TokenOut) => void; onError: (message: string) => void };

export default function GoogleLoginButton({ onSuccess, onError }: Props) {
  const buttonRef = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onSuccess, onError });
  const [ready, setReady] = useState(false);
  callbacks.current = { onSuccess, onError };

  useEffect(() => {
    if (!CLIENT_ID) return;
    let cancelled = false;

    loadGoogleScript()
      .then(() => {
        if (cancelled || !buttonRef.current || !window.google?.accounts?.id) return;
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: async (response: { credential: string }) => {
            try {
              const session = await api<TokenOut>("/auth/google", {
                method: "POST",
                body: { credential: response.credential },
              });
              callbacks.current.onSuccess(session);
            } catch (error) {
              callbacks.current.onError(error instanceof Error ? error.message : "Google ilə giriş alınmadı.");
            }
          },
        });
        window.google.accounts.id.renderButton(buttonRef.current, {
          theme: "outline",
          size: "large",
          text: "continue_with",
          width: 330,
          shape: "rectangular",
        });
        setReady(true);
      })
      .catch(() => callbacks.current.onError("Google ilə giriş hazırda əlçatan deyil. Bir az sonra yenidən yoxlayın."));

    return () => { cancelled = true; };
  }, []);

  if (!CLIENT_ID) return null;
  return <div className="google-slot" aria-live="polite"><div ref={buttonRef} />{!ready && <span>Google ilə giriş hazırlanır…</span>}</div>;
}
