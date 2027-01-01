// src/components/SettingsPanel.jsx
// Calculation method, Asr madhab and theme. Saved on this device only.

import { MADHABS, METHODS, methodLabel, resolveMethodId } from '../services/prayerTimes';
import { PHASE_IDS, PHASE_LABELS } from '../services/sky';
import Card from './Card';
import { SlidersIcon } from './Icons';

const selectClass =
  'mt-1.5 min-h-11 w-full rounded-xl border border-control bg-surface px-3 py-2.5 text-base text-ink';

export default function SettingsPanel({ settings, place, autoPhase, onChange }) {
  const method = METHODS.find((m) => m.id === settings.method) ?? METHODS[0];
  const picked = resolveMethodId(settings.method, place);
  const pickedLabel = methodLabel(picked);
  return (
    <Card id="settings" title="Settings" icon={SlidersIcon}>
      <div className="mt-4">
        <label htmlFor="setting-method" className="block text-sm font-semibold text-ink">
          Calculation method
        </label>
        <select
          id="setting-method"
          value={settings.method}
          onChange={(e) => onChange({ method: e.target.value })}
          aria-describedby="setting-method-detail"
          className={selectClass}
        >
          {METHODS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
        <p id="setting-method-detail" className="mt-1.5 text-xs text-ink-muted">
          {method.id === 'auto' ? (
            <>
              Picks the common method for the country of the place — now {pickedLabel}
              {place.country ? ` for ${place.country}` : ''}.
            </>
          ) : (
            <>
              {method.detail}.
              {method.id === 'kemenag' ? ' Matches the official Kemenag schedules.' : ''}
            </>
          )}
        </p>
      </div>

      <fieldset className="mt-5">
        <legend className="text-sm font-semibold text-ink">Asr time</legend>
        <div className="mt-1.5 space-y-2">
          {MADHABS.map((m) => (
            <label key={m.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-line px-3 py-2.5">
              <input
                type="radio"
                name="madhab"
                value={m.id}
                checked={settings.madhab === m.id}
                onChange={() => onChange({ madhab: m.id })}
                className="mt-1 h-4 w-4 shrink-0 accent-accent"
              />
              <span>
                <span className="block font-semibold text-ink">{m.label}</span>
                <span className="block text-xs text-ink-muted">{m.detail}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-5">
        <label htmlFor="setting-theme" className="block text-sm font-semibold text-ink">
          Theme
        </label>
        <select
          id="setting-theme"
          value={settings.theme}
          onChange={(e) => onChange({ theme: e.target.value })}
          className={selectClass}
        >
          <option value="auto">Follow the sky (now: {PHASE_LABELS[autoPhase]})</option>
          {PHASE_IDS.map((id) => (
            <option key={id} value={id}>
              {PHASE_LABELS[id]}
            </option>
          ))}
        </select>
      </div>

      <p className="mt-4 text-xs text-ink-muted">Saved on this device only.</p>
    </Card>
  );
}