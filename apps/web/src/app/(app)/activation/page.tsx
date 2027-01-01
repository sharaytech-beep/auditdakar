'use client';
import {
  CABINET_DOCUMENT_KINDS,
  CABINET_DOCUMENT_LABELS,
  TRIAL_DAYS,
  type CabinetDocumentKind,
  type CabinetStatus,
} from '@audit/shared';
import { Check, FileCheck2, FileUp } from 'lucide-react';
import { useRef } from 'react';
import { Button, Card, Form, notify, orNull, PageTitle, State, useAction } from '@/components/ui';
import { api, dateTime, post, put, useApi } from '@/lib/api';
import type { Plan } from '@/lib/types';

interface Registration {
  status: CabinetStatus;
  name: string;
  orderNumber: string | null;
  taxId: string | null;
  tradeRegister: string | null;
  address: string | null;
  phone: string | null;
  signatoryName: string | null;
  planId: string | null;
  reviewMessage: string | null;
  submittedAt: string | null;
  documents: { kind: CabinetDocumentKind; name: string; size: number }[];
  missing: string[];
}
const STEPS = ['Dossier', 'Analyse', 'Activation'];
const Steps = ({ current }: { current: number }) => (
  <ol className="mb-6 flex items-center gap-2 font-medium sm:gap-3">
    {STEPS.map((label, i) => (
      <li
        key={label}
        aria-current={i === current ? 'step' : undefined}
        className={`flex items-center gap-2 ${i <= current ? 'text-canard-fonce' : 'text-gris'}`}
      >
        {i > 0 && <span aria-hidden className="mr-1 h-px w-5 bg-gris/40 sm:w-12" />}
        <span
          className={`flex size-7 items-center justify-center rounded-full border-[1.5px] text-xs ${i < current ? 'border-canard bg-canard text-white' : i === current ? 'border-moutarde bg-moutarde text-canard-nuit' : 'border-dashed border-gris/50'}`}
        >
          {i < current ? <Check size={15} strokeWidth={3} aria-hidden /> : i + 1}
        </span>
        {label}
      </li>
    ))}
  </ol>
);

function Document({
  kind,
  file,
  onSent,
}: {
  kind: CabinetDocumentKind;
  file?: { name: string };
  onSent: () => Promise<void>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const { busy, run } = useAction();
  const label = CABINET_DOCUMENT_LABELS[kind];
  const Icon = file ? FileCheck2 : FileUp;
  return (
    <li className="flex flex-wrap items-center gap-3 border-b border-trait py-3 last:border-0">
      <Icon size={22} aria-hidden className={file ? 'text-canard' : 'text-gris'} />
      <span className="min-w-0 flex-1 basis-40">
        <span className="block font-medium">{label}</span>
        <span className="block truncate text-xs text-gris">
          {file?.name ?? 'Pas encore jointe'}
        </span>
      </span>
      <input
        ref={input}
        type="file"
        accept="application/pdf,image/png,image/jpeg"
        className="hidden"
        tabIndex={-1}
        aria-label={label}
        onChange={(e) => {
          const chosen = e.target.files?.[0];
          e.target.value = '';
          if (chosen)
            void run(async () => {
              const form = new FormData();
              form.append('file', chosen);
              await api(`/cabinet/registration/documents/${kind}`, { method: 'PUT', form });
              await onSent();
            }, 'Pièce enregistrée');
        }}
      />
      <Button kind="trait" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? 'Envoi…' : file ? 'Remplacer' : 'Joindre'}
      </Button>
    </li>
  );
}

