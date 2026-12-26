'use client';

import React, { useEffect, useRef, useState } from 'react';

export interface SpectorOdometerMetric {
  key: string;
  label: string;
  value: number;
  suffix: string;
}

interface SpectorOdometerProps {
  metrics: SpectorOdometerMetric[];
}

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
const DIGIT_HEIGHT = 108;

export function SpectorOdometer({ metrics }: SpectorOdometerProps): React.JSX.Element {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [activated, setActivated] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setActivated(true);
      return;
    }

    const node = sectionRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setActivated(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      className="w-full bg-[#050609] text-[#F2F2F2] py-20 lg:py-28 border-t border-white/10"
      data-spector-section="numbers"
    >
      <div className="mx-auto max-w-[1440px] px-6 lg:px-10 space-y-14">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-white/10 pb-10">
          <div className="space-y-2">
            <p className="spector-mono text-[12px] uppercase tracking-[0.08em] text-[#F94137]">
              Cifras Auditables · PostgreSQL
            </p>
            <h2 className="text-[36px] sm:text-[60px] lg:text-[90px] font-normal leading-[0.97] tracking-[-0.05em] uppercase text-[#ADADAD]">
              LOS NÚMEROS
            </h2>
          </div>
          <p className="text-[18px] leading-[1.2] tracking-[-0.04em] text-[#F2F2F2]/75 max-w-sm">
            Cada indicador se lee en directo desde nuestro registro operativo, sin estimaciones inventadas.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
          {metrics.map((metric) => {
            const digitsStr = String(Math.max(0, Math.round(metric.value)));
            const ariaValue = `${digitsStr}${metric.suffix}`;
            return (
              <div
                key={metric.key}
                className="flex items-start gap-5 border-t border-white/10 pt-6"
              >
                <div
                  role="progressbar"
                  aria-label="Progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={activated ? 100 : 0}
                  className="relative w-[2px] h-[102px] bg-white/10 shrink-0 overflow-hidden mt-1"
                >
                  <div
                    className="w-full bg-[#F94137] transition-all duration-1000"
                    style={{ height: activated ? '100%' : '20%' }}
                  />
                </div>

                <div className="min-w-0">
                  <div
                    role="status"
                    aria-label={ariaValue}
                    className="flex items-center overflow-hidden h-[108px] text-[#F2F2F2]"
                    style={{ height: `${DIGIT_HEIGHT}px` }}
                  >
                    {digitsStr.split('').map((ch, idx) => {
                      const d = Number.parseInt(ch, 10);
                      const safeDigit = Number.isNaN(d) ? 0 : d;
                      const offsetPx = activated ? safeDigit * DIGIT_HEIGHT : 0;
                      return (
                        <div
                          key={`${metric.key}-${idx}`}
                          className="overflow-hidden shrink-0"
                          style={{ height: `${DIGIT_HEIGHT}px` }}
                        >
                          <div
                            className="spector-odometer-track flex flex-col"
                            style={{
                              transform: `translate3d(0, -${offsetPx}px, 0)`,
                              transition: 'transform 1.2s cubic-bezier(0.22, 1, 0.36, 1)',
                            }}
                          >
                            {DIGITS.map((num) => (
                              <span
                                key={num}
                                className="block text-[64px] xl:text-[78px] font-normal tracking-[-0.06em] tabular-nums select-none"
                                style={{
                                  height: `${DIGIT_HEIGHT}px`,
                                  lineHeight: `${DIGIT_HEIGHT}px`,
                                }}
                              >
                                {num}
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                    {metric.suffix && (
                      <span
                        className="text-[48px] xl:text-[56px] text-[#F94137] font-normal leading-none ml-1"
                        style={{ lineHeight: `${DIGIT_HEIGHT}px` }}
                      >
                        {metric.suffix}
                      </span>
                    )}
                  </div>
                  <p className="spector-mono text-[12px] uppercase tracking-[0.06em] text-[#ADADAD] mt-3">
                    {metric.label}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
