// src/components/CitySearch.jsx
// Search the world's cities as you type (ARIA combobox with a listbox).
// The place list is a separate lazy-loaded chunk (GeoNames cities15000 +
// Indonesia's 514 Kemenag regions), and the search runs on the device:
// nothing typed is sent anywhere.
//
// Keys: Down/Up move through matches, Enter picks, Escape closes the list
// (or clears the box when the list is already closed).

import { useCallback, useId, useRef, useState } from 'react';
import { SearchIcon } from './Icons';

export default function CitySearch({ onChoose }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [failed, setFailed] = useState(false);
  const moduleRef = useRef(null);
  const loadingRef = useRef(null);
  const inputRef = useRef(null);
  const baseId = useId();
  const inputId = `${baseId}-input`;
  const listId = `${baseId}-list`;
  const hintId = `${baseId}-hint`;
  const optionId = (r) => `${baseId}-opt-${r.id}`;

  const ensureLoaded = useCallback(() => {
    if (moduleRef.current) return Promise.resolve(moduleRef.current);
    loadingRef.current ??= import('../services/worldSearch')
      .then((m) => {
        moduleRef.current = m;
        setFailed(false);
        return m;
      })
      .catch(() => {
        loadingRef.current = null;
        setFailed(true);
        return null;
      });
    return loadingRef.current;
  }, []);

  const search = (text) => {
    ensureLoaded().then((m) => {
      if (!m) return;
      // Only the latest text counts; older answers are dropped.
      if (inputRef.current && inputRef.current.value !== text) return;
      const found = m.searchPlaces(text, 8);
      setResults(found);
      setActive(found.length ? 0 : -1);
      setOpen(text.trim().length > 0);
    });
  };

  const choose = (r) => {
    const m = moduleRef.current;
    if (!m || !r) return;
    onChoose(m.toPlace(r));
    setQuery('');
    setResults([]);
    setOpen(false);
    setActive(-1);
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!results.length) return;
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i + step + results.length) % results.length);
    } else if (e.key === 'Enter') {
      if (open && active >= 0) {
        e.preventDefault();
        choose(results[active]);
      }
    } else if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        setOpen(false);
      } else if (query) {
        e.preventDefault();
        setQuery('');
        setResults([]);
      }
    }
  };

  const activeOption = open && active >= 0 && results[active] ? optionId(results[active]) : undefined;

  return (
    <div className="relative mt-5">
      <label htmlFor={inputId} className="block text-sm font-semibold text-ink">
        Search a city anywhere in the world
      </label>
      <div className="relative mt-1.5">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-muted" />
        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={activeOption}
          aria-describedby={hintId}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="search"
          maxLength={60}
          placeholder="London, Tokyo, Makkah, Batam…"
          value={query}
          onFocus={ensureLoaded}
          onChange={(e) => {
            setQuery(e.target.value);
            search(e.target.value);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => setOpen(false)}
          className="min-h-11 w-full rounded-xl border border-control bg-surface py-2.5 pr-3 pl-10 text-base text-ink placeholder:text-ink-muted"
        />
      </div>
      <p id={hintId} className="mt-1.5 text-xs text-ink-muted">
        Capitals and major cities everywhere, plus all 514 kabupaten and kota of Indonesia with the coordinates Kemenag
        uses. Works offline.
      </p>

      <ul
        id={listId}
        role="listbox"
        aria-label="Matching places"
        hidden={!open}
        className="absolute inset-x-0 top-[4.6rem] z-20 max-h-72 overflow-auto rounded-xl border border-line bg-surface py-1 shadow-xl"
      >
        {results.map((r, i) => (
          <li
            key={r.id}
            id={optionId(r)}
            role="option"
            aria-selected={i === active}
            // Keep focus in the box so the list stays open for the click.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => choose(r)}
            className={`cursor-pointer px-3 py-2 ${i === active ? 'bg-surface-alt' : ''}`}
          >
            <span className="block font-semibold text-ink">{r.name}</span>
            <span className="block text-sm text-ink-muted">
              {[r.region, r.country].filter(Boolean).join(', ') || '…'}
            </span>
          </li>
        ))}
        {open && results.length === 0 && (
          <li role="option" aria-selected="false" aria-disabled="true" className="px-3 py-2 text-ink-muted">
            No matching city or region.
          </li>
        )}
      </ul>

      <p role="status" className="sr-only">
        {open ? (results.length ? `${results.length} matches. Use the up and down arrow keys to choose.` : 'No matches.') : ''}
      </p>
      {failed && (
        <p role="alert" className="mt-2 text-sm font-semibold text-ink">
          The city list could not be opened. Check your connection once so the app can save it, then try again.
        </p>
      )}
    </div>
  );
}