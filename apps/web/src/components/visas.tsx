import { ROLE_LABELS, type MissionRole } from '@audit/shared';

/** Une pastille par niveau du circuit ; pleine quand le visa est apposé. */
export const VisaDots = ({ done, circuit }: { done: number; circuit: MissionRole[] }) => (
  <span
    role="img"
    aria-label={`${done} visa(s) sur ${circuit.length}`}
    className="inline-flex gap-1"
  >
    {circuit.map((r, i) => (
      <span
        key={r}
        title={`${ROLE_LABELS[r]} : ${i < done ? 'visé' : 'à viser'}`}
        className={`size-2.5 rounded-full border ${i < done ? 'border-canard bg-canard' : 'border-gris/50 bg-white'}`}
      />
    ))}
  </span>
);
