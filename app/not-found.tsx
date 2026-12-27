import { Button } from "@/components/button";
import { Card } from "@/components/card";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-8">
      <p className="mb-6 flex items-center justify-center gap-2 text-center text-xl font-semibold tracking-tight text-ink">
        <span className="size-2.5 rounded-full bg-forest-solid" aria-hidden="true" />
        build room
      </p>
      <Card>
        <h1 className="text-xl font-semibold">That page does not exist</h1>
        <p className="mb-4 mt-1 text-muted">The link may be old or mistyped.</p>
        <Button href="/">Go to your pages</Button>
      </Card>
    </main>
  );
}
