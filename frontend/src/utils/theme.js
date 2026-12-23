import { useSyncExternalStore } from 'react'

// Day or night. Follows the device until someone picks one. The colours of both
// are in index.css; the city picture (CityMap.jsx) has its own.
const KEY = 'theme'
const root = document.documentElement
const device = matchMedia('(prefers-color-scheme: light)')
const listeners = new Set()

export const getTheme = () => root.dataset.theme
export const onTheme = listener => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const useTheme = () => useSyncExternalStore(onTheme, getTheme)

const apply = () => {
  const saved = localStorage.getItem(KEY)
  root.dataset.theme = saved === 'day' || saved === 'night' ? saved : device.matches ? 'day' : 'night'
  document.querySelector('meta[name=theme-color]').content = getTheme() === 'day' ? '#eff3f9' : '#090d20'
  listeners.forEach(listener => listener())
}
apply()
device.addEventListener('change', apply)

// The new light spreads over the page from the button (see ::view-transition in index.css)
export const switchTheme = event => {
  localStorage.setItem(KEY, getTheme() === 'day' ? 'night' : 'day')
  const box = event.currentTarget.getBoundingClientRect()
  root.style.setProperty('--sun-x', `${box.left + box.width / 2}px`)
  root.style.setProperty('--sun-y', `${box.top + box.height / 2}px`)
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(apply)
  else apply()
}
