import React, { useMemo, useState } from 'react';
import './Error500StackTrace.css';

interface CardLayerSpec {
  id: number;
  spreadDist: string;
  scaleDist: number;
  vertDist: string;
  lines: number[];
}

const CARD_LAYERS: CardLayerSpec[] = [
  { id: 0, spreadDist: '125px', scaleDist: 0.75, vertDist: '-25px', lines: [68, 42, 85, 51, 90, 34] },
  { id: 1, spreadDist: '100px', scaleDist: 0.8, vertDist: '-20px', lines: [54, 88, 39, 76, 62, 47, 81] },
  { id: 2, spreadDist: '75px', scaleDist: 0.85, vertDist: '-15px', lines: [79, 45, 92, 60, 36, 73] },
  { id: 3, spreadDist: '50px', scaleDist: 0.9, vertDist: '-10px', lines: [44, 83, 67, 94, 52, 38, 70] },
  { id: 4, spreadDist: '25px', scaleDist: 0.95, vertDist: '-5px', lines: [86, 58, 41, 77, 91, 49] },
  { id: 5, spreadDist: '0px', scaleDist: 1, vertDist: '0px', lines: [63, 92, 48, 84, 37, 75, 56] },
];

export const Error500StackTrace: React.FC = () => {
  const [exploded, setExploded] = useState(false);
  const [readyForLines, setReadyForLines] = useState(false);
  const [thrownMap, setThrownMap] = useState<Record<number, { x: number; y: number }>>({});

  const remainingCount = useMemo(
    () => CARD_LAYERS.length - Object.keys(thrownMap).length,
    [thrownMap]
  );

  const handleThrowCard = (id: number) => {
    if (!readyForLines || thrownMap[id]) return;
    const randomY = id % 2 === 0 ? -700 : 700;
    const randomX = -450 - ((id * 117) % 500);
    setThrownMap((prev) => ({ ...prev, [id]: { x: randomX, y: randomY } }));
  };

  return (
    <div className="flex flex-col items-center justify-center">
      <div className={`g360-s500-stack ${remainingCount === 0 ? 'is-empty' : ''}`}>
        {CARD_LAYERS.map((layer, idx) => {
          const thrown = thrownMap[layer.id];
          const perspecStyle = {
            '--spreaddist': layer.spreadDist,
            '--scaledist': String(layer.scaleDist),
            '--vertdist': layer.vertDist,
          } as React.CSSProperties;

          const wrapStyle: React.CSSProperties | undefined = thrown
            ? { transform: `translate(${thrown.x}px, ${thrown.y}px) rotate(-540deg)` }
            : undefined;

          return (
            <div
              key={layer.id}
              onClick={() => handleThrowCard(layer.id)}
              style={wrapStyle}
              title={readyForLines ? 'Clique para descartar este log' : undefined}
              className={`g360-s500-card-wrap ${readyForLines && !thrown ? 'is-pokeup' : ''} ${
                thrown ? 'is-thrown' : ''
              }`}
            >
              <div
                className={`g360-s500-perspec ${exploded ? 'is-exploded' : ''}`}
                style={perspecStyle}
                onAnimationEnd={(e) => {
                  if (idx === 0 && e.animationName === 'g360-s500-explode') {
                    setReadyForLines(true);
                  }
                }}
              >
                <div
                  className="g360-s500-card"
                  onAnimationEnd={(e) => {
                    if (idx === 0 && e.animationName === 'g360-s500-tilt') {
                      setExploded(true);
                    }
                  }}
                >
                  <div className="g360-s500-writing">
                    <div className="g360-s500-topbar">
                      <span className="g360-s500-dot red" />
                      <span className="g360-s500-dot yellow" />
                      <span className="g360-s500-dot green" />
                    </div>
                    <div className="g360-s500-code">
                      <ul>
                        {layer.lines.map((len, lineIdx) => (
                          <li
                            key={lineIdx}
                            className={readyForLines ? 'is-writing' : ''}
                            style={
                              {
                                '--linelength': `${len}%`,
                                animationDelay: `${lineIdx * 0.25}s`,
                              } as React.CSSProperties
                            }
                          />
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {remainingCount === 0 && (
        <button
          type="button"
          onClick={() => setThrownMap({})}
          className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
        >
          Restaurar pilha de logs
        </button>
      )}
    </div>
  );
};

export default Error500StackTrace;
