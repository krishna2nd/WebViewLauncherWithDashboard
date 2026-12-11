import { useEffect, useState } from 'react';
import { useSettings } from '../store/settings';
import { useUi } from '../store/ui';

const STEPS = [
  { title: 'Welcome to Aurora', body: 'Your home screen. Swipe left or right to change pages. Swipe up for recent apps.' },
  { title: 'Edit mode', body: 'Press the pencil (✎) in the bottom bar to move, remove, or resize apps and widgets.' },
  { title: 'All apps', body: 'Tap the Apps button (◫) to open the app drawer. Filter by name and launch.' },
  { title: 'Search', body: 'Press / or type any letter to search apps and launch them.' },
];

export function Onboarding() {
  const onboarded = useSettings((state) => state.onboarded);
  const patch = useSettings((state) => state.patch);
  const setSettingsOpen = useUi((state) => state.setSettingsOpen);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!onboarded) setStep(0);
  }, [onboarded]);

  if (onboarded) return null;

  const isLast = step === STEPS.length - 1;
  const current = STEPS[step];

  return (
    <div className="sheet-backdrop" role="presentation">
      <div className="onboarding glass" role="dialog" aria-modal="true" aria-label="Welcome">
        <h2>{current.title}</h2>
        <p>{current.body}</p>
        <div className="onboarding__dots">
          {STEPS.map((_, index) => (
            <span key={index} className={`onboarding__dot ${index === step ? 'is-active' : ''}`} />
          ))}
        </div>
        <div className="onboarding__actions">
          {step > 0 ? (
            <button type="button" className="button button--small" onClick={() => setStep((value) => value - 1)}>Back</button>
          ) : null}
          <button
            type="button"
            className="button"
            onClick={() => {
              if (isLast) {
                patch({ onboarded: true });
              } else {
                setStep((value) => value + 1);
              }
            }}
          >
            {isLast ? 'Get started' : 'Next'}
          </button>
          <button type="button" className="button button--small" onClick={() => patch({ onboarded: true })}>Skip</button>
        </div>
        <button type="button" className="button button--small" onClick={() => { patch({ onboarded: true }); setSettingsOpen(true); }}>
          Open settings
        </button>
      </div>
    </div>
  );
}