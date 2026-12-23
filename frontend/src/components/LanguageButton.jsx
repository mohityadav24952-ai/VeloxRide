import { lang, switchLanguage } from '../utils/i18n'

// Shows the other language in its own script, so people who need it can read it
const LanguageButton = ({ className = '' }) => (
  <button type='button' lang={lang === 'hi' ? 'en' : 'hi'} onClick={switchLanguage} className={`font-bold hover:text-accent ${className}`}>
    {lang === 'hi' ? 'English' : 'हिंदी'}
  </button>
)

export default LanguageButton
