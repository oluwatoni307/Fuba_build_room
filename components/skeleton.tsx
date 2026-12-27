export function PageSkeleton() {
  return (
    <div className="motion-safe:animate-pulse" aria-busy="true" aria-label="Loading">
      <div className="h-9 w-2/3 rounded-lg bg-quiet-bg" />
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        <div className="h-64 rounded-2xl bg-quiet-bg md:col-span-2" />
        <div className="h-40 rounded-2xl bg-quiet-bg" />
      </div>
    </div>
  );
}
