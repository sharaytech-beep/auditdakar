'use client';
import { RotateCw } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Button, useAction } from './ui';

const LENGTH = 6;
const WAIT = 60;

/**
 * Code à six chiffres. Un seul vrai champ, transparent, recouvre les cases : le collage et le remplissage
 * automatique du téléphone restent ceux du navigateur. Le sixième chiffre lance la vérification.
 */
export function CodeForm({
  label,
  submit = 'Valider',
  onSubmit,
  onResend,
  resendNow = false,
}: {
  label: string;
  submit?: string;
  onSubmit: (code: string) => Promise<unknown>;
  onResend?: () => Promise<unknown>;
  /** Le premier envoi a échoué : pas d'attente avant de redemander un code. */
  resendNow?: boolean;
}) {
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState('');
  const [wrong, setWrong] = useState(false);
  const [wait, setWait] = useState(resendNow ? 0 : WAIT);
  const { busy, run } = useAction();
  useEffect(() => {
    if (!onResend || wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [onResend, wait]);

  const verify = async (value: string) => {
    if (value.length !== LENGTH) return;
    if (await run(() => onSubmit(value))) return;
    setWrong(true);
    setCode('');
    ref.current?.focus();
  };
  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        void verify(code);
      }}
    >
      <label htmlFor={id} className="mb-2.5 block text-xs font-medium text-gris">
        {label}
      </label>
      <div className={`cases relative ${wrong ? 'refus' : ''}`}>
        <input
          ref={ref}
          id={id}
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          required
          readOnly={busy}
          value={code}
          onChange={(e) => {
            const value = e.target.value.replace(/\D/g, '').slice(0, LENGTH);
            setWrong(false);
            setCode(value);
            if (value !== code) void verify(value);
          }}
          className="peer absolute inset-0 z-10 size-full cursor-text opacity-0"
        />
        <div aria-hidden className="grid grid-cols-[repeat(3,1fr)_0.4rem_repeat(3,1fr)] gap-2.5">
          {Array.from({ length: LENGTH }, (_, i) => (
            <span
              key={i}
              data-active={i === Math.min(code.length, LENGTH - 1) || undefined}
              className={`case ${wrong ? 'border-alerte/60' : code[i] ? 'border-canard/50' : 'border-trait'}`}
            >
              {code[i] && <b className="chiffre font-semibold">{code[i]}</b>}
            </span>
          ))}
        </div>
      </div>
      <Button type="submit" className="mt-8" disabled={busy || code.length !== LENGTH}>
        {busy ? 'Vérification…' : submit}
      </Button>
      {onResend && (
        <div className="mt-5 text-gris">
          <p>Rien reçu ? Regardez aussi dans les courriers indésirables.</p>
          <Button
            kind="lien"
            className="mt-1.5 disabled:text-gris disabled:no-underline disabled:opacity-100"
            disabled={busy || wait > 0}
            onClick={() =>
              void run(onResend).then((ok) => {
                if (!ok) return;
                setCode('');
                setWait(WAIT);
                ref.current?.focus();
              })
            }
          >
            <RotateCw size={14} aria-hidden />
            {wait > 0 ? `Renvoyer le code dans ${wait} s` : 'Renvoyer le code'}
          </Button>
        </div>
      )}
    </form>
  );
}
