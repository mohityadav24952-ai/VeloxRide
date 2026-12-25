import { useEffect, useId, useState } from 'react'
import { api } from '../utils/api'
import { splitAddress } from '../utils/format'
import { t } from '../utils/i18n'

const MIN_LETTERS = 3
const DEBOUNCE_MS = 350

// Address search. The value is a place { address, lat, lng } or null, so a trip
// can only be priced for a real point, never for half-typed text.
const PlaceInput = ({ label, value, onChange, onFocus, near, onLocate, locating }) => {
  const id = useId()
  const [text, setText] = useState(value?.address || '')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [result, setResult] = useState({ query: '', places: [], error: '' })
  const query = text.trim()

  // Follow changes made elsewhere, such as a tap on the map
  const [lastValue, setLastValue] = useState(value)
  if (value !== lastValue) {
    setLastValue(value)
    if (value) setText(value.address)
    else if (text === lastValue.address) setText('') // cleared by the page, not by typing
  }

  const nearLat = near?.lat.toFixed(1)
  const nearLng = near?.lng.toFixed(1)
  useEffect(() => {
    if (!open || query.length < MIN_LETTERS) return
    const abort = new AbortController()
    const timer = setTimeout(async () => {
      const params = new URLSearchParams({ q: query })
      if (nearLat) {
        params.set('lat', nearLat)
        params.set('lng', nearLng)
      }
      try {
        const places = await api('user', 'GET', `/maps/search?${params}`, undefined, { signal: abort.signal })
        setResult({ query, places, error: '' })
        setActive(-1)
      } catch (err) {
        if (err.name !== 'AbortError') setResult({ query, places: [], error: err.message })
      }
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      abort.abort()
    }
  }, [open, query, nearLat, nearLng])

  const showList = open && query.length >= MIN_LETTERS && !value
  const searching = result.query !== query
  const places = searching ? [] : result.places

  // The list while typing knows the region; this looks in the whole country
  const [asking, setAsking] = useState(false)
  const searchAll = async () => {
    setAsking(true)
    try {
      const found = await api('user', 'GET', `/maps/search-all?${new URLSearchParams({ q: query })}`)
      setResult({ query, places: found, error: '', all: true })
      setActive(-1)
    } catch (err) {
      setResult({ query, places: [], error: err.message, all: true })
    } finally {
      setAsking(false)
    }
  }

  const choose = place => {
    onChange(place)
    setText(place.address)
    setOpen(false)
  }

  const onKeyDown = e => {
    if (e.key === 'Escape') setOpen(false)
    if (!showList) return
    if (e.key === 'Enter' && !searching && !places.length && !result.all && !asking) {
      e.preventDefault()
      searchAll()
    }
    if (!places.length) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((active + step + places.length) % places.length)
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      choose(places[Math.max(0, active)])
    }
  }

  return (
    <div onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
      <div className='mb-1 flex items-baseline justify-between'>
        <label htmlFor={id} className='font-bold'>{label}</label>
        {onLocate && (
          <button type='button' onClick={onLocate} disabled={locating} className='text-sm font-bold text-accent underline underline-offset-4 disabled:opacity-60'>
            {locating ? t('Finding you') : t('Use my location')}
          </button>
        )}
      </div>
      <div className='relative'>
        <input id={id} type='text' className='field pr-10' autoComplete='off' spellCheck={false} placeholder={t('Search a place or area')}
          role='combobox' aria-expanded={showList} aria-controls={`${id}-list`} aria-autocomplete='list'
          aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
          value={text}
          onFocus={() => { setOpen(true); onFocus?.() }}
          onKeyDown={onKeyDown}
          onChange={e => {
            setText(e.target.value)
            setOpen(true)
            if (value) onChange(null)
          }} />
        {text && (
          <button type='button' aria-label={`${t('Clear')}: ${label}`} className='absolute inset-y-0 right-0 px-3 text-lg text-muted'
            onClick={() => { setText(''); onChange(null) }}>
            <i className='ri-close-line' aria-hidden='true' />
          </button>
        )}
      </div>

      {showList && (
        <ul id={`${id}-list`} role='listbox' aria-label={label} className='mt-1 overflow-hidden rounded-lg border border-line'>
          {places.map((place, index) => {
            const [title, rest] = splitAddress(place.address)
            return (
              <li key={place.address} id={`${id}-${index}`} role='option' aria-selected={index === active} tabIndex={-1}
                onMouseDown={e => e.preventDefault()} onClick={() => choose(place)}
                className={`cursor-pointer border-b border-line px-3.5 pb-2 pt-2.5 last:border-0 hover:bg-mist ${index === active ? 'bg-mist' : ''}`}>
                <p className='font-bold leading-tight'>{title}</p>
                <p className='truncate text-sm text-muted'>{rest}</p>
              </li>
            )
          })}
          {!places.length && (
            <li className='px-3.5 pb-2 pt-2.5 text-muted'>
              {searching || asking ? t('Searching') : result.error || t('No match. Try a nearby landmark, or tap the map.')}
            </li>
          )}
        </ul>
      )}
      {showList && !searching && !result.all && (
        <button type='button' disabled={asking} onMouseDown={e => e.preventDefault()} onClick={searchAll}
          className='mt-2 text-sm font-bold text-accent underline underline-offset-4 disabled:opacity-60'>
          {asking ? t('Searching') : t('Search all of India')}
        </button>
      )}
    </div>
  )
}

export default PlaceInput
