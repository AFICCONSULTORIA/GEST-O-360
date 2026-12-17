import React, { useMemo, useState } from 'react';
import { Check, Printer, X } from 'lucide-react';
import { generateQrSvgSync } from '../../../utils/qrCodeGenerator';
import type { Institution } from '../../../types';
import { buildPublicEventQrUrl } from '../services/eventsQrService';
import type { EventQrCard, EventQrProject } from '../types';
import { EventBadgeIcon, getPersonInitials } from './EventBadgeIcon';

interface PrintQrCardsModalProps {
  isOpen: boolean;
  project: EventQrProject;
  cards: EventQrCard[];
  institution?: Institution | null;
  onClose: () => void;
}

function escapeHtml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const PrintQrCardsModal: React.FC<PrintQrCardsModalProps> = ({
  isOpen,
  project,
  cards,
  institution,
  onClose,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(() => cards.map((c) => c.id));

  const effectiveSelected = useMemo(() => {
    const validIds = new Set(cards.map((c) => c.id));
    const filtered = selectedIds.filter((id) => validIds.has(id));
    return filtered.length > 0 ? filtered : cards.map((c) => c.id);
  }, [cards, selectedIds]);

  const selectedCards = useMemo(
    () => cards.filter((c) => effectiveSelected.includes(c.id)),
    [cards, effectiveSelected]
  );

  if (!isOpen) return null;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handlePrint = () => {
    const printWindow = window.open('', '_blank', 'width=980,height=1200');
    if (!printWindow) return;

    const cta = escapeHtml(project.qr_call_to_action || 'Aponte a câmera: tem um recado só para você');

    // Agrupa 2 cartões por página A4 (igual ao PDF de referência)
    const pages: EventQrCard[][] = [];
    for (let i = 0; i < selectedCards.length; i += 2) {
      pages.push(selectedCards.slice(i, i + 2));
    }

    const pagesHtml = pages
      .map((pair) => {
        const cardsHtml = pair
          .map((card) => {
            const url = buildPublicEventQrUrl(project.slug, card.slug, institution);
            const qrSvg = generateQrSvgSync(url, 150);
            const color = card.theme_color || project.accent_color || '#2563eb';
            const avatarBlock = card.avatar_url
              ? `<img src="${escapeHtml(card.avatar_url)}" alt="${escapeHtml(card.person_name)}" style="width:100%;height:100%;object-fit:cover;object-position:top center;display:block;" />`
              : `<div style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,${color}ee,${color}99);color:#ffffff;font-size:64px;font-weight:900;letter-spacing:-0.03em;">${escapeHtml(getPersonInitials(card.person_name))}</div>`;

            return `
              <div class="card-row">
                <div class="card-left">
                  ${avatarBlock}
                </div>
                <div class="card-right">
                  <div>
                    <h1 class="creative-title">${escapeHtml(card.creative_title || card.person_name)}</h1>
                    <p class="tagline">${escapeHtml(card.tagline || '')}</p>
                    <div class="person-block">
                      <div class="person-name">${escapeHtml(card.person_name)}</div>
                      <div class="person-role">${escapeHtml(card.role_title || '')}</div>
                    </div>
                  </div>
                  <div class="qr-row">
                    <div class="qr-box">${qrSvg}</div>
                    <div class="qr-cta">${cta}</div>
                  </div>
                </div>
              </div>
            `;
          })
          .join('<div class="cut-line"></div>');

        return `<section class="a4-page">${cardsHtml}</section>`;
      })
      .join('');

    printWindow.document.open();
    printWindow.document.write(`<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Cartões QR Code — ${escapeHtml(project.title)}</title>
  <style>
    @page { size: A4 portrait; margin: 0; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      background: #e5e7eb;
      color: #171717;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .a4-page {
      width: 210mm;
      height: 297mm;
      margin: 12px auto;
      background: #ffffff;
      display: flex;
      flex-direction: column;
      page-break-after: always;
      overflow: hidden;
      box-shadow: 0 10px 30px rgba(0,0,0,0.12);
    }
    .a4-page:last-child { page-break-after: auto; }
    .card-row {
      flex: 1;
      display: grid;
      grid-template-columns: 48% 52%;
      min-height: 0;
    }
    .cut-line {
      border-top: 1.5px dashed #cbd5e1;
      width: 100%;
    }
    .card-left {
      position: relative;
      overflow: hidden;
      background: #f1f5f9;
    }
    .card-right {
      padding: 12mm 10mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      background: #ffffff;
    }
    .creative-title {
      margin: 0;
      font-size: 28pt;
      line-height: 1.05;
      font-weight: 900;
      color: #18181b;
    }
    .tagline {
      margin: 4mm 0 0 0;
      font-size: 11.5pt;
      color: #3f3f46;
      font-weight: 500;
    }
    .person-block {
      margin-top: 8mm;
    }
    .person-name {
      font-size: 18pt;
      font-weight: 800;
      color: #18181b;
    }
    .person-role {
      margin-top: 1.5mm;
      font-size: 11pt;
      color: #52525b;
      font-weight: 500;
    }
    .qr-row {
      display: flex;
      align-items: center;
      gap: 6mm;
      margin-top: 6mm;
    }
    .qr-box {
      padding: 2mm;
      background: #ffffff;
      border-radius: 6px;
      flex-shrink: 0;
    }
    .qr-cta {
      font-size: 11.5pt;
      line-height: 1.35;
      font-weight: 700;
      color: #18181b;
    }
    @media print {
      body { background: #ffffff; }
      .a4-page { margin: 0; box-shadow: none; }
    }
  </style>
</head>
<body>
  ${pagesHtml}
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 250);
    };
  </script>
</body>
</html>`);
    printWindow.document.close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-neutral-900 rounded-3xl border border-neutral-200 dark:border-neutral-800 shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-neutral-100 dark:border-neutral-800 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-black text-neutral-900 dark:text-neutral-100">
              Imprimir Cartões com QR Code (A4 — 2 por página)
            </h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Layout pronto para corte e impressão no estilo do seu projeto ({selectedCards.length} selecionado{selectedCards.length !== 1 ? 's' : ''})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              Selecione quem incluir na impressão
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds(cards.map((c) => c.id))}
                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Selecionar todos
              </button>
              <span className="text-neutral-300">|</span>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-xs font-bold text-neutral-500 hover:underline"
              >
                Limpar
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {cards.map((card) => {
              const checked = selectedIds.includes(card.id);
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => toggleSelect(card.id)}
                  className={`flex items-center gap-3 p-3 rounded-2xl border text-left transition-all ${
                    checked
                      ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/30'
                      : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800/50'
                  }`}
                >
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: card.theme_color }}
                  >
                    <EventBadgeIcon icon={card.badge_icon} size={17} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-neutral-900 dark:text-neutral-100 truncate">
                      {card.person_name}
                    </p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                      {card.creative_title || card.role_title}
                    </p>
                  </div>
                  <div
                    className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                      checked
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'border-neutral-300 dark:border-neutral-600'
                    }`}
                  >
                    {checked && <Check size={13} />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-sm font-semibold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
          >
            Fechar
          </button>
          <button
            type="button"
            onClick={handlePrint}
            disabled={selectedCards.length === 0}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-neutral-900 dark:bg-white dark:text-neutral-950 hover:opacity-90 shadow-lg disabled:opacity-50"
          >
            <Printer size={16} />
            Imprimir / Salvar PDF ({Math.ceil(selectedCards.length / 2)} pág.)
          </button>
        </div>
      </div>
    </div>
  );
};
