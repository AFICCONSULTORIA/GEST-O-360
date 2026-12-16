import React, { useEffect, useState } from 'react';
import { Coffee, Zap } from 'lucide-react';
import './MaintenanceFunnyScene.css';

const FUNNY_QUOTES = [
  'Apertando os parafusos que estavam sobrando...',
  'A barra chegou em 99% e voltou pro 12%... calma que vai!',
  'Dando um cafezinho pro servidor acordar ☕',
  'Prometemos que não foi o estagiário 👀',
  'Calibrando as engrenagens na base da chave inglesa 🔧',
  'Convencendo o banco de dados a colaborar...',
  'Modo turbo ativado com 100% de cafeína ⚡',
];

interface MaintenanceFunnySceneProps {
  compact?: boolean;
}

export const MaintenanceFunnyScene: React.FC<MaintenanceFunnySceneProps> = ({ compact = false }) => {
  const [coffeeCount, setCoffeeCount] = useState(0);
  const [quoteIdx, setQuoteIdx] = useState(0);
  const [isTurbo, setIsTurbo] = useState(false);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setQuoteIdx((prev) => (prev + 1) % FUNNY_QUOTES.length);
    }, 4200);
    return () => window.clearInterval(interval);
  }, []);

  const handleGiveCoffee = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setCoffeeCount((prev) => prev + 1);
    setQuoteIdx((prev) => (prev + 1) % FUNNY_QUOTES.length);
    setIsTurbo(true);
    window.setTimeout(() => setIsTurbo(false), 1800);
  };

  return (
    <div
      className={`g360-maint-stage ${isTurbo ? 'is-turbo' : ''} ${compact ? 'is-compact' : ''}`}
      onClick={() => handleGiveCoffee()}
      role="img"
      aria-label="Animação divertida de técnico com chave inglesa, servidor tremendo e caneca de café"
      title="Clique para dar café ao técnico!"
    >
      <svg className="g360-maint-svg" viewBox="0 0 380 230" fill="none" xmlns="http://www.w3.org/2000/svg">
        {/* Sombra no chão */}
        <ellipse cx="195" cy="210" rx="148" ry="12" fill="#061e21" fillOpacity="0.55" />

        {/* Engrenagens girando à direita */}
        <g className="g360-m-gear-big">
          <circle cx="292" cy="118" r="24" fill="#F59E0B" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <rect
              key={deg}
              x="287"
              y="87"
              width="10"
              height="12"
              rx="3"
              fill="#F59E0B"
              transform={`rotate(${deg} 292 118)`}
            />
          ))}
          <circle cx="292" cy="118" r="10" fill="#0e3d42" />
        </g>

        <g className="g360-m-gear-small">
          <circle cx="326" cy="146" r="15" fill="#FCD34D" />
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <rect
              key={deg}
              x="322.5"
              y="126"
              width="7"
              height="9"
              rx="2"
              fill="#FCD34D"
              transform={`rotate(${deg} 326 146)`}
            />
          ))}
          <circle cx="326" cy="146" r="6" fill="#0e3d42" />
        </g>

        {/* Nuvens de fumaça cartoon saindo do servidor */}
        <g className="g360-m-puff-1">
          <circle cx="172" cy="70" r="10" fill="#E2E8F0" fillOpacity="0.7" />
          <circle cx="182" cy="66" r="7" fill="#F8FAFC" fillOpacity="0.65" />
        </g>
        <g className="g360-m-puff-2">
          <circle cx="198" cy="64" r="12" fill="#E2E8F0" fillOpacity="0.65" />
        </g>
        <g className="g360-m-puff-3">
          <circle cx="222" cy="70" r="9" fill="#CBD5E1" fillOpacity="0.6" />
        </g>

        {/* Servidor / Computador Central Gestão 360 */}
        <g className="g360-m-server">
          {/* Base do monitor */}
          <rect x="176" y="182" width="38" height="18" rx="4" fill="#1E293B" />
          <rect x="158" y="196" width="74" height="10" rx="5" fill="#334155" />

          {/* Carcaça */}
          <rect x="132" y="76" width="126" height="110" rx="16" fill="#1E293B" stroke="#475569" strokeWidth="3" />
          {/* Tela */}
          <rect x="142" y="86" width="106" height="74" rx="10" fill="#FAF9F6" />

          {/* Olhinhos tontos / suando na tela */}
          {isTurbo ? (
            <>
              <path d="M168 112 L178 117 L168 122" stroke="#0F172A" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M222 112 L212 117 L222 122" stroke="#0F172A" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M185 130 Q195 138 205 130" stroke="#10B981" strokeWidth="3" strokeLinecap="round" />
            </>
          ) : (
            <>
              <circle cx="174" cy="116" r="6" stroke="#0F172A" strokeWidth="2.8" />
              <circle cx="174" cy="116" r="2" fill="#0F172A" />
              <circle cx="216" cy="116" r="6" stroke="#0F172A" strokeWidth="2.8" />
              <circle cx="216" cy="116" r="2" fill="#0F172A" />
              {/* Gotinha de suor */}
              <path d="M235 101 C235 101 239 106 239 109 C239 111.2 237.2 113 235 113 C232.8 113 231 111.2 231 109 C231 106 235 101 235 101 Z" fill="#38BDF8" />
              {/* Boquinha ondulada */}
              <path d="M185 132 Q190 128 195 132 T205 132" stroke="#0F172A" strokeWidth="2.6" strokeLinecap="round" />
            </>
          )}

          {/* Barra de progresso presa no 99% */}
          <rect x="150" y="144" width="90" height="8" rx="4" fill="#E2E8F0" />
          <rect x="150" y="144" width="40" height="8" rx="4" fill="#F59E0B" className="g360-m-progress-bar" />

          {/* LEDs inferiores */}
          <circle cx="152" cy="173" r="3.5" fill="#10B981" className="g360-m-led-1" />
          <circle cx="164" cy="173" r="3.5" fill="#F59E0B" className="g360-m-led-2" />
          <text x="206" y="176" fill="#94A3B8" fontSize="9" fontWeight="800" fontFamily="monospace">G360</text>
        </g>

        {/* Faísca cartoon onde a chave inglesa bate */}
        <g className="g360-m-clank">
          <path d="M134 150 L126 142" stroke="#FDE047" strokeWidth="3" strokeLinecap="round" />
          <path d="M138 146 L138 136" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
          <path d="M144 152 L152 146" stroke="#FDE047" strokeWidth="3" strokeLinecap="round" />
        </g>

        {/* Técnico de capacete amarelo à esquerda */}
        <g>
          {/* Pernas */}
          <rect x="73" y="182" width="11" height="24" rx="5" fill="#1E293B" />
          <rect x="88" y="182" width="11" height="24" rx="5" fill="#1E293B" />
          {/* Botas */}
          <rect x="70" y="201" width="15" height="7" rx="3.5" fill="#D97706" />
          <rect x="88" y="201" width="15" height="7" rx="3.5" fill="#D97706" />
          {/* Corpo (macacão esmeralda) */}
          <rect x="68" y="142" width="36" height="46" rx="12" fill="#10B981" />
          <rect x="74" y="156" width="24" height="30" rx="6" fill="#0F172A" />

          {/* Cabeça + Capacete */}
          <g className="g360-m-tech-head">
            <circle cx="86" cy="124" r="16" fill="#FDBA74" />
            {/* Olho olhando pro servidor */}
            <circle cx="94" cy="123" r="2.2" fill="#0F172A" />
            {/* Sorriso concentrado */}
            <path d="M90 131 Q95 133 98 130" stroke="#7C2D12" strokeWidth="2" strokeLinecap="round" />
            {/* Capacete amarelo */}
            <path d="M68 120 C68 106 104 106 104 120 Z" fill="#F59E0B" />
            <rect x="65" y="118" width="44" height="5" rx="2.5" fill="#D97706" />
          </g>

          {/* Braço + Chave Inglesa gigante */}
          <g className="g360-m-wrench-arm">
            <rect x="92" y="149" width="28" height="10" rx="5" fill="#10B981" />
            <circle cx="118" cy="154" r="5" fill="#FDBA74" />
            {/* Chave inglesa */}
            <rect x="115" y="150" width="26" height="7" rx="3" fill="#CBD5E1" />
            <path d="M138 144 C146 144 150 150 148 156 L142 156 L142 151 L138 151 Z" fill="#94A3B8" />
          </g>
        </g>

        {/* Caneca de Café gigante "TI" no canto direito */}
        <g>
          {/* Vapor */}
          <path d="M292 162 Q288 156 292 150" stroke="#E2E8F0" strokeWidth="2.5" strokeLinecap="round" className="g360-m-steam-1" />
          <path d="M302 160 Q306 154 302 148" stroke="#FDE047" strokeWidth="2.5" strokeLinecap="round" className="g360-m-steam-2" />
          <path d="M312 162 Q308 156 312 150" stroke="#E2E8F0" strokeWidth="2.5" strokeLinecap="round" className="g360-m-steam-3" />

          {/* Alça da caneca */}
          <path d="M322 175 C333 175 333 196 322 196" stroke="#FAF9F6" strokeWidth="5" strokeLinecap="round" fill="none" />
          {/* Corpo da caneca */}
          <rect x="282" y="168" width="42" height="38" rx="8" fill="#FAF9F6" stroke="#CBD5E1" strokeWidth="2" />
          {/* Café dentro */}
          <ellipse cx="303" cy="171" rx="18" ry="3.5" fill="#78350F" />
          {/* Rótulo */}
          <text x="292" y="191" fill="#0F172A" fontSize="10" fontWeight="900" fontFamily="sans-serif">CAFÉ</text>
        </g>
      </svg>

      {/* Legenda engraçada + Botão interativo de Café */}
      {!compact && (
        <div className="w-full mt-2 flex flex-col items-center gap-2.5 text-center">
          <p className="text-xs font-bold text-emerald-50/95 bg-black/25 border border-white/10 px-3.5 py-1.5 rounded-full max-w-full truncate">
            {FUNNY_QUOTES[quoteIdx]}
          </p>

          <button
            type="button"
            onClick={handleGiveCoffee}
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 font-black text-[11px] shadow-md shadow-black/20 transition active:scale-95 cursor-pointer"
          >
            {isTurbo ? <Zap className="w-3.5 h-3.5 animate-bounce" /> : <Coffee className="w-3.5 h-3.5" />}
            <span>{isTurbo ? 'Modo Turbo Ativado!' : 'Dar Café ao Técnico'}</span>
            {coffeeCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-neutral-950 text-amber-300 font-mono text-[10px]">
                {coffeeCount}x
              </span>
            )}
          </button>
        </div>
      )}
    </div>
  );
};

export default MaintenanceFunnyScene;
