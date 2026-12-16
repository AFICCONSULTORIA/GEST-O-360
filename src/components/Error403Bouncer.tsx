import React, { useState } from 'react';
import './Error403Bouncer.css';

export const Error403Bouncer: React.FC = () => {
  const [isBlocking, setIsBlocking] = useState(false);

  return (
    <div
      className={`g360-bouncer-stage ${isBlocking ? 'is-blocking' : ''}`}
      onClick={() => setIsBlocking((prev) => !prev)}
      role="img"
      aria-label="Segurança barrando acesso na porta 403"
      title="Passe o mouse ou clique para ver a animação"
    >
      <div className="g360-b-scale">
        <div className="g360-b-background">
          <div className="g360-b-door">403</div>
          <div className="g360-b-rug" />
        </div>
        <div className="g360-b-foreground">
          <div className="g360-b-bouncer">
            <div className="g360-b-head">
              <div className="g360-b-neck" />
              <div className="g360-b-eye left" />
              <div className="g360-b-eye right" />
              <div className="g360-b-ear" />
            </div>
            <div className="g360-b-body" />
            <div className="g360-b-arm" />
          </div>
          <div className="g360-b-poles">
            <div className="g360-b-pole left" />
            <div className="g360-b-pole right" />
            <div className="g360-b-rope" />
          </div>
        </div>
      </div>
    </div>
  );
};

export default Error403Bouncer;
