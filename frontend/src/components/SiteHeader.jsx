import { Link } from 'react-router-dom'
import LanguageButton from './LanguageButton'
import Logo from './Logo'
import ServerStatus, { WakingCard } from './ServerStatus'
import ThemeButton from './ThemeButton'
import { getToken } from '../utils/api'
import { t } from '../utils/i18n'

const SiteHeader = () => (
  <header className='relative z-20 flex items-center justify-between gap-3 px-5 py-5 md:px-12 md:py-7'>
    <Link to='/' aria-label={t('VeloxRide start page')}><Logo className='text-[1.25rem] sm:text-[1.5rem] md:text-[1.9rem]' /></Link>
    <nav className='flex items-center gap-1.5 whitespace-nowrap text-sm font-bold sm:gap-5 sm:text-base'>
      <ServerStatus className='sm:-mr-3' /><ThemeButton className='-mx-1 sm:-mr-2 sm:ml-0' /><LanguageButton />
      <Link to='/drive' className='hover:text-accent'>{t('Drive with us')}</Link>
      {!getToken('user') && <Link to='/login' className='hidden rounded-full border border-fg/30 px-5 pb-1.5 pt-2 transition-colors hover:border-accent hover:text-accent sm:block'>{t('Log in')}</Link>}
    </nav>
    <WakingCard />
  </header>
)

export default SiteHeader
