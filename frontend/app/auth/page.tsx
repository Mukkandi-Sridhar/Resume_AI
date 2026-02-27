"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { isFirebaseLoginAvailable } from "@/lib/firebase";
import { useAuthStore } from "@/stores/useAuthStore";
import { Card } from "@/components/ui/Card/Card";
import { Button } from "@/components/ui/Button/Button";

export default function AuthPage() {
  const router = useRouter();
  const { ensureSession, loginWithGoogle, isReady, loading } = useAuthStore();
  const [error, setError] = useState<string | null>(null);
  const firebaseEnabled = useMemo(() => isFirebaseLoginAvailable(), []);

  useEffect(() => {
    void (async () => {
      await ensureSession();
      if (useAuthStore.getState().isReady) {
        router.replace("/dashboard");
      }
    })();
  }, [ensureSession, router]);

  async function handleGoogleLogin() {
    try {
      setError(null);
      await loginWithGoogle();
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed");
    }
  }

  if (isReady) {
    return null;
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6">
      <Card className="w-full max-w-md p-7 md:p-10">
        <p className="text-xs uppercase tracking-[0.24em] text-slate-500">RecruiterAI</p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-ink">Sign in</h1>
        <p className="mt-1 text-sm text-slate-600">Continue with Google to access your resumes.</p>

        <div className="mt-8">
          <Button
            type="button"
            variant="primary"
            size="lg"
            fullWidth
            onClick={() => void handleGoogleLogin()}
            disabled={loading || !firebaseEnabled}
          >
            Continue with Google
          </Button>
        </div>

        {!firebaseEnabled ? (
          <p className="mt-4 text-xs text-amber-700">Firebase web config is missing in environment variables.</p>
        ) : null}
        {error ? <p className="mt-4 text-xs text-red-600 font-medium">{error}</p> : null}
      </Card>
    </main>
  );
}
