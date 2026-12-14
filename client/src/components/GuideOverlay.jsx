import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

const COPY = {
  1: 'Click a service row to open its incidents.',
  2: 'Open an incident with severity critical.',
  3: 'Add a note, then hit RESOLVE.',
};

const TARGETS = {
  1: '[data-guide="services"]',
  2: '[data-guide="incident-form"]',
  3: '[data-guide="incident-card"]',
};

const PAD = 8;

function unionRect(nodes) {
  const boxes = nodes.map((node) => node.getBoundingClientRect());
  const top = Math.min(...boxes.map((box) => box.top)) - PAD;
  const left = Math.min(...boxes.map((box) => box.left)) - PAD;
  const right = Math.max(...boxes.map((box) => box.right)) + PAD;
  const bottom = Math.max(...boxes.map((box) => box.bottom)) + PAD;
  return {
    top: Math.round(top),
    left: Math.round(left),
    width: Math.round(right - left),
    height: Math.round(bottom - top),
  };
}

function sameRect(current, next) {
  return (
    current &&
    current.top === next.top &&
    current.left === next.left &&
    current.width === next.width &&
    current.height === next.height
  );
}

export default function GuideOverlay({ step, onDismiss }) {
  const [displayStep, setDisplayStep] = useState(0);
  const [shown, setShown] = useState(false);
  const [rect, setRect] = useState(null);
  const [calloutPos, setCalloutPos] = useState({ top: 16, left: 16 });
  const calloutRef = useRef(null);
  const scrolledStep = useRef(0);

  if (step > 0 && displayStep !== step) {
    setDisplayStep(step);
  }

  useEffect(() => {
    if (step > 0) {
      const id = requestAnimationFrame(() => setShown(true));
      return () => cancelAnimationFrame(id);
    }
    setShown(false);
    return undefined;
  }, [step]);

  useEffect(() => {
    if (step > 0 || displayStep === 0) return undefined;
    const timeout = window.setTimeout(() => setDisplayStep(0), 240);
    return () => window.clearTimeout(timeout);
  }, [step, displayStep]);

  useEffect(() => {
    if (step < 1) return undefined;
    function onKey(event) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onDismiss();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, onDismiss]);

  useLayoutEffect(() => {
    if (displayStep < 1) return undefined;
    let frame = 0;
    let observed = new Set();
    const observer = new ResizeObserver(schedule);
    const mutations = new MutationObserver(schedule);

    function measure() {
      const found = [...document.querySelectorAll(TARGETS[displayStep])];
      const nodes = displayStep === 3 ? found.slice(0, 1) : found;
      const changed =
        nodes.length !== observed.size || nodes.some((node) => !observed.has(node));
      if (changed) {
        observer.disconnect();
        nodes.forEach((node) => observer.observe(node));
        observed = new Set(nodes);
      }
      if (nodes.length === 0) {
        setRect(null);
        return;
      }
      const next = unionRect(nodes);
      const calloutHeight = calloutRef.current?.offsetHeight || 140;
      const reserve = calloutHeight + 20;
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      let delta = 0;
      if (next.top + next.height > window.innerHeight - reserve) {
        delta = next.top + next.height - (window.innerHeight - reserve);
      }
      if (next.top - delta < 16) {
        delta = next.top - 16;
      }
      const targetScroll = Math.max(0, Math.min(maxScroll, window.scrollY + delta));
      if (Math.abs(targetScroll - window.scrollY) > 1 && scrolledStep.current !== targetScroll) {
        scrolledStep.current = targetScroll;
        window.scrollTo(0, targetScroll);
      }
      setRect((current) => (sameRect(current, next) ? current : next));
    }

    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    }

    measure();
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    mutations.observe(document.body, { childList: true, subtree: true });

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
      observer.disconnect();
      mutations.disconnect();
    };
  }, [displayStep]);

  useLayoutEffect(() => {
    if (displayStep < 1) {
      scrolledStep.current = 0;
      return;
    }
    const node = calloutRef.current;
    if (!node) return;
    const margin = 12;
    const width = node.offsetWidth;
    const height = node.offsetHeight;
    let top = margin;
    let left = margin;
    if (rect) {
      top = rect.top + rect.height + margin;
      if (top + height > window.innerHeight - margin) {
        top = rect.top - margin - height;
      }
      if (top < margin) top = margin;
      left = rect.left;
    } else {
      top = Math.max(margin, Math.round((window.innerHeight - height) / 2));
      left = Math.max(margin, Math.round((window.innerWidth - width) / 2));
    }
    if (left + width > window.innerWidth - margin) {
      left = window.innerWidth - width - margin;
    }
    if (left < margin) left = margin;
    top = Math.round(top);
    left = Math.round(left);
    setCalloutPos((current) =>
      current.top === top && current.left === left ? current : { top, left },
    );
  }, [displayStep, rect, shown]);

  if (displayStep < 1) return null;

  const activeStep = step > 0 ? step : displayStep;

  function finishFade(event) {
    if (event.target !== event.currentTarget || event.propertyName !== 'opacity') return;
    if (step === 0) setDisplayStep(0);
  }

  return (
    <div
      className={shown ? 'guide-overlay is-shown' : 'guide-overlay'}
      onTransitionEnd={finishFade}
    >
      <GuideShade rect={rect} />
      <div
        className="guide-callout"
        ref={calloutRef}
        style={{ top: calloutPos.top, left: calloutPos.left }}
        role="note"
        aria-live="polite"
      >
        <p className="guide-kicker">[ {activeStep} of 3 ]</p>
        <p className="guide-copy">{COPY[activeStep]}</p>
        <button type="button" className="button guide-skip" onClick={onDismiss}>
          Skip
        </button>
      </div>
    </div>
  );
}

function GuideShade({ rect }) {
  if (!rect) {
    return <div className="guide-dim" style={{ inset: 0 }} />;
  }

  const top = Math.max(rect.top, 0);
  const left = Math.max(rect.left, 0);
  const right = Math.min(rect.left + rect.width, window.innerWidth);
  const bottom = Math.min(rect.top + rect.height, window.innerHeight);

  return (
    <>
      <div className="guide-dim" style={{ top: 0, left: 0, right: 0, height: top }} />
      <div className="guide-dim" style={{ top, left: 0, width: left, height: Math.max(bottom - top, 0) }} />
      <div className="guide-dim" style={{ top, left: right, right: 0, height: Math.max(bottom - top, 0) }} />
      <div className="guide-dim" style={{ top: bottom, left: 0, right: 0, bottom: 0 }} />
      <div
        className="guide-ring"
        style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }}
      />
    </>
  );
}
