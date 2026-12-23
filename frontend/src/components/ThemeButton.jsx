import { switchTheme, useTheme } from '../utils/theme'
import { t } from '../utils/i18n'

const ThemeButton = ({ className = '' }) => {
  const day = useTheme() === 'day'
  const label = day ? t('Switch to night mode') : t('Switch to day mode')
  return (
    <button type='button' onClick={switchTheme} title={label} aria-label={label} className={`grid h-10 w-10 place-items-center rounded-full text-xl hover:text-accent ${className}`}>
      <i className={day ? 'ri-moon-clear-line' : 'ri-sun-line'} aria-hidden='true' />
    </button>
  )
}

export default ThemeButton
