import { useEffect, useRef, useState } from "react";

/**
 * Reusable debounced search & autocomplete dropdown backed by FastAPI endpoints.
 * Keeps React state lightweight by querying the server instead of loading the
 * entire master database into the browser.
 */
function AutocompleteSelect({
  id,
  label,
  placeholder,
  valueLabel,
  onSelect,
  onClear,
  fetchSuggestions,
  renderOption,
  getOptionKey,
  error,
  disabled = false,
  minChars = 1,
}) {
  const [query, setQuery] = useState(valueLabel || "");
  const [items, setItems] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState("");
  const containerRef = useRef(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    setQuery(valueLabel || "");
  }, [valueLabel]);

  useEffect(() => {
    function handleOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (!isOpen || disabled) return;
    const trimmed = query.trim();
    if (trimmed.length < minChars) {
      setItems([]);
      setFetchError("");
      return;
    }

    const reqId = ++requestIdRef.current;
    const timer = setTimeout(async () => {
      setLoading(true);
      setFetchError("");
      try {
        const results = await fetchSuggestions(trimmed);
        if (requestIdRef.current === reqId) {
          setItems(results || []);
        }
      } catch (err) {
        if (requestIdRef.current === reqId) {
          setItems([]);
          setFetchError(err?.message || "Unable to fetch suggestions.");
        }
      } finally {
        if (requestIdRef.current === reqId) {
          setLoading(false);
        }
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [query, isOpen, disabled, minChars, fetchSuggestions]);

  function handleSelect(item) {
    setIsOpen(false);
    setFetchError("");
    onSelect(item);
  }

  function handleClear() {
    setQuery("");
    setItems([]);
    setFetchError("");
    setIsOpen(false);
    onClear?.();
  }

  return (
    <div className="ac-field field" ref={containerRef}>
      <label htmlFor={id}>{label}</label>
      <div className="ac-input-wrap">
        <input
          id={id}
          type="text"
          value={query}
          placeholder={placeholder}
          disabled={disabled}
          autoComplete="off"
          aria-invalid={Boolean(error)}
          aria-expanded={isOpen}
          aria-autocomplete="list"
          onFocus={() => setIsOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setIsOpen(true);
            if (!event.target.value.trim()) {
              onClear?.();
            }
          }}
        />
        {query && !disabled && (
          <button
            type="button"
            className="ac-clear-btn"
            aria-label={`Clear ${label}`}
            onClick={handleClear}
          >
            ×
          </button>
        )}
      </div>

      {isOpen && !disabled && (query.trim().length >= minChars || loading) && (
        <div className="ac-dropdown" role="listbox">
          {loading && <div className="ac-status">Searching…</div>}
          {!loading && fetchError && <div className="ac-status ac-error">{fetchError}</div>}
          {!loading && !fetchError && items.length === 0 && (
            <div className="ac-status">No matching results found.</div>
          )}
          {!loading &&
            !fetchError &&
            items.map((item) => (
              <button
                key={getOptionKey(item)}
                type="button"
                role="option"
                className="ac-option"
                onClick={() => handleSelect(item)}
              >
                {renderOption(item)}
              </button>
            ))}
        </div>
      )}

      {error && <small>{error}</small>}
    </div>
  );
}

export default AutocompleteSelect;
