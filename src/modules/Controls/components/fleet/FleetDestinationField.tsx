import React from 'react';
import { MapPin } from 'lucide-react';

interface FleetDestinationFieldProps {
  value: string;
  onChange: (value: string) => void;
}

export function extractOrderDestination(
  order?: { destination?: string; notes?: string; emergency_call_reason?: string } | null
): string {
  if (!order) return '';
  if (order.destination?.trim()) return order.destination.trim();
  const source = `${order.notes || ''} | ${order.emergency_call_reason || ''}`;
  const match = source.match(/Destino:\s*([^\n|]+)/i);
  return match?.[1]?.trim() || '';
}

export const FleetDestinationField: React.FC<FleetDestinationFieldProps> = ({ value, onChange }) => {
  return (
    <div className="pt-2 border-t border-amber-200/60 dark:border-amber-900/40">
      <label className="block text-xs font-black text-amber-950 dark:text-amber-200 mb-1 flex items-center gap-1.5">
        <MapPin size={14} className="text-amber-600" />
        <span>Destino / Itinerário da Viagem</span>
        <span className="text-[11px] font-normal text-neutral-500">(Opcional)</span>
      </label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Ex: Barra do Garças – MT, Zona Rural, Hospital Municipal..."
        className="w-full px-3.5 py-2.5 bg-white dark:bg-neutral-900 border border-amber-300 dark:border-amber-700 rounded-xl text-xs font-bold text-neutral-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500 shadow-sm"
      />
      <p className="text-[11px] text-neutral-500 mt-1 mb-0">
        Sai registrado na ordem digital e impresso nas 2 vias do canhoto de abastecimento.
      </p>
    </div>
  );
};
