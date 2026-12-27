import type { ReactNode } from "react";
import { Card } from "./card";

// An empty screen invites an action instead of looking broken.
export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="text-center">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mx-auto mt-1 max-w-md text-muted">{children}</p>
    </Card>
  );
}
