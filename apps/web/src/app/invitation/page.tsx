'use client';
import { AuthFrame } from '@/components/auth-frame';
import { Form } from '@/components/ui';
import { ApiError, post } from '@/lib/api';

export default function InvitationPage() {
  return (
    <AuthFrame
      title="Créer votre compte"
      description="Votre cabinet vous a invité. Choisissez votre mot de passe pour commencer."
    >
      <Form
        fields={[
          { name: 'fullName', label: 'Nom complet', required: true, max: 120 },
          {
            name: 'newPassword',
            label: 'Mot de passe',
            type: 'password',
            required: true,
            hint: '12 caractères au minimum. Si vous avez déjà un compte, saisissez son mot de passe actuel.',
          },
        ]}
        submit="Créer mon compte"
        onSubmit={async (v) => {
          const token = window.location.hash.slice(1);
          if (token.length < 32)
            throw new ApiError(
              400,
              'LIEN',
              "Lien incomplet : ouvrez-le depuis l'e-mail d'invitation",
            );
          await post('/auth/invitation', { token, fullName: v.fullName, password: v.newPassword });
          window.location.assign('/connexion');
        }}
      />
    </AuthFrame>
  );
}
