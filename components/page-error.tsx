"use client";

import { Card } from "./card";

export function PageError({ reset }: { reset: () => void }) {
  return (
    <Card>
      <h1 className="text-xl font-semibold">This page did not load</h1>
      <p className="mb-4 mt-1 text-muted">Check your connection, then try again. Anything you typed was saved as a draft.</p>
      <button type="button" onClick={reset} className="inline-flex h-13 w-full items-center justify-center rounded-full bg-action px-7 font-medium text-action-ink md:w-auto">Try again</button>
    </Card>
  );
}
