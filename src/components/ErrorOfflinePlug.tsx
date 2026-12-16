import React, { useState } from 'react';
import './ErrorOfflinePlug.css';

export const ErrorOfflinePlug: React.FC = () => {
  const [isRetrying, setIsRetrying] = useState(false);

  return (
    <div
      className={`g360-off-stage ${isRetrying ? 'is-retrying' : ''}`}
      onClick={() => setIsRetrying((prev) => !prev)}
      role="img"
      aria-label="Animação de cabo desconectado e sinal Wi-Fi tentando reconectar"
      title="Passe o mouse ou clique para tentar reconectar o cabo"
    >
      <div className="g360-off-glow" />

      {/* Ícone Wi-Fi pulsando */}
      <svg className="g360-off-wifi" viewBox="0 0 80 64" aria-hidden="true">
        <path d="M12 24 C28 10, 52 10, 68 24" className="g360-off-wifi-arc arc-3" />
        <path d="M21 35 C32 25, 48 25, 59 35" className="g360-off-wifi-arc arc-2" />
        <path d="M30 46 C36 41, 44 41, 50 46" className="g360-off-wifi-arc arc-1" />
        <circle cx="40" cy="55" r="4.5" className="g360-off-wifi-dot" />
        <line x1="16" y1="54" x2="64" y2="10" className="g360-off-wifi-slash" />
      </svg>

      {/* Cabos desconectados + faíscas */}
      <div className="g360-off-cables">
        <div className="g360-off-left">
          <div className="g360-off-cord left" />
          <div className="g360-off-plug-body">
            <span className="g360-off-plug-stripe" />
            <span className="g360-off-plug-stripe" />
          </div>
          <div className="g360-off-prongs">
            <span className="g360-off-prong" />
            <span className="g360-off-prong" />
          </div>
        </div>

        <div className="g360-off-sparks" aria-hidden="true">
          <span className="g360-off-spark s1" />
          <span className="g360-off-spark s2" />
          <span className="g360-off-spark s3" />
        </div>

        <div className="g360-off-right">
          <div className="g360-off-socket-body">
            <div className="g360-off-socket-holes">
              <span className="g360-off-socket-hole" />
              <span className="g360-off-socket-hole" />
            </div>
            <span className="g360-off-socket-led" />
          </div>
          <div className="g360-off-cord right" />
        </div>
      </div>

      <div className="g360-off-status-pill">
        <span className="g360-off-status-dot" />
        <span>
          {isRetrying
            ? 'Verificando sinal de rede...'
            : 'Conexão interrompida • aguardando sinal'}
        </span>
      </div>
    </div>
  );
};

export default ErrorOfflinePlug;
