'use client';
import { useState } from 'react';
import { post } from '@/lib/api';
import { Button, Form, useAction } from './ui';

export function TotpSetup({ onDone }: { onDone: (codes: string[]) => void }) {
  const [setup, setSetup] = useState<{ secret: string; qrCode: string }>();
  const { busy, run } = useAction();
  if (!setup)
    return (
      <div className="space-y-4">
        <p className="text-gris">
          Installez Google Authenticator ou Microsoft Authenticator sur votre téléphone, puis
          affichez le QR code à scanner.
        </p>
        <Button
          className="w-full"
          disabled={busy}
          onClick={() => void run(async () => setSetup(await post('/auth/2fa/totp/setup')))}
        >
          Afficher le QR code
        </Button>
      </div>
    );
  return (
    <div className="space-y-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={setup.qrCode}
        alt="QR code à scanner avec l'application Authenticator"
        width={200}
        height={200}
        className="mx-auto"
      />
      <p className="text-center text-xs text-gris">
        Saisie manuelle :{' '}
        <code className="font-medium break-all text-encre">
          {setup.secret.match(/.{1,4}/g)?.join(' ')}
        </code>
      </p>
      <Form
        fields={[
          {
            name: 'code',
            label: "Code à 6 chiffres affiché par l'application",
            required: true,
            max: 6,
          },
        ]}
        submit="Activer"
        onSubmit={async (v) =>
          onDone((await post<{ backupCodes: string[] }>('/auth/2fa/totp/confirm', v)).backupCodes)
        }
      />
    </div>
  );
}
export const BackupCodes = ({ codes, onDone }: { codes: string[]; onDone: () => void }) => (
  <div className="space-y-4">
    <p className="border-l-2 border-moutarde pl-3">
      Notez ces codes et gardez-les en lieu sûr : ils ne seront plus affichés. Chacun sert une seule
      fois si vous perdez votre téléphone.
    </p>
    <ul className="grid grid-cols-2 gap-1 rounded bg-fond p-3 font-mono">
      {codes.map((c) => (
        <li key={c}>{c}</li>
      ))}
    </ul>
    <Button className="w-full" onClick={onDone}>
      J&apos;ai noté mes codes
    </Button>
  </div>
);
