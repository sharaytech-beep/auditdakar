'use client';
import { Eye, EyeOff, X } from 'lucide-react';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import { ApiError } from '@/lib/api';

// --- Messages
type Toast = { id: number; text: string; bad: boolean };
let push: (text: string, bad: boolean) => void = () => undefined;
export const notify = (text: string) => push(text, false);
export const fail = (e: unknown) =>
  push(
    e instanceof ApiError
      ? [
          e.message,
          ...(Array.isArray(e.details) && typeof e.details[0] === 'string'
            ? (e.details as string[])
            : []),
        ].join(' — ')
      : 'Une erreur est survenue, réessayez',
    true,
  );
export function Toasts() {
  const [list, setList] = useState<Toast[]>([]);
  useEffect(() => {
    push = (text, bad) => {
      const id = Date.now() + Math.random();
      setList((l) => [...l.slice(-3), { id, text, bad }]);
      setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), bad ? 8000 : 4000);
    };
  }, []);
  return (
    <div aria-live="polite" className="fixed right-4 bottom-4 z-50 flex max-w-sm flex-col gap-2">
      {list.map((t) => (
        <div
          key={t.id}
          role={t.bad ? 'alert' : 'status'}
          className={`ligne rounded-xl px-4 py-3 text-white shadow-xl backdrop-blur-md ${t.bad ? 'bg-alerte/95' : 'bg-canard-fonce/90'}`}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}
/** Exécute une action en bloquant le double-clic ; renvoie false en cas d'erreur (déjà affichée). */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, success?: string) => {
    if (busy) return false;
    setBusy(true);
    try {
      await fn();
      if (success) notify(success);
      return true;
    } catch (e) {
      fail(e);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
}

// --- Éléments
type Kind = 'plein' | 'trait' | 'danger' | 'lien';
const KINDS: Record<Kind, string> = {
  plein:
    'bg-canard text-white shadow-sm shadow-canard-nuit/25 hover:bg-canard-fonce hover:shadow-md px-3.5 py-2',
  trait:
    'border border-trait bg-white text-encre hover:border-canard hover:text-canard px-3.5 py-2',
  danger:
    'border border-alerte/40 bg-white text-alerte hover:bg-alerte hover:text-white px-3.5 py-2',
  lien: 'text-canard hover:underline',
};
export const Button = ({
  kind = 'plein',
  className = '',
  type = 'button',
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: Kind }) => (
  <button
    type={type}
    className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-medium disabled:opacity-50 ${kind === 'lien' ? 'transition-colors' : 'effet'} ${KINDS[kind]} ${className}`}
    {...p}
  />
);
export const Card = ({
  title,
  action,
  children,
  flush,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  flush?: boolean;
}) => (
  <section className="surface overflow-hidden rounded-xl">
    {title && (
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-trait px-4 py-2.5">
        <h2 className="font-semibold text-canard-fonce">{title}</h2>
        {action}
      </header>
    )}
    <div className={flush ? 'overflow-x-auto' : 'p-4'}>{children}</div>
  </section>
);
export const PageTitle = ({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: ReactNode;
  children?: ReactNode;
}) => (
  <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-canard-fonce">{title}</h1>
      {subtitle && <p className="mt-0.5 text-gris">{subtitle}</p>}
    </div>
    <div className="flex flex-wrap gap-2">{children}</div>
  </div>
);
const TONES = {
  canard: 'bg-canard-clair text-canard-fonce',
  gris: 'bg-fond text-gris',
  moutarde: 'bg-moutarde-clair text-encre border border-moutarde',
  alerte: 'bg-white text-alerte border border-alerte/40',
  plein: 'bg-canard text-white',
};
export const Badge = ({
  tone = 'gris',
  children,
}: {
  tone?: keyof typeof TONES;
  children: ReactNode;
}) => (
  <span
    className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${TONES[tone]}`}
  >
    {children}
  </span>
);
export const Progress = ({ value }: { value: number }) => (
  <span className="flex items-center gap-2">
    <span
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label="Avancement"
      className="h-1.5 w-20 overflow-hidden rounded bg-trait"
    >
      <span className="jauge block h-full rounded bg-canard" style={{ width: `${value}%` }} />
    </span>
    <span className="w-9 text-xs text-gris tabular-nums">{value} %</span>
  </span>
);
export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="p-6 text-center text-gris">{children}</p>
);
export function State({
  data,
  error,
  children,
}: {
  data: unknown;
  error?: ApiError;
  children: ReactNode;
}) {
  if (error && data === undefined)
    return (
      <div
        role="alert"
        className="rounded-lg border border-alerte/40 bg-white p-6 text-center text-alerte"
      >
        {error.status === 404 ? 'Élément introuvable, ou vous n’y avez pas accès.' : error.message}
      </div>
    );
  if (data === undefined)
    return (
      <div role="status" className="space-y-3">
        <span className="sr-only">Chargement…</span>
        <div className="attente h-8 w-56 rounded-lg" />
        <div className="attente h-24 rounded-xl" />
        <div className="attente h-56 rounded-xl" />
      </div>
    );
  return <>{children}</>;
}
export function Dialog({
  title,
  onClose,
  children,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      aria-label={title}
      className={`m-auto max-h-[90vh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl bg-white p-0 shadow-2xl backdrop:bg-canard-nuit/45 ${wide ? 'max-w-3xl' : 'max-w-lg'}`}
    >
      <header className="flex items-center justify-between border-b border-trait px-5 py-3">
        <h2 className="text-base font-semibold text-canard-fonce">{title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="text-gris hover:text-encre"
        >
          <X size={18} />
        </button>
      </header>
      <div className="p-5">{children}</div>
    </dialog>
  );
}

// --- Formulaires
export interface FieldDef {
  name: string;
  label: string;
  type?:
    | 'text'
    | 'date'
    | 'number'
    | 'email'
    | 'password'
    | 'textarea'
    | 'amount'
    | 'select'
    | 'checkbox';
  options?: [string, string][];
  required?: boolean;
  half?: boolean;
  hint?: string;
  max?: number;
  /** Hauteur d'une zone de texte. */
  rows?: number;
}
export type Values = Record<string, string | boolean>;
/** Champ simple ; un mot de passe peut être affiché le temps de le relire. */
function Input(p: InputHTMLAttributes<HTMLInputElement>) {
  const [shown, setShown] = useState(false);
  if (p.type !== 'password') return <input {...p} />;
  return (
    <span className="relative block">
      <input {...p} type={shown ? 'text' : 'password'} className={`${p.className} pr-11`} />
      <button
        type="button"
        aria-label={shown ? 'Masquer la saisie' : 'Afficher la saisie'}
        onClick={() => setShown(!shown)}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-gris hover:text-canard"
      >
        {shown ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}
      </button>
    </span>
  );
}
/** Formulaire décrit par ses champs. Les montants se saisissent avec ou sans espaces et partent en texte. */
export function Form({
  fields,
  initial = {},
  submit,
  onSubmit,
  onCancel,
}: {
  fields: FieldDef[];
  initial?: Values;
  submit: string;
  onSubmit: (v: Values) => Promise<unknown>;
  onCancel?: () => void;
}) {
  const base = useId();
  const { busy, run } = useAction();
  const handle = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const values: Values = {};
    for (const f of fields) {
      const v =
        f.type === 'checkbox' ? form.get(f.name) === 'on' : String(form.get(f.name) ?? '').trim();
      values[f.name] = f.type === 'amount' ? String(v).replace(/\s/g, '') : v;
    }
    void run(() => onSubmit(values));
  };
  return (
    <form onSubmit={handle} className="grid grid-cols-2 gap-x-4 gap-y-3">
      {fields.map((f) => {
        const id = `${base}-${f.name}`;
        const v = initial[f.name];
        const common = {
          id,
          name: f.name,
          required: f.required,
          className: 'champ',
          maxLength: f.max,
          'aria-describedby': f.hint ? `${id}-h` : undefined,
        };
        if (f.type === 'checkbox')
          return (
            <label key={f.name} className="col-span-2 flex items-center gap-2">
              <input
                type="checkbox"
                name={f.name}
                defaultChecked={!!v}
                className="size-4 accent-canard"
              />
              {f.label}
            </label>
          );
        return (
          <div key={f.name} className={f.half ? 'col-span-2 sm:col-span-1' : 'col-span-2'}>
            <label htmlFor={id} className="mb-1 block text-xs font-medium text-gris">
              {f.label}
              {f.required && <span className="text-alerte"> *</span>}
            </label>
            {f.type === 'select' ? (
              <select {...common} defaultValue={String(v ?? '')}>
                {!f.required || !v ? <option value="">—</option> : null}
                {f.options!.map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            ) : f.type === 'textarea' ? (
              <textarea {...common} rows={f.rows ?? 4} defaultValue={String(v ?? '')} />
            ) : (
              <Input
                {...common}
                type={f.type === 'amount' ? 'text' : (f.type ?? 'text')}
                inputMode={f.type === 'amount' ? 'numeric' : undefined}
                pattern={f.type === 'amount' ? '[0-9\\s]+' : undefined}
                title={f.type === 'amount' ? 'Montant entier en FCFA' : undefined}
                autoComplete={
                  f.type === 'password'
                    ? f.name === 'password'
                      ? 'current-password'
                      : 'new-password'
                    : undefined
                }
                defaultValue={String(v ?? '')}
              />
            )}
            {f.hint && (
              <p id={`${id}-h`} className="mt-1 text-xs text-gris">
                {f.hint}
              </p>
            )}
          </div>
        );
      })}
      <div className="col-span-2 mt-1 flex justify-end gap-2">
        {onCancel && (
          <Button kind="trait" onClick={onCancel}>
            Annuler
          </Button>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? 'Un instant…' : submit}
        </Button>
      </div>
    </form>
  );
}
/** Demande de motif obligatoire (réouverture, suppression). */
export const ReasonDialog = ({
  title,
  submit,
  hint = "Le motif est conservé dans la piste d'audit.",
  onClose,
  onSubmit,
}: {
  title: string;
  submit: string;
  hint?: string;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<unknown>;
}) => (
  <Dialog title={title} onClose={onClose}>
    <Form
      fields={[
        {
          name: 'reason',
          label: 'Motif (10 caractères au minimum)',
          type: 'textarea',
          required: true,
          max: 1000,
          hint,
        },
      ]}
      submit={submit}
      onCancel={onClose}
      onSubmit={(v) => onSubmit(String(v.reason))}
    />
  </Dialog>
);
export const orNull = (v: string | boolean | undefined) =>
  v === '' || v === undefined ? null : String(v);
