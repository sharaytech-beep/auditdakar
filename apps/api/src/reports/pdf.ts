import { readFileSync } from 'node:fs';
import { Injectable, Logger, Module, OnModuleDestroy, Global } from '@nestjs/common';
import { formatAmount, formatPercent, type RichText } from '@audit/shared';
import { chromium, type Browser } from 'playwright-core';
import { CabinetsModule, CabinetsService } from '../cabinets/cabinets';
import { config } from '../core/config';
import type { LeadExport } from './excel';

export const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const frDate = (d?: Date | null) =>
  d ? d.toLocaleDateString('fr-FR', { timeZone: 'Africa/Dakar' }) : '—';
export const frDateTime = (d: Date) =>
  d.toLocaleString('fr-FR', { timeZone: 'Africa/Dakar', dateStyle: 'short', timeStyle: 'short' });

export const page = (
  title: string,
  subtitle: string,
  body: string,
) => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
body{font:10px Poppins,Arial,sans-serif;color:#26343a;margin:0}h1{font-size:17px;color:#0f5e6b;margin:0}h2{font-size:12px;color:#0f5e6b;border-bottom:1px solid #cfd8dc;padding-bottom:3px;margin:16px 0 6px}
header{height:42px;margin-bottom:8px}header img{max-height:42px;max-width:180px}
.sub{color:#64757c;margin:2px 0 12px}table{width:100%;border-collapse:collapse}th{background:#0f5e6b;color:#fff;text-align:left;font-weight:600}th,td{padding:4px 6px;border-bottom:1px solid #e3e9eb;vertical-align:top}
tr{break-inside:avoid}.n{text-align:right;white-space:nowrap}.t td{font-weight:700;background:#f2f5f6}.s{font-weight:700;color:#8a6508}p{margin:3px 0}</style></head><body><h1>${esc(title)}</h1><p class="sub">${esc(subtitle)}</p>${body}</body></html>`;
export const table = (head: string[], rows: string[][], numeric: number[] = []) => {
  const cls = (i: number) => (numeric.includes(i) ? ' class="n"' : '');
  if (!rows.length) return '<p>Néant.</p>';
  return `<table><thead><tr>${head.map((h, i) => `<th${cls(i)}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${cls(i)}>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
};
export const richHtml = (t: RichText) =>
  t.blocks
    .map((b) =>
      b.type === 'li'
        ? `<p>• ${esc(b.text)}</p>`
        : b.type === 'h' || b.bold
          ? `<p><b>${esc(b.text)}</b></p>`
          : `<p>${esc(b.text)}</p>`,
    )
    .join('') || '<p>—</p>';

export function leadHtml(d: LeadExport) {
  const body = d.groups
    .filter((g) => g.lines.length)
    .map((g) => {
      const total = (k: 'current' | 'previous' | 'variation') =>
        g.lines.reduce((s, l) => s + l[k], 0n);
      return `<h2>${esc(g.code)} — ${esc(g.label)}</h2><table><thead><tr><th>Compte</th><th>Intitulé</th><th class="n">N</th><th class="n">N-1</th><th class="n">Écart</th><th class="n">%</th></tr></thead><tbody>${g.lines
        .map(
          (l) =>
            `<tr><td>${esc(l.account)}</td><td>${esc(l.label)}</td><td class="n">${formatAmount(l.current)}</td><td class="n">${formatAmount(l.previous)}</td><td class="n${l.significant ? ' s' : ''}">${formatAmount(l.variation)}</td><td class="n${l.significant ? ' s' : ''}">${formatPercent(l.variationBp)}</td></tr>`,
        )
        .join(
          '',
        )}<tr class="t"><td></td><td>Total du cycle</td><td class="n">${formatAmount(total('current'))}</td><td class="n">${formatAmount(total('previous'))}</td><td class="n">${formatAmount(total('variation'))}</td><td></td></tr></tbody></table>${g.comments
        .filter((c) => c.text)
        .map((c) => `<p><b>${esc(c.account || 'Cycle')} :</b> ${esc(c.text)}</p>`)
        .join('')}`;
    });
  return page(
    'Feuilles maîtresses',
    `${d.mission.entity.name} — exercice ${d.mission.fiscalYear} — montants en FCFA, crédits en négatif`,
    body.join('') || '<p>Aucune balance importée.</p>',
  );
}

/** Police de la charte, incluse dans le document : aucun appel réseau, même rendu sur tous les serveurs. */
let fontFaces: string | undefined;
const poppins = () =>
  (fontFaces ??= [400, 600, 700]
    .map((weight) => {
      const file = require.resolve(
        `@fontsource/poppins/files/poppins-latin-${weight}-normal.woff2`,
      );
      return `@font-face{font-family:Poppins;font-weight:${weight};src:url(data:font/woff2;base64,${readFileSync(file).toString('base64')})}`;
    })
    .join(''));

@Injectable()
export class PdfService implements OnModuleDestroy {
  private readonly log = new Logger('PDF');
  private browser?: Promise<Browser>;
  constructor(private readonly cabinets: CabinetsService) {}
  private launch() {
    return (this.browser ??= chromium
      .launch({ executablePath: config().PDF_CHROMIUM_PATH })
      .then((b) => {
        b.on('disconnected', () => (this.browser = undefined));
        return b;
      })
      .catch((e: unknown) => {
        this.browser = undefined;
        this.log.error('Chromium introuvable : pnpm exec playwright install chromium');
        throw e;
      }));
  }
  /** Rendu sans script ni réseau : le contenu saisi ne peut rien charger. */
  async render(html: string): Promise<Buffer> {
    const ctx = await (await this.launch()).newContext({ javaScriptEnabled: false, offline: true });
    try {
      const p = await ctx.newPage();
      const { image } = await this.cabinets.logo();
      await p.setContent(
        html
          .replace('<style>', `<style>${poppins()}`)
          .replace(
            '<body>',
            image ? `<body><header><img src="${image}" alt=""></header>` : '<body>',
          ),
      );
      return Buffer.from(
        await p.pdf({
          format: 'A4',
          printBackground: true,
          margin: { top: '14mm', bottom: '16mm', left: '12mm', right: '12mm' },
          displayHeaderFooter: true,
          headerTemplate: '<span></span>',
          footerTemplate:
            '<div style="font-size:7px;width:100%;text-align:center;color:#64757c"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
        }),
      );
    } finally {
      await ctx.close();
    }
  }
  async onModuleDestroy() {
    await (await this.browser?.catch(() => undefined))?.close();
  }
}
@Global()
@Module({ imports: [CabinetsModule], providers: [PdfService], exports: [PdfService] })
export class PdfModule {}
