import hi from '../data/hi.json'

// The English text is the key, so a missing translation still reads well.
// Changing the language reloads the page: texts can then be used anywhere,
// also outside React.
const KEY = 'lang'
export const lang = localStorage.getItem(KEY) === 'hi' ? 'hi' : 'en'
document.documentElement.lang = lang

export const t = (text, values) => {
  const found = (lang === 'hi' && hi[text]) || text
  return values ? found.replace(/\{(\w+)\}/g, (all, name) => values[name] ?? all) : found
}

export const switchLanguage = () => {
  localStorage.setItem(KEY, lang === 'hi' ? 'en' : 'hi')
  window.location.reload()
}
