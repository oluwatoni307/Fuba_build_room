type FieldProps = {
  id: string;
  label: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  rows?: number;
  inputMode?: "numeric" | "decimal" | "text";
  type?: string;
  large?: boolean;
  focused?: boolean;
  error?: string;
  name?: string;
  autoComplete?: string;
};

// Text size is 16px or more so phones do not zoom in when the field is tapped.
export function Field({ id, label, value, defaultValue, onChange, rows, inputMode, type, large, focused, error, name, autoComplete }: FieldProps) {
  const box = error ? "border-2 border-late-fg px-3.5 py-2.5" : focused ? "border-2 border-forest-solid px-3.5 py-2.5" : "border border-edge px-3.5 py-2.5";
  const text = `w-full resize-none bg-transparent py-1 text-ink outline-none ${large ? "text-2xl font-semibold tabular-nums" : "text-base leading-6"}`;
  const shared = {
    id,
    name,
    autoComplete,
    className: text,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : undefined,
    ...(value !== undefined ? { value } : { defaultValue }),
    ...(onChange ? { onChange: (event: { target: { value: string } }) => onChange(event.target.value) } : {}),
  };
  return (
    <div>
      {/* The label wraps the box, so tapping anywhere in it focuses the field, not just the thin input line. */}
      <label htmlFor={id} className={`block cursor-text rounded-xl bg-surface ${box}`}>
        <span className="block text-[13px] text-muted">{label}</span>
        {rows ? <textarea rows={rows} {...shared} /> : <input type={type} inputMode={inputMode} {...shared} />}
      </label>
      {error && <p id={`${id}-error`} className="mt-1 text-sm text-late-fg">{error}</p>}
    </div>
  );
}
