import { abs, ROLE_LABELS, type LeadLine, type MissionRole } from '@audit/shared';
import type { AuditLog } from '@prisma/client';
import ExcelJS from 'exceljs';

const TEAL = 'FF0F5E6B';
const NUMBER = '#,##0;[Red]-#,##0';
export interface LeadExport {
  mission: { fiscalYear: number; entity: { name: string } };
  groups: {
    code: string;
    label: string;
    lines: LeadLine[];
    comments: { account: string; text: string }[];
  }[];
}
/** Excel calcule en double précision : au-delà de 2^53 le montant est écrit en texte plutôt qu'arrondi. */
const num = (v: bigint): number | string =>
  abs(v) <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : v.toString();

function header(sheet: ExcelJS.Worksheet, row: number) {
  const r = sheet.getRow(row);
  r.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  r.eachCell((c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TEAL } }));
}
export async function leadWorkbook(data: LeadExport): Promise<Buffer> {
  const book = new ExcelJS.Workbook();
  for (const g of data.groups.filter((x) => x.lines.length)) {
    const s = book.addWorksheet(g.code, { views: [{ state: 'frozen', ySplit: 3 }] });
    s.columns = [
      { width: 12 },
      { width: 46 },
      { width: 18 },
      { width: 18 },
      { width: 18 },
      { width: 11 },
      { width: 13 },
      { width: 50 },
    ];
    s.addRow([`${g.code} — ${g.label}`]).font = { bold: true, size: 13 };
    s.addRow([
      `${data.mission.entity.name} — exercice ${data.mission.fiscalYear} (FCFA, crédits en négatif)`,
    ]);
    s.addRow(['Compte', 'Intitulé', 'N', 'N-1', 'Écart', 'Écart %', 'Significatif', 'Commentaire']);
    header(s, 3);
    for (const l of g.lines) {
      const n = s.rowCount + 1;
      s.addRow([
        l.account,
        l.label,
        num(l.current),
        num(l.previous),
        { formula: `C${n}-D${n}`, result: num(l.variation) as number },
        {
          formula: `IF(D${n}=0,"n.s.",E${n}/ABS(D${n}))`,
          result: l.variationBp === null ? 'n.s.' : Number(l.variationBp) / 10000,
        },
        l.significant ? 'Oui' : '',
        g.comments.find((c) => c.account === l.account)?.text ?? '',
      ]);
      if (l.significant) s.getCell(n, 7).font = { bold: true, color: { argb: 'FFB8860B' } };
    }
    const last = s.rowCount;
    const t = last + 1;
    const sum = (c: 'current' | 'previous') =>
      num(g.lines.reduce((a, l) => a + l[c], 0n)) as number;
    s.addRow([
      '',
      'Total du cycle',
      { formula: `SUM(C4:C${last})`, result: sum('current') },
      { formula: `SUM(D4:D${last})`, result: sum('previous') },
      { formula: `C${t}-D${t}`, result: sum('current') - sum('previous') },
    ]).font = { bold: true };
    for (const c of [3, 4, 5]) s.getColumn(c).numFmt = NUMBER;
    s.getColumn(6).numFmt = '0.00%';
    const note = g.comments.find((c) => c.account === '');
    if (note?.text) s.addRows([[], ['', `Commentaire du cycle : ${note.text}`]]);
  }
  if (!book.worksheets.length) book.addWorksheet('Vide').addRow(['Aucune balance importée']);
  return Buffer.from(await book.xlsx.writeBuffer());
}

export async function tableWorkbook(
  title: string,
  columns: string[],
  rows: (string | bigint | number)[][],
): Promise<Buffer> {
  const book = new ExcelJS.Workbook();
  const s = book.addWorksheet(title.slice(0, 31), { views: [{ state: 'frozen', ySplit: 1 }] });
  s.addRow(columns);
  header(s, 1);
  for (const r of rows) s.addRow(r.map((v) => (typeof v === 'bigint' ? num(v) : v)));
  s.columns.forEach((c, i) => {
    c.width = Math.min(
      60,
      Math.max(
        12,
        columns[i]!.length + 2,
        ...rows.slice(0, 200).map((r) => String(r[i]).length + 2),
      ),
    );
    if (rows.some((r) => typeof r[i] === 'bigint')) c.numFmt = NUMBER;
  });
  return Buffer.from(await book.xlsx.writeBuffer());
}
export const auditRows = (logs: AuditLog[], names: Record<string, string>) =>
  logs.map((l) => [
    Number(l.seq),
    l.at.toISOString(),
    names[l.userId ?? ''] ?? '',
    l.action,
    l.objectType,
    l.objectId ?? '',
    JSON.stringify(l.before ?? ''),
    JSON.stringify(l.after ?? ''),
    l.ip ?? '',
    l.hash,
  ]);
export const AUDIT_COLUMNS = [
  'N°',
  'Date (UTC)',
  'Utilisateur',
  'Action',
  'Objet',
  'Identifiant',
  'Avant',
  'Après',
  'IP',
  'Empreinte',
];
export const roleLabel = (r: string) => ROLE_LABELS[r as MissionRole] ?? r;
