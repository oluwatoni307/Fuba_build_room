import { ChevronDownIcon } from "./icons";

type SelectProps = { id: string; label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[] };

// Clean label-above-select with a consistent SVG chevron instead of the default OS arrow.
export function Select({ id, label, value, onChange, options }: SelectProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-11 w-full appearance-none rounded-lg border border-edge bg-surface pl-3.5 pr-10 text-base text-ink outline-none transition-colors focus:border-forest-solid focus:ring-2 focus:ring-forest-solid/20"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted">
          <ChevronDownIcon />
        </span>
      </div>
    </div>
  );
}
