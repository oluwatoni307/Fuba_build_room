type SelectProps = { id: string; label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[] };

export function Select({ id, label, value, onChange, options }: SelectProps) {
  return (
    <label htmlFor={id} className="block rounded-xl border border-edge bg-surface px-3.5 py-2.5">
      <span className="block text-[13px] text-muted">{label}</span>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className="h-8 w-full bg-surface text-base text-ink outline-none">
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );
}