export default function ActivationPage() {
  const { data: r, error, reload } = useApi<Registration>('/cabinet/registration');
  const { data: plans } = useApi<Plan[]>('/plans');
  const { busy, run } = useAction();
  return (
    <State data={r && plans} error={error}>
      {r && plans && (
        <div className="mx-auto max-w-3xl">
          <PageTitle
            title={
              {
                DOSSIER: 'Complétez votre dossier',
                COMPLEMENT: 'Il nous manque un élément',
                EN_ANALYSE: 'Votre dossier est en cours d’analyse',
                REFUSE: "Votre demande n'a pas été retenue",
                ACTIF: 'Votre cabinet est actif',
              }[r.status]
            }
            subtitle={r.name}
          />
          <Steps current={{ EN_ANALYSE: 1, ACTIF: 3, REFUSE: 1 }[r.status as string] ?? 0} />
          {r.reviewMessage && r.status !== 'ACTIF' && r.status !== 'EN_ANALYSE' && (
            <div className="mb-4 rounded-xl border border-moutarde bg-moutarde-clair px-4 py-3">
              <p className="font-semibold">Message de notre équipe</p>
              <p className="mt-1 whitespace-pre-line">{r.reviewMessage}</p>
            </div>
          )}
          {r.status === 'EN_ANALYSE' && (
            <Card>
              <p className="text-[15px] leading-relaxed">
                Dossier envoyé le {dateTime(r.submittedAt)}. Nous vérifions votre inscription à
                l&apos;Ordre et vos pièces. Vous recevrez un e-mail dès que votre compte sera actif
                ou s&apos;il manque un élément.
              </p>
              <p className="mt-3 text-gris">
                Votre essai gratuit de {TRIAL_DAYS} jours commencera à l&apos;activation.
              </p>
            </Card>
          )}
          {r.status === 'ACTIF' && (
            <Card>
              {/* Rechargement complet : le menu doit relire l'état du cabinet. */}
              <Button onClick={() => window.location.assign('/missions')}>
                Ouvrir mes dossiers
              </Button>
            </Card>
          )}
          {(r.status === 'DOSSIER' || r.status === 'COMPLEMENT') && (
            <div className="space-y-4">
              <Card title="Votre cabinet">
                <Form
                  submit="Enregistrer"
                  initial={{
                    name: r.name,
                    orderNumber: r.orderNumber ?? '',
                    taxId: r.taxId ?? '',
                    tradeRegister: r.tradeRegister ?? '',
                    address: r.address ?? '',
                    phone: r.phone ?? '',
                    signatoryName: r.signatoryName ?? '',
                    planId: r.planId ?? '',
                  }}
                  fields={[
                    { name: 'name', label: 'Raison sociale', required: true, half: true, max: 160 },
                    {
                      name: 'orderNumber',
                      label: "Numéro d'inscription à l'Ordre",
                      half: true,
                      max: 60,
                    },
                    { name: 'taxId', label: 'Numéro fiscal (NINEA)', half: true, max: 60 },
                    {
                      name: 'tradeRegister',
                      label: 'Registre du commerce (RCCM)',
                      half: true,
                      max: 60,
                    },
                    { name: 'address', label: 'Adresse', max: 300 },
                    { name: 'phone', label: 'Téléphone', half: true, max: 40 },
                    {
                      name: 'signatoryName',
                      label: "Nom de l'associé signataire",
                      half: true,
                      max: 120,
                    },
                    {
                      name: 'planId',
                      label: 'Formule souhaitée',
                      type: 'select',
                      options: plans.map((p) => [p.id, p.name]),
                      hint: "Vous pourrez en changer. Rien n'est à payer maintenant.",
                    },
                  ]}
                  onSubmit={async (v) => {
                    await put(
                      '/cabinet/registration',
                      Object.fromEntries(Object.entries(v).map(([k, x]) => [k, orNull(x)])),
                    );
                    notify('Informations enregistrées');
                    await reload();
                  }}
                />
              </Card>
              <Card title="Pièces à joindre">
                <ul className="-my-3">
                  {CABINET_DOCUMENT_KINDS.map((k) => (
                    <Document
                      key={k}
                      kind={k}
                      file={r.documents.find((d) => d.kind === k)}
                      onSent={reload}
                    />
                  ))}
                </ul>
                <p className="mt-4 text-xs text-gris">PDF, PNG ou JPEG, 5 Mo au plus par pièce.</p>
              </Card>
              <div className="surface flex flex-wrap items-center gap-4 rounded-xl p-4">
                <p className="min-w-0 flex-1 basis-60 text-gris">
                  {r.missing.length
                    ? `À compléter et enregistrer : ${r.missing.join(', ')}.`
                    : 'Votre dossier est complet. Après l’envoi, il ne pourra plus être modifié pendant l’analyse.'}
                </p>
                <button
                  type="button"
                  disabled={busy || r.missing.length > 0}
                  onClick={() =>
                    void run(async () => {
                      await post('/cabinet/registration/submit');
                      await reload();
                    }, 'Dossier envoyé')
                  }
                  className="bouton-moutarde effet min-h-10 px-5 disabled:opacity-50"
                >
                  Envoyer mon dossier
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </State>
  );
}
