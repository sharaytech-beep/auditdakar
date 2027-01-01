'use client';
import { Templates, type Template } from '@/components/templates';
import { PageTitle, State } from '@/components/ui';
import { useApi } from '@/lib/api';
import { useMe } from '@/lib/me';

export default function TemplatesPage() {
  const me = useMe();
  const { data, error, reload } = useApi<{
    cycles: { code: string; label: string }[];
    templates: Template[];
    ownTemplates: Template[];
  }>('/reference');
  return (
    <>
      <PageTitle
        title="Trames d'audit"
        subtitle="Diligences et questionnaires types, cycle par cycle"
      />
      <State data={data} error={error}>
        {data && (
          <Templates
            cycles={data.cycles}
            standard={data.templates}
            own={data.ownTemplates}
            canEdit={me.can('reference.manage')}
            onChange={reload}
          />
        )}
      </State>
    </>
  );
}
