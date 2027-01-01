'use client';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Card, Empty, PageTitle, State, useAction } from '@/components/ui';
import { api, dateTime, useApi } from '@/lib/api';
import type { Member } from '@/lib/types';

interface Log {
  id: string;
  seq: string;
  at: string;
  userName: string | null;
  action: string;
  objectType: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  ip: string | null;
  hash: string;
}
const OBJECTS: Record<string, string> = {
  worksheets: 'Feuille',
  procedures: 'Diligence',
  question_answers: 'Questionnaire',
  visas: 'Visa',
  review_notes: 'Note de revue',
  note_replies: 'Réponse',
  documents: 'Pièce',
  missions: 'Mission',
  mission_members: 'Équipe',
  entities: 'Client',
  mandates: 'Mandat',
  balances: 'Balance',
  balance_lines: 'Rattachement',
  anomalies: 'Anomalie',
  cabinet_members: 'Utilisateur',
  cabinets: 'Cabinet',
  permanent_items: 'Dossier permanent',
  lead_comments: 'Commentaire',
  cross_refs: 'Référence',
  cabinet_cycle_rules: 'Règle de cycle',
  cabinet_templates: 'Trame du cabinet',
  users: 'Compte',
  audit_log: "Piste d'audit",
  jobs: 'Export',
  invitations: 'Invitation',
  cabinet_documents: "Pièce du dossier d'inscription",
  payments: 'Paiement',
};
const OPS: Record<string, string> = {
  insert: 'création',
  update: 'modification',
  delete: 'suppression',
};
const EVENTS: Record<string, string> = {
  'session.connexion': 'Connexion',
  'session.deconnexion': 'Déconnexion',
  'session.echec': 'Échec de connexion',
  'session.verrouillage': 'Compte verrouillé',
  'deux_fa.activation': 'Double authentification activée',
  'deux_fa.reinitialisation': 'Double authentification réinitialisée',
  'compte.email': 'Adresse e-mail changée',
  'compte.mot_de_passe': 'Mot de passe changé',
  'compte.super_admin': 'Super administrateur créé',
  'invitation.envoi': 'Invitation envoyée',
  'cabinet.inscription': 'Inscription du cabinet',
  'cabinet.decision': "Décision sur l'inscription du cabinet",
  'feuille.suppression': 'Feuille supprimée (motif)',
  'piece.apercu': 'Pièce : aperçu',
  'piece.telechargement': 'Pièce : téléchargement',
  'export.dossier': 'Export du dossier',
  'export.feuilles_maitresses': 'Export des feuilles maîtresses',
  'export.piste_audit': "Export de la piste d'audit",
  'export.synthese': 'Export de la synthèse',
  'export.telechargement': "Téléchargement d'un export",
  'mission.report': "Report vers l'exercice suivant",
};
const label = (l: Log) => {
  const op = OPS[l.action.split('.')[1] ?? ''];
  return op ? `${OBJECTS[l.objectType] ?? l.objectType} : ${op}` : (EVENTS[l.action] ?? l.action);
};
const FILTERS: [string, string][] = [
  ['', 'Toutes les actions'],
  ['session.', 'Connexions'],
  ['visas.', 'Visas'],
  ['worksheets.', 'Feuilles'],
  ['procedures.', 'Diligences'],
  ['documents.', 'Pièces'],
  ['piece.', 'Téléchargements'],
  ['export.', 'Exports'],
  ['.delete', 'Suppressions'],
];
export default function JournalPage() {
  const [f, setF] = useState({ action: '', userId: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const query = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const { data, error } = useApi<{ total: number; pageSize: number; rows: Log[] }>(
    `/audit?page=${page}&${query}`,
  );
  const { data: members } = useApi<Member[]>('/cabinet/members');
  const [check, setCheck] = useState<{
    ok: boolean;
    total: number;
    brokenSeq: string | null;
    reason: string | null;
  }>();
  const { busy, run } = useAction();
  const set = (x: Partial<typeof f>) => {
    setF({ ...f, ...x });
    setPage(1);
  };
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / (data?.pageSize ?? 50)));
  return (
    <>
      <PageTitle
        title="Piste d'audit"
        subtitle="Journal en ajout seul : personne ne peut le modifier ni l'effacer"
      >
        <Button
          kind="trait"
          disabled={busy}
          onClick={() => void run(async () => setCheck(await api('/audit/verify')))}
        >
          {busy ? 'Vérification…' : "Vérifier l'intégrité"}
        </Button>
        <a
          href={`/api/v1/audit/export?${query}`}
          className="inline-flex items-center gap-1.5 rounded-md border border-trait bg-white px-3 py-2 font-medium hover:border-canard hover:text-canard"
        >
          <Download size={14} aria-hidden />
          Excel
        </a>
      </PageTitle>
      {check && (
        <p
          role="status"
          className={`mb-3 rounded-md border bg-white px-4 py-3 ${check.ok ? 'border-canard' : 'border-alerte text-alerte'}`}
        >
          {check.ok
            ? `Chaîne d'empreintes intacte : ${check.total} événements vérifiés.`
            : `Rupture détectée à la ligne ${check.brokenSeq} : ${check.reason}.`}
        </p>
      )}
      <div className="mb-3 flex flex-wrap gap-2">
        <select
          aria-label="Action"
          className="champ max-w-48"
          value={f.action}
          onChange={(e) => set({ action: e.target.value })}
        >
          {FILTERS.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
        <select
          aria-label="Utilisateur"
          className="champ max-w-56"
          value={f.userId}
          onChange={(e) => set({ userId: e.target.value })}
        >
          <option value="">Tous les utilisateurs</option>
          {members?.map((m) => (
            <option key={m.userId} value={m.userId}>
              {m.fullName}
            </option>
          ))}
        </select>
        <input
          type="date"
          aria-label="Du"
          className="champ max-w-40"
          value={f.from}
          onChange={(e) => set({ from: e.target.value })}
        />
        <input
          type="date"
          aria-label="Au"
          className="champ max-w-40"
          value={f.to}
          onChange={(e) => set({ to: e.target.value })}
        />
      </div>
      <State data={data} error={error}>
        <Card flush>
          {data?.rows.length ? (
            <table className="tableau">
              <thead>
                <tr>
                  <th>N°</th>
                  <th>Date</th>
                  <th>Utilisateur</th>
                  <th>Action</th>
                  <th>Détail</th>
                  <th>IP</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((l) => (
                  <tr key={l.id}>
                    <td className="tabular-nums">{l.seq}</td>
                    <td className="whitespace-nowrap">{dateTime(l.at)}</td>
                    <td>{l.userName ?? '—'}</td>
                    <td>
                      {l.action.endsWith('.delete') ? (
                        <Badge tone="alerte">{label(l)}</Badge>
                      ) : (
                        label(l)
                      )}
                    </td>
                    <td>
                      {l.before || l.after ? (
                        <details>
                          <summary className="text-canard">Voir</summary>
                          <pre className="mt-1 max-w-lg overflow-x-auto rounded bg-fond p-2 text-[11px] whitespace-pre-wrap">
                            {l.before && `Avant : ${JSON.stringify(l.before, null, 1)}\n`}
                            {l.after && `Après : ${JSON.stringify(l.after, null, 1)}`}
                            {`\nEmpreinte : ${l.hash}`}
                          </pre>
                        </details>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>{l.ip || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>Aucun événement.</Empty>
          )}
        </Card>
        <div className="mt-3 flex items-center justify-end gap-3">
          <span className="text-gris">
            Page {page} sur {pages} · {data?.total} événements
          </span>
          <Button kind="trait" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Précédente
          </Button>
          <Button kind="trait" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Suivante
          </Button>
        </div>
      </State>
    </>
  );
}
