import type {
  InputHTMLAttributes,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";
import type { FormState } from "@/lib/validation";

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
};

export function Field({ label, hint, id, name, className, ...props }: FieldProps) {
  const inputId = id ?? name;
  return (
    <div>
      <label className="label" htmlFor={inputId}>
        {label}
      </label>
      <input
        id={inputId}
        name={name}
        className={["input", className].filter(Boolean).join(" ")}
        {...props}
      />
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string;
  hint?: string;
};

export function TextareaField({
  label,
  hint,
  id,
  name,
  className,
  ...props
}: TextareaProps) {
  const inputId = id ?? name;
  return (
    <div>
      <label className="label" htmlFor={inputId}>
        {label}
      </label>
      <textarea
        id={inputId}
        name={name}
        className={["input", className].filter(Boolean).join(" ")}
        {...props}
      />
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  hint?: string;
  options: Array<{ value: string; label: string }>;
};

export function SelectField({
  label,
  hint,
  id,
  name,
  className,
  options,
  ...props
}: SelectProps) {
  const inputId = id ?? name;
  return (
    <div>
      <label className="label" htmlFor={inputId}>
        {label}
      </label>
      <select
        id={inputId}
        name={name}
        className={["input", className].filter(Boolean).join(" ")}
        {...props}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

export function FormFeedback({ state }: { state: FormState }) {
  if (state.error) {
    return (
      <p className="notice notice-error" role="alert">
        {state.error}
      </p>
    );
  }
  if (state.ok) {
    return (
      <p className="notice notice-ok" role="status">
        {state.ok}
      </p>
    );
  }
  return null;
}

export function CheckboxField({
  name,
  label,
  hint,
  defaultChecked,
}: {
  name: string;
  label: string;
  hint?: string;
  defaultChecked?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-ink">
      <input
        type="checkbox"
        name={name}
        defaultChecked={defaultChecked}
        className="mt-0.5 h-4 w-4 shrink-0 rounded border-line bg-transparent"
      />
      <span>
        {label}
        {hint && <span className="mt-1 block text-xs text-muted-2">{hint}</span>}
      </span>
    </label>
  );
}
