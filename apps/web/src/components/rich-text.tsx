'use client';
import type { RichText } from '@audit/shared';
import { Heading, List, Pilcrow } from 'lucide-react';

type Type = RichText['blocks'][number]['type'];
const parse = (text: string): RichText => ({
  blocks:
    text === ''
      ? []
      : text
          .split('\n')
          .map((l) =>
            l.startsWith('## ')
              ? { type: 'h', text: l.slice(3) }
              : l.startsWith('- ')
                ? { type: 'li', text: l.slice(2) }
                : { type: 'p', text: l },
          ),
});
const MARK: Record<Type, string> = { h: '## ', li: '- ', p: '' };
const print = (v: RichText) => v.blocks.map((b) => MARK[b.type] + b.text).join('\n');

/** Titres, listes et paragraphes. Le contenu reste des blocs de texte : aucun HTML n'est jamais stocké ni inséré. */
export function RichTextField({
  id,
  label,
  value,
  onChange,
  disabled,
}: {
  id: string;
  label: string;
  value: RichText;
  onChange: (v: RichText) => void;
  disabled: boolean;
}) {
  const setLine = (type: Type) => {
    const el = document.getElementById(id) as HTMLTextAreaElement;
    const text = print(value);
    const start = text.lastIndexOf('\n', el.selectionStart - 1) + 1;
    const line = text.slice(start).replace(/^(## |- )/, '');
    onChange(parse(text.slice(0, start) + MARK[type] + line));
    el.focus();
  };
  if (disabled)
    return (
      <div>
        <p className="mb-1 text-xs font-medium text-gris">{label}</p>
        <div className="space-y-1 rounded-md bg-fond p-3">
          {value.blocks.length ? (
            value.blocks.map((b, i) =>
              b.type === 'h' ? (
                <p key={i} className="font-semibold text-canard-fonce">
                  {b.text}
                </p>
              ) : b.type === 'li' ? (
                <p key={i} className="pl-3">
                  • {b.text}
                </p>
              ) : (
                <p key={i}>{b.text || '\u00a0'}</p>
              ),
            )
          ) : (
            <p className="text-gris">Non renseigné</p>
          )}
        </div>
      </div>
    );
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <label htmlFor={id} className="text-xs font-medium text-gris">
          {label}
        </label>
        <div className="flex gap-1">
          {(
            [
              ['h', Heading, 'Titre'],
              ['li', List, 'Liste'],
              ['p', Pilcrow, 'Texte'],
            ] as const
          ).map(([t, Icon, l]) => (
            <button
              key={t}
              type="button"
              title={l}
              aria-label={`${l} : ${label}`}
              onClick={() => setLine(t)}
              className="rounded border border-trait p-1 text-gris hover:border-canard hover:text-canard"
            >
              <Icon size={13} />
            </button>
          ))}
        </div>
      </div>
      <textarea
        id={id}
        rows={5}
        maxLength={50_000}
        className="champ"
        value={print(value)}
        onChange={(e) => onChange(parse(e.target.value))}
      />
    </div>
  );
}
