import { Button } from "@/components/button";
import { Field } from "@/components/field";
import { Select } from "@/components/select";
import { PointsTotal } from "@/components/points-total";
import { checkItemPoints } from "@/rules/sprint-checks";
import type { AnswerType, SprintSetupItem } from "@/data/sprint-types";

const typeOptions = [
  { value: "short", label: "Short text" }, { value: "long", label: "Long text" }, { value: "list", label: "List" },
  { value: "file", label: "File" }, { value: "link", label: "Link" },
];

type Props = {
  idPrefix: string;
  textLabel: string;
  items: SprintSetupItem[];
  withAnswerType: boolean;
  addLabel: string;
  onChange: (items: SprintSetupItem[]) => void;
  newItem: () => SprintSetupItem;
};

// Edits one half (questions or video items) and shows its running total.
export function ItemEditor({ idPrefix, textLabel, items, withAnswerType, addLabel, onChange, newItem }: Props) {
  const update = (id: string, patch: Partial<SprintSetupItem>) => onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  return (
    <div className="flex flex-col gap-4">
      <PointsTotal points={items.map((item) => item.points)} />
      {items.map((item) => (
        <fieldset key={item.id} className="rounded-xl bg-mist p-3">
          <legend className="sr-only">{item.label}</legend>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-[1fr_1fr_1fr]">
            <Field id={`${idPrefix}-${item.id}-label`} label="Label" value={item.label} onChange={(value) => update(item.id, { label: value })} />
            <Field id={`${idPrefix}-${item.id}-points`} label="Points" value={String(item.points)} inputMode="numeric" error={checkItemPoints(item.points) ?? undefined} onChange={(value) => update(item.id, { points: value === "" ? Number.NaN : Number(value) })} />
            {withAnswerType && <div className="col-span-2 md:col-span-1"><Select id={`${idPrefix}-${item.id}-type`} label="Answer type" value={item.answerType} options={typeOptions} onChange={(value) => update(item.id, { answerType: value as AnswerType })} /></div>}
          </div>
          <div className="mt-3"><Field id={`${idPrefix}-${item.id}-text`} label={textLabel} rows={3} value={item.text} onChange={(value) => update(item.id, { text: value })} /></div>
          <button type="button" onClick={() => onChange(items.filter((other) => other.id !== item.id))} className="mt-1 h-11 px-1 text-sm font-medium text-late-fg underline">Remove {item.label || "this item"}</button>
        </fieldset>
      ))}
      <Button variant="ghost" type="button" onClick={() => onChange([...items, newItem()])}>{addLabel}</Button>
    </div>
  );
}
