'use client';
import { ArrowRight, MessageCircleQuestion, SendHorizontal, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { findTopic, TOPICS, whatsappLink, type Topic } from '@/lib/help';
import { DemoLink, useLoginOptions } from './demo';
import { Logo } from './logo';

const WhatsApp = ({ size }: { size: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden>
    <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35M12.04 21.5h-.01a9.43 9.43 0 0 1-4.8-1.32l-.35-.2-3.57.93.95-3.48-.22-.36a9.4 9.4 0 0 1-1.44-5.02c0-5.2 4.24-9.44 9.45-9.44a9.38 9.38 0 0 1 9.43 9.45c0 5.2-4.24 9.44-9.44 9.44m8.03-17.47A11.27 11.27 0 0 0 12.04.7C5.78.7.69 5.79.69 12.05c0 2 .52 3.95 1.52 5.67L.6 23.6l6.02-1.58a11.33 11.33 0 0 0 5.42 1.38h.01c6.25 0 11.35-5.09 11.35-11.35 0-3.03-1.18-5.88-3.33-8.02" />
  </svg>
);
const HELLO = "Bonjour, je souhaite des informations sur la plateforme d'audit.";

interface Entry {
  asked: string;
  topic?: Topic;
}
/** Inscription fermée sur ce serveur : on oriente vers l'équipe, sans lien vers le formulaire. */
const closed = (t: Topic): Topic => ({
  ...t,
  answer: "L'inscription en ligne n'est pas encore ouverte. Notre équipe vous répond sur WhatsApp.",
  link: undefined,
});
/** Aide de la page d'accueil : questions préparées, sans intelligence artificielle ni service extérieur. */
export function HelpDock() {
  const [open, setOpen] = useState(false);
  const signup = useLoginOptions()?.signup;
  const [talk, setTalk] = useState<Entry[]>([]);
  const [text, setText] = useState('');
  const button = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLLIElement>(null);
  const ask = (asked: string, topic = findTopic(asked)) => setTalk((t) => [...t, { asked, topic }]);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  useEffect(() => {
    if (open) field.current?.focus({ preventScroll: true });
  }, [open]);
  // Accolades nécessaires : Chrome renvoie désormais une promesse, que React prendrait pour un nettoyage.
  useEffect(() => {
    void end.current?.scrollIntoView({ block: 'nearest' });
  }, [talk]);
  const left = TOPICS.filter((t) => !talk.some((e) => e.topic === t));
  return (
    <div className="fixed right-4 bottom-4 z-40 flex flex-col items-end gap-3 text-[15px] sm:right-6 sm:bottom-6">
      {open && (
        <section
          role="dialog"
          aria-label="Assistant"
          onKeyDown={(e) => e.key === 'Escape' && close()}
          className="flottant flex h-[min(34rem,calc(100dvh-7.5rem))] w-[min(23.5rem,calc(100vw-2rem))] flex-col overflow-hidden !rounded-2xl"
        >
          <header className="flex flex-none items-center gap-3 border-b border-trait px-4 py-3.5">
            <Logo className="size-9 flex-none" />
            <p className="flex-1 leading-tight">
              <span className="block font-semibold text-canard-fonce">Une question ?</span>
              <span className="text-xs text-gris">Réponses automatiques</span>
            </p>
            <button
              type="button"
              aria-label="Fermer l'assistant"
              onClick={close}
              className="rounded-lg p-2 text-gris hover:bg-canard-clair hover:text-canard-fonce"
            >
              <X size={18} aria-hidden />
            </button>
          </header>
          <ol
            aria-live="polite"
            className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-4"
          >
            <li>Bonjour ! Écrivez votre question ou choisissez un sujet.</li>
            {talk
              .map((e) =>
                e.topic?.link?.href === '/inscription' && !signup
                  ? { ...e, topic: closed(e.topic) }
                  : e,
              )
              .map((e, i) => (
                <li key={i} ref={i === talk.length - 1 ? end : undefined} className="space-y-3">
                  <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-canard px-3.5 py-2 text-white">
                    {e.asked}
                  </p>
                  <div className="ligne border-l-2 border-canard/30 pl-3.5 leading-relaxed">
                    <p>
                      {e.topic?.answer ??
                        "Je n'ai pas la réponse. Notre équipe peut vous répondre sur WhatsApp."}
                    </p>
                    <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-semibold text-canard">
                      {e.topic?.link && (
                        <a
                          href={e.topic.link.href}
                          className="inline-flex items-center gap-1.5 hover:underline"
                        >
                          {e.topic.link.label} <ArrowRight size={15} aria-hidden />
                        </a>
                      )}
                      {e.topic?.demo && (
                        <DemoLink className="inline-flex items-center gap-1.5 hover:underline" />
                      )}
                      {!e.topic?.link && !e.topic?.demo && (
                        <a
                          href={whatsappLink(`Bonjour, ${e.asked}`)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 hover:underline"
                        >
                          <WhatsApp size={15} /> Écrire sur WhatsApp
                        </a>
                      )}
                    </p>
                  </div>
                </li>
              ))}
            {left.length > 0 && (
              <li className="flex flex-wrap gap-2 pt-1">
                {left.slice(0, talk.length ? 3 : 6).map((t) => (
                  <button
                    key={t.question}
                    type="button"
                    onClick={() => ask(t.question, t)}
                    className="rounded-full border border-canard/30 px-3 py-1.5 text-left text-sm font-medium text-canard transition-colors hover:border-canard hover:bg-canard-clair"
                  >
                    {t.question}
                  </button>
                ))}
              </li>
            )}
          </ol>
          <form
            className="flex flex-none items-center gap-2 border-t border-trait p-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!text.trim()) return;
              ask(text.trim());
              setText('');
            }}
          >
            <input
              ref={field}
              value={text}
              maxLength={200}
              onChange={(e) => setText(e.target.value)}
              aria-label="Votre question"
              placeholder="Votre question"
              className="champ min-h-11 min-w-0 flex-1 !text-base"
            />
            <button
              type="submit"
              aria-label="Envoyer"
              className="flex size-11 flex-none items-center justify-center rounded-lg bg-canard text-white transition-colors hover:bg-canard-fonce"
            >
              <SendHorizontal size={18} aria-hidden />
            </button>
          </form>
        </section>
      )}
      <div className="flex items-center gap-3">
        <a
          href={whatsappLink(HELLO)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Écrire sur WhatsApp"
          title="Écrire sur WhatsApp"
          className="rond bg-[#128c4a]"
        >
          <WhatsApp size={27} />
        </a>
        <button
          ref={button}
          type="button"
          aria-expanded={open}
          onClick={() => (open ? close() : setOpen(true))}
          className="rond gap-2.5 bg-canard sm:w-auto sm:px-5"
        >
          {open ? <X size={24} aria-hidden /> : <MessageCircleQuestion size={24} aria-hidden />}
          <span className="sr-only font-semibold sm:not-sr-only">
            {open ? 'Fermer' : 'Une question ?'}
          </span>
        </button>
      </div>
    </div>
  );
}
