'use client';
import type { FieldDef, Values } from './ui';
import { orNull } from './ui';
import type { Mission } from '@/lib/types';

export const MISSION_FIELDS: FieldDef[] = [
  { name: 'startsOn', label: "Début de l'exercice", type: 'date', required: true, half: true },
  { name: 'endsOn', label: "Fin de l'exercice", type: 'date', required: true, half: true },
  {
    name: 'materiality',
    label: 'Seuil de signification (FCFA)',
    type: 'amount',
    required: true,
    half: true,
  },
  {
    name: 'planningMateriality',
    label: 'Seuil de planification (FCFA)',
    type: 'amount',
    required: true,
    half: true,
  },
  {
    name: 'trivialThreshold',
    label: 'Anomalies insignifiantes (FCFA)',
    type: 'amount',
    required: true,
    half: true,
  },
  {
    name: 'variationPercent',
    label: 'Écart significatif à partir de (%)',
    type: 'number',
    required: true,
    half: true,
  },
  { name: 'planningOn', label: 'Planification', type: 'date', half: true },
  { name: 'interimOn', label: 'Intérim', type: 'date', half: true },
  { name: 'finalOn', label: 'Final', type: 'date', half: true },
  { name: 'reportOn', label: 'Rapport', type: 'date', half: true },
  {
    name: 'visaLevels',
    label: 'Circuit de visas',
    type: 'select',
    required: true,
    options: [
      ['2', 'Double : auditeur, chef de mission'],
      ['3', 'Triple : auditeur, chef de mission, associé'],
    ],
  },
  { name: 'eqcrRequired', label: 'Revue par un réviseur indépendant (EQCR)', type: 'checkbox' },
];
export const missionBody = (v: Values) => ({
  startsOn: v.startsOn,
  endsOn: v.endsOn,
  planningOn: orNull(v.planningOn),
  interimOn: orNull(v.interimOn),
  finalOn: orNull(v.finalOn),
  reportOn: orNull(v.reportOn),
  materiality: v.materiality,
  planningMateriality: v.planningMateriality,
  trivialThreshold: v.trivialThreshold,
  variationPercent: Number(v.variationPercent),
  visaLevels: Number(v.visaLevels),
  eqcrRequired: v.eqcrRequired,
});
export const missionValues = (m: Mission): Values => ({
  ...Object.fromEntries(
    (['startsOn', 'endsOn', 'planningOn', 'interimOn', 'finalOn', 'reportOn'] as const).map((k) => [
      k,
      m[k]?.slice(0, 10) ?? '',
    ]),
  ),
  materiality: m.materiality,
  planningMateriality: m.planningMateriality,
  trivialThreshold: m.trivialThreshold,
  variationPercent: String(m.variationPercent),
  visaLevels: String(m.visaLevels),
  eqcrRequired: m.eqcrRequired,
});
