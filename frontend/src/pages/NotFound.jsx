import { Link } from 'react-router-dom'
import Plate from '../components/Plate'
import { t } from '../utils/i18n'

const NotFound = () => (
  <main className='grid min-h-dvh place-items-center p-6 text-center'>
    <div>
      <Plate size='lg'>404</Plate>
      <h1 className='mt-5 text-[2.6rem] leading-none'>{t('This road goes nowhere')}</h1>
      <p className='mt-2'><Link to='/' className='link'>{t('Go to the start page')}</Link></p>
    </div>
  </main>
)

export default NotFound
