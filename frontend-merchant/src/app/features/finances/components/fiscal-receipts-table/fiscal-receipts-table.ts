import { Component, computed, inject } from '@angular/core';
import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { matReceiptLongOutline, matPrintOutline } from '@ng-icons/material-symbols/outline';
import { BillingService } from '../../../../core/services/billing.service';
import { FiscalReceiptResponse } from '../../../../core/models/billing.models';
import { SkeletonTableComponent } from '../../../../shared/components/skeleton-loader';

@Component({
  selector: 'app-fiscal-receipts-table',
  standalone: true,
  imports: [CommonModule, CurrencyPipe, DatePipe, NgIcon, SkeletonTableComponent],
  providers: [
    provideIcons({
      matReceiptLongOutline,
      matPrintOutline,
    }),
  ],
  templateUrl: './fiscal-receipts-table.html',
})
export class FiscalReceiptsTable {
  readonly billingService = inject(BillingService);

  readonly page = computed(() => this.billingService.receiptsPage());
  readonly pageSize = computed(() => this.billingService.receiptsPageSize());
  readonly totalElements = computed(() => this.billingService.receiptsTotalElements());
  readonly totalPages = computed(() => this.billingService.receiptsTotalPages());
  readonly docTypeFilter = computed(() => this.billingService.receiptsDocTypeFilter());
  readonly isLoading = computed(() => this.billingService.isReceiptsLoading());
  readonly rangeStart = computed(() => (this.totalElements() === 0 ? 0 : this.page() * this.pageSize() + 1));
  readonly rangeEnd = computed(() => Math.min((this.page() + 1) * this.pageSize(), this.totalElements()));

  setDocTypeFilter(docType: string): void {
    this.billingService.loadReceipts(false, 0, this.pageSize(), docType).subscribe({ error: () => {} });
  }

  goToPage(targetPage: number): void {
    if (targetPage < 0 || targetPage >= this.totalPages() || this.isLoading()) return;
    this.billingService
      .loadReceipts(false, targetPage, this.pageSize(), this.docTypeFilter())
      .subscribe({ error: () => {} });
  }

  getBadgeClass(code: string): string {
    switch (code) {
      case '01':
        return 'bg-emerald-50 text-[#005141] border-emerald-200';
      case '03':
        return 'bg-sky-50 text-sky-800 border-sky-200';
      default:
        return 'bg-stone-100 text-stone-700 border-stone-200';
    }
  }

  printReceipt(receipt: FiscalReceiptResponse): void {
    const win = window.open('', '_blank', 'width=420,height=680');
    if (!win) return;

    const escapeHtml = (val: string | undefined | null) =>
      (val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const issuedDate = new Date(receipt.issuedAt).toLocaleString('es-PE');
    const isSunat = receipt.documentTypeCode === '01' || receipt.documentTypeCode === '03';
    const taxRows = isSunat
      ? Number(receipt.igvRate) === 0
        ? `<div class="row"><span>Op. NRUS / Exon.:</span><span>S/ ${Number(receipt.taxableAmount).toFixed(2)}</span></div>
  <div class="row"><span>IGV (0%):</span><span>S/ 0.00</span></div>`
        : `<div class="row"><span>Op. Gravada:</span><span>S/ ${Number(receipt.taxableAmount).toFixed(2)}</span></div>
  <div class="row"><span>IGV (${Number(receipt.igvRate).toFixed(0)}%):</span><span>S/ ${Number(receipt.igvAmount).toFixed(2)}</span></div>`
      : '';
    const subtitleHtml = isSunat
      ? `<div>${escapeHtml(receipt.emitterTaxIdType)}: ${escapeHtml(receipt.emitterTaxIdNumber || 'En formalización')} · Régimen ${escapeHtml(receipt.emitterTaxRegime)}</div>`
      : `<div>Documento interno · Sin valor tributario SUNAT</div>`;
    const footerText = isSunat
      ? 'Representación impresa de comprobante electrónico'
      : 'Documento interno - No válido para crédito fiscal';

    win.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(receipt.documentTypeName)} ${escapeHtml(receipt.fullNumber)}</title>
  <style>
    body { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; margin: 24px; color: #1c1917; font-size: 12px; }
    .center { text-align: center; }
    .title { font-size: 14px; font-weight: 700; margin-bottom: 4px; }
    .divider { border-top: 1px dashed #a8a29e; margin: 12px 0; }
    .row { display: flex; justify-content: space-between; margin: 4px 0; }
    .total { font-size: 14px; font-weight: 700; }
    @media print { body { margin: 8px; } }
  </style>
</head>
<body>
  <div class="center">
    <div class="title">${escapeHtml(receipt.emitterLegalName)}</div>
    ${subtitleHtml}
    <div class="divider"></div>
    <div class="title">${escapeHtml(receipt.documentTypeName.toUpperCase())}${isSunat ? ` (Cód. ${escapeHtml(receipt.documentTypeCode)})` : ''}</div>
    <div><strong>${escapeHtml(receipt.fullNumber)}</strong></div>
  </div>
  <div class="divider"></div>
  <div class="row"><span>Fecha emisión:</span><span>${escapeHtml(issuedDate)}</span></div>
  <div class="row"><span>Cliente:</span><span>${escapeHtml(receipt.customerName)}</span></div>
  <div class="row"><span>Doc. Cliente (${escapeHtml(receipt.customerDocType)}):</span><span>${escapeHtml(receipt.customerDocNumber || '—')}</span></div>
  <div class="divider"></div>
  ${taxRows}
  <div class="row total"><span>TOTAL:</span><span>S/ ${Number(receipt.totalAmount).toFixed(2)}</span></div>
  <div class="divider"></div>
  <div class="row"><span>Medio de pago:</span><span>${escapeHtml(receipt.paymentProvider || 'MERCADO_PAGO')}</span></div>
  ${receipt.providerPaymentId ? `<div class="row"><span>Ref. Pago:</span><span>${escapeHtml(receipt.providerPaymentId)}</span></div>` : ''}
  <div class="divider"></div>
  <div class="center">${escapeHtml(footerText)}</div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`);
    win.document.close();
  }
}
