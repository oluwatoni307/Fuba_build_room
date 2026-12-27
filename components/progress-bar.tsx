export function ProgressBar({ done, total }: { done: number; total: number }) {
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="font-medium">{done} of {total} questions answered</span>
        <span className="text-sm text-muted">{percent}%</span>
      </div>
      <div className="my-2 h-2 rounded-full bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
        <div className="h-2 rounded-full bg-forest-solid" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
