export const FIELD_CLASS =
  "mt-1 w-full rounded border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

export const LABEL_CLASS = "text-xs font-medium uppercase tracking-widest text-muted";

export function Field({
  label,
  name,
  hint,
  defaultValue,
  required,
  type = "text",
  placeholder,
  idSuffix,
}: {
  label: string;
  name: string;
  hint?: string;
  defaultValue?: string | number | null | undefined;
  required?: boolean;
  type?: "text" | "email" | "url";
  placeholder?: string;
  /**
   * Distinguishes one form's `name` from another form's on the same page: two forms
   * both using `name="title"` would otherwise emit the same element id, and a
   * `<label for>` can point at only one of them.
   */
  idSuffix?: string;
}) {
  const fieldId = idSuffix ? name + "-" + idSuffix : name;
  return (
    <div>
      <label htmlFor={fieldId} className={LABEL_CLASS}>{label}</label>
      <input
        id={fieldId}
        name={name}
        type={type}
        required={required}
        placeholder={placeholder}
        defaultValue={defaultValue ?? undefined}
        className={FIELD_CLASS}
      />
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export function TextArea({
  label,
  name,
  rows = 6,
  defaultValue,
  hint,
  idSuffix,
}: {
  label: string;
  name: string;
  rows?: number;
  defaultValue?: string | null | undefined;
  hint?: string;
  /** See `Field.idSuffix`: keeps repeated forms on one page distinguishable. */
  idSuffix?: string;
}) {
  const fieldId = idSuffix ? name + "-" + idSuffix : name;
  return (
    <div>
      <label htmlFor={fieldId} className={LABEL_CLASS}>{label}</label>
      <textarea id={fieldId} name={name} rows={rows} defaultValue={defaultValue ?? undefined} className={FIELD_CLASS} />
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export function Select({
  label,
  name,
  options,
  defaultValue,
  hint,
}: {
  label: string;
  name: string;
  options: readonly string[];
  defaultValue?: string | null | undefined;
  hint?: string;
}) {
  return (
    <div>
      <label htmlFor={name} className={LABEL_CLASS}>{label}</label>
      <select id={name} name={name} defaultValue={defaultValue ?? undefined} className={FIELD_CLASS}>
        {options.map((option) => (
          <option key={option} value={option}>{option}</option>
        ))}
      </select>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export function Checkbox({ label, name, defaultChecked }: { label: string; name: string; defaultChecked?: boolean }) {
  return (
    <label className="flex items-center gap-2 text-sm text-ink">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="h-4 w-4 rounded border-line" />
      {label}
    </label>
  );
}

/** Controlled text input for client-side filters ([ADM-14]). */
export function ControlledField({
  label,
  name,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  placeholder?: string;
  /**
   * Distinguishes one form's `name` from another form's on the same page: two forms
   * both using `name="title"` would otherwise emit the same element id, and a
   * `<label for>` can point at only one of them.
   */
}) {
  return (
    <div>
      <label htmlFor={name} className={LABEL_CLASS}>{label}</label>
      <input id={name} name={name} type="search" value={value} onChange={onChange} placeholder={placeholder} className={FIELD_CLASS} />
    </div>
  );
}

/** Controlled select for client-side filters ([ADM-14]). */
export function ControlledSelect({
  label,
  name,
  value,
  onChange,
  options,
}: {
  label: string;
  name: string;
  value: string;
  onChange: (event: React.ChangeEvent<HTMLSelectElement>) => void;
  options: readonly string[];
}) {
  return (
    <div>
      <label htmlFor={name} className={LABEL_CLASS}>{label}</label>
      <select id={name} name={name} value={value} onChange={onChange} className={FIELD_CLASS}>
        {options.map((option) => (
          <option key={option} value={option}>{option}</option>
        ))}
      </select>
    </div>
  );
}
