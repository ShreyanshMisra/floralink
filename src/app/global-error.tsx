"use client";

import { useEffect } from "react";
import Link from "next/link";

import { logClientErrorBoundary } from "@/lib/safe-client-log";

// The root layout (and its stylesheet import) is replaced when this boundary
// renders, so the global styles must be imported here too.
import "./globals.css";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    logClientErrorBoundary(error);
  }, [error]);

  return (
    <html lang="en">
      <body>
        <main className="error-page">
          <p className="eyebrow">FloraLink</p>
          <h1>Something interrupted this view</h1>
          <p>
            Try loading the view again. If you had a draft open, it is normally
            kept in this tab&apos;s session storage, unless the browser blocks
            storage (for example in some private windows). If the problem
            continues, return to the home page.
          </p>
          <div className="page-actions">
            <button type="button" className="confirm-button" onClick={reset}>
              Try again
            </button>
            <Link href="/">Return home</Link>
          </div>
        </main>
      </body>
    </html>
  );
}
