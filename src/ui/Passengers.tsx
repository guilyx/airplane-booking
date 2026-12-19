import { useId, useRef, useState, type FormEvent, type RefObject } from 'react';
import { CABIN_LABEL } from '../domain/aircraft';
import { normalisePassport, validatePassenger, type PassengerDraft } from '../domain/booking';
import { clock, longDate } from '../domain/format';
import type { Draft } from './App';

type Errors = Partial<Record<keyof PassengerDraft, string>>;

interface Props {
  headingRef: RefObject<HTMLHeadingElement | null>;
  draft: Draft;
  today: string;
  onBack: () => void;
  onDone: (passengers: Draft['passengers']) => void;
}

export function Passengers({ headingRef, draft, today, onBack, onDone }: Props) {
  const flight = draft.flight!;
  const [list, setList] = useState(draft.passengers);
  const [errors, setErrors] = useState<Errors[]>(() => list.map(() => ({})));
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const formRef = useRef<HTMLFormElement>(null);

  const validate = (p: PassengerDraft) => validatePassenger(p, flight.date, today);

  function set(i: number, field: keyof PassengerDraft, value: string) {
    setList((prev) => prev.map((p, j) => (j === i ? { ...p, [field]: value } : p)));
  }

  function blur(i: number, field: keyof PassengerDraft) {
    setTouched((t) => new Set(t).add(`${i}.${field}`));
    setErrors((prev) => prev.map((e, j) => (j === i ? validate(list[i]!) : e)));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const all = list.map(validate);
    // Two passengers on one booking can't share a passport.
    const seen = new Map<string, number>();
    list.forEach((p, i) => {
      const key = normalisePassport(p.passport);
      if (!key) return;
      if (seen.has(key))
        all[i] = { ...all[i], passport: `Same passport as passenger ${seen.get(key)! + 1}.` };
      else seen.set(key, i);
    });
    setErrors(all);
    setTouched(
      new Set(
        list.flatMap((_, i) =>
          ['firstName', 'lastName', 'birthDate', 'passport'].map((f) => `${i}.${f}`),
        ),
      ),
    );
    const firstBad = all.findIndex((e) => Object.keys(e).length > 0);
    if (firstBad >= 0) {
      const field = Object.keys(all[firstBad]!)[0];
      formRef.current
        ?.querySelector<HTMLInputElement>(`[data-field="${firstBad}.${field}"]`)
        ?.focus();
      return;
    }
    onDone(
      list.map((p) => ({
        ...p,
        passport: normalisePassport(p.passport),
        firstName: p.firstName.trim(),
        lastName: p.lastName.trim(),
      })),
    );
  }

  return (
    <section aria-labelledby="pax-title">
      <div className="section-head">
        <div>
          <p className="key">
            {flight.number} · {longDate(flight.date)} · {clock(flight.departs)} ·{' '}
            {CABIN_LABEL[draft.cabin!].toLowerCase()}
          </p>
          <h1 id="pax-title" ref={headingRef} tabIndex={-1} className="display h2">
            Who’s flying?
          </h1>
        </div>
      </div>
      <p className="muted">
        Names exactly as on the passport. We only use these details for this demo booking, on this
        device.
      </p>

      <form ref={formRef} onSubmit={submit} noValidate>
        {list.map((p, i) => (
          <fieldset key={i} className="card pax">
            <legend>
              <span className="key">passenger {String(i + 1).padStart(2, '0')}</span>
              <span className="pax-type">{p.type === 'adult' ? 'Adult' : 'Child (2–11)'}</span>
            </legend>
            <div className="grid-2">
              <Field
                i={i}
                field="firstName"
                label="First name"
                autoComplete="given-name"
                value={p.firstName}
                error={touched.has(`${i}.firstName`) ? errors[i]?.firstName : undefined}
                onChange={set}
                onBlur={blur}
              />
              <Field
                i={i}
                field="lastName"
                label="Last name"
                autoComplete="family-name"
                value={p.lastName}
                error={touched.has(`${i}.lastName`) ? errors[i]?.lastName : undefined}
                onChange={set}
                onBlur={blur}
              />
              <Field
                i={i}
                field="birthDate"
                label="Date of birth"
                type="date"
                max={today}
                value={p.birthDate}
                error={touched.has(`${i}.birthDate`) ? errors[i]?.birthDate : undefined}
                onChange={set}
                onBlur={blur}
              />
              <Field
                i={i}
                field="passport"
                label="Passport number"
                hint="6–9 letters or digits"
                value={p.passport}
                autoCapitalize="characters"
                error={touched.has(`${i}.passport`) ? errors[i]?.passport : undefined}
                onChange={set}
                onBlur={blur}
                mono
              />
            </div>
          </fieldset>
        ))}
        <div className="actions">
          <button type="button" className="btn btn-ghost" onClick={onBack}>
            Back
          </button>
          <button type="submit" className="btn btn-primary">
            Choose seats
          </button>
        </div>
      </form>
    </section>
  );
}

function Field({
  i,
  field,
  label,
  hint,
  value,
  error,
  onChange,
  onBlur,
  type = 'text',
  max,
  autoComplete,
  autoCapitalize,
  mono,
}: {
  i: number;
  field: keyof PassengerDraft;
  label: string;
  hint?: string;
  value: string;
  error: string | undefined;
  onChange: (i: number, field: keyof PassengerDraft, value: string) => void;
  onBlur: (i: number, field: keyof PassengerDraft) => void;
  type?: string;
  max?: string;
  autoComplete?: string;
  autoCapitalize?: string;
  mono?: boolean;
}) {
  const id = useId();
  const errId = `${id}-err`;
  const hintId = `${id}-hint`;
  return (
    <div className={`field${error ? ' has-error' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        data-field={`${i}.${field}`}
        type={type}
        value={value}
        max={max}
        className={mono ? 'mono' : undefined}
        autoComplete={autoComplete}
        autoCapitalize={autoCapitalize}
        spellCheck={false}
        aria-invalid={!!error}
        aria-describedby={
          [hint ? hintId : '', error ? errId : ''].filter(Boolean).join(' ') || undefined
        }
        onChange={(e) => onChange(i, field, e.target.value)}
        onBlur={() => onBlur(i, field)}
      />
      {hint && !error && (
        <span id={hintId} className="hint">
          {hint}
        </span>
      )}
      {error && (
        <span id={errId} className="error">
          {error}
        </span>
      )}
    </div>
  );
}
