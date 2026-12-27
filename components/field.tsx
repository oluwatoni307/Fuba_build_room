type FieldProps = {
  id: string;
  label: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  rows?: number;
  inputMode?: "numeric" | "decimal" | "text";
  type?: string;
  placeholder?: string;
  large?: boolean;
  focused?: boolean;
  error?: string;
  name?: string;
  autoComplete?: string;
};

// Modern label-above-control pattern. Font stays 16px so phones do not auto-zoom on tap.
export function Field({ id, label, value, defaultValue, onChange, rows, inputMode, type, placeholder, large, focused, error, name, autoComplete }: FieldProps) {
  const border = error
    ? "border-late-fg ring-2 ring-late-fg/20"
    : focused
      ? "border-forest-solid ring-2 ring-forest-solid/15"
      : "border-edge focus:border-forest-solid focus:ring-2 focus:ring-forest-solid/20";
  const shared = {
    id,
    name,
    autoComplete,
    placeholder,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : undefined,
    ...(value !== undefined ? { value } : { defaultValue }),
    ...(onChange ? { onChange: (event: { target: { value: string } }) => onChange(event.target.value) } : {}),
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-medium text-ink">
        {label}
      </label>
      {rows ? (
        <textarea
          rows={rows}
          {...shared}
          className={`w-full resize-y rounded-lg border bg-surface px-3.5 py-2.5 text-base leading-6 text-ink placeholder:text-muted/65 outline-none transition-colors ${border}`}
        />
      ) : (
        <input
          type={type}
          inputMode={inputMode}
          {...shared}
          className={`w-full rounded-lg border bg-surface px-3.5 text-ink placeholder:text-muted/65 outline-none transition-colors ${
            large ? "h-12 text-xl font-semibold tabular-nums" : "h-11 text-base"
          } ${border}`}
        />
      )}
      {error && (
        <p id={`${id}-error`} className="text-[13px] text-late-fg">
          {error}
        </p>
      )}
    </div>
  );
}
