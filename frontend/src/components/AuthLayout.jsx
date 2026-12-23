import { Link } from 'react-router-dom'
import LanguageButton from './LanguageButton'
import HillScene from './HillScene'
import Lit from './Lit'
import Logo from './Logo'
import ServerStatus, { WakingCard } from './ServerStatus'
import ThemeButton from './ThemeButton'
import { t } from '../utils/i18n'

const AuthLayout = ({ title, children, footer }) => (
  <div className='min-h-dvh md:grid md:grid-cols-[1.15fr_1fr]'>
    <WakingCard />
    <div className='relative flex flex-col overflow-hidden [background:var(--sky-top)] md:sticky md:top-0 md:h-dvh'>
      <div className='relative z-10 px-5 pt-5 md:p-12 md:pb-0'>
        <div className='flex items-center justify-between'>
          <Link to='/' aria-label={t('VeloxRide start page')}><Logo /></Link>
          <div className='flex items-center gap-2'><ServerStatus /><ThemeButton /><LanguageButton /></div>
        </div>
        <Lit as='h1' className='mt-6 max-w-xl text-[3.2rem] leading-none md:mt-10 md:text-[clamp(3.2rem,5.6vw,5.6rem)]'>{title}</Lit>
      </div>
      <HillScene lamps={false} className='-mt-20 h-72 md:-mt-32 md:h-auto md:flex-1' autoClass='w-[min(52vw,300px)] md:w-[min(40vw,560px)]' />
    </div>
    <main className='flex flex-col justify-center gap-6 [background:var(--wash)] px-5 py-8 md:px-14 lg:px-20'>
      <div className='card w-full max-w-md p-5 md:p-7'>{children}</div>
      <div className='space-y-2 text-muted md:px-7'>{footer}</div>
    </main>
  </div>
)

export default AuthLayout
