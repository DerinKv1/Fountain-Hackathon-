import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowDown01Icon, SparklesIcon, Tick02Icon } from '@hugeicons/core-free-icons';

export interface ThoughtLineProps {
  working: boolean;
  steps?: string[];
  label?: string;
  doneLabel?: string;
  glyph?: 'sparkle' | 'dot';
  fontSize?: number;
  breathPeriod?: number;
  breathDepth?: number;
  settleDuration?: number;
  settleBlur?: number;
  collapsible?: boolean;
  collapseOnSettle?: boolean;
  showTimer?: boolean;
  onSettle?: (seconds: number) => void;
}

export default function ThoughtLine({
  working,
  steps = [],
  label = 'Thinking…',
  doneLabel = 'Thought for',
  glyph = 'sparkle',
  fontSize = 16,
  breathPeriod = 1.6,
  breathDepth = 0.45,
  settleDuration = 350,
  settleBlur = 2,
  collapsible = false,
  collapseOnSettle = false,
  showTimer = false,
  onSettle,
}: ThoughtLineProps) {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [activeStep, setActiveStep] = useState(0);
  const [expanded, setExpanded] = useState(true);
  const startRef = useRef<number>(Date.now());
  const wasWorkingRef = useRef<boolean>(working);
  const onSettleRef = useRef(onSettle);
  onSettleRef.current = onSettle;

  useEffect(() => {
    if (working) {
      startRef.current = Date.now();
      setElapsedMs(0);
      setActiveStep(0);
      setExpanded(true);
      const timerId = window.setInterval(() => setElapsedMs(Date.now() - startRef.current), 100);
      return () => window.clearInterval(timerId);
    }
    if (wasWorkingRef.current && !working) {
      const secs = Number(((Date.now() - startRef.current) / 1000).toFixed(1));
      setElapsedMs(Math.round(secs * 1000));
      setActiveStep(steps.length);
      if (collapsible && collapseOnSettle) setExpanded(false);
      onSettleRef.current?.(secs);
    }
    wasWorkingRef.current = working;
  }, [working, collapsible, collapseOnSettle, steps.length]);

  useEffect(() => {
    wasWorkingRef.current = working;
  }, [working]);

  useEffect(() => {
    if (!working || steps.length <= 1) return;
    const stepMs = Math.max(450, Math.round((breathPeriod * 1000) / 2.4));
    const id = window.setInterval(() => {
      setActiveStep(prev => (prev < steps.length - 1 ? prev + 1 : prev));
    }, stepMs);
    return () => window.clearInterval(id);
  }, [working, steps.length, breathPeriod]);

  const secondsText = `${(elapsedMs / 1000).toFixed(1)}s`;
  const minOpacity = Math.max(0.15, 1 - breathDepth);
  const canToggle = collapsible && steps.length > 0;

  return (
    <div className="my-1 min-w-0 text-on-surface-variant" style={{ fontSize }}>
      <button
        type="button"
        disabled={!canToggle}
        onClick={() => canToggle && setExpanded(prev => !prev)}
        className={'inline-flex items-center gap-2 rounded-md py-1 text-left ' + (canToggle ? 'cursor-pointer hover:text-on-surface' : 'cursor-default')}
      >
        <motion.span
          className="inline-flex shrink-0 items-center justify-center text-primary"
          animate={working ? { opacity: [1, minOpacity, 1], scale: [1, 0.92, 1] } : { opacity: 1, scale: 1 }}
          transition={working ? { duration: breathPeriod, repeat: Infinity, ease: 'easeInOut' } : { duration: settleDuration / 1000 }}
        >
          {glyph === 'sparkle' ? (
            <HugeiconsIcon icon={SparklesIcon} size={Math.max(14, fontSize)} strokeWidth={1.8} />
          ) : (
            <span className="inline-block size-2 rounded-full bg-primary" />
          )}
        </motion.span>

        <motion.span
          className="font-medium"
          animate={
            working
              ? { opacity: [1, minOpacity, 1], filter: 'blur(0px)' }
              : { opacity: 1, filter: ['blur(' + settleBlur + 'px)', 'blur(0px)'] }
          }
          transition={
            working
              ? { duration: breathPeriod, repeat: Infinity, ease: 'easeInOut' }
              : { duration: settleDuration / 1000 }
          }
        >
          {working ? label : `${doneLabel}${showTimer ? ` ${secondsText}` : ''}`}
        </motion.span>

        {working && showTimer && (
          <span className="font-mono text-xs tabular-nums opacity-75">{secondsText}</span>
        )}

        {canToggle && (
          <motion.span
            className="inline-flex items-center opacity-70"
            animate={{ rotate: expanded ? 180 : 0 }}
            transition={{ duration: 0.2 }}
          >
            <HugeiconsIcon icon={ArrowDown01Icon} size={14} strokeWidth={2} />
          </motion.span>
        )}
      </button>

      <AnimatePresence initial={false}>
        {steps.length > 0 && expanded && (
          <motion.ul
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: settleDuration / 1000, ease: 'easeOut' }}
            className="mt-1 ml-2 space-y-1 overflow-hidden border-l border-outline-variant pl-3 text-xs"
          >
            {steps.map((step, idx) => {
              const done = !working || idx < activeStep;
              const active = working && idx === activeStep;
              return (
                <li key={step} className={'flex items-center gap-1.5 ' + (active ? 'font-medium text-on-surface' : 'text-on-surface-variant')}>
                  {done ? (
                    <HugeiconsIcon icon={Tick02Icon} size={13} className="shrink-0 text-primary" />
                  ) : (
                    <span className={'inline-block size-1.5 shrink-0 rounded-full ' + (active ? 'bg-primary animate-pulse' : 'bg-outline-variant')} />
                  )}
                  <span>{step}</span>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
