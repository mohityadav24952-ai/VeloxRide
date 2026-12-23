import { t } from '../utils/i18n'

// What is painted on the back of every truck and auto in the hills
const SLOGANS = [t('Horn OK please'), t('Dheere chalo, ghar pahuncho'), t('Chalti ka naam gaadi'), t('Phir milenge')]

// Buransh, the red rhododendron of these hills
const Buransh = () => (
  <svg viewBox='-20 -20 40 40' className='h-[0.9em] w-[0.9em] shrink-0'>
    {Array.from({ length: 5 }, (_, i) => <ellipse key={i} cy='-9.5' rx='7' ry='9' fill={i % 2 ? '#e2466f' : '#f2668a'} transform={`rotate(${i * 72})`} />)}
    <circle r='5' fill='#8f1f45' /><circle r='1.8' fill='#ffe3dc' />
  </svg>
)

const SloganBand = () => (
  <div className='slogans' aria-hidden='true'>
    <div className='slogans-row'>
      {[0, 1, 2, 3].map(copy => SLOGANS.map(slogan => <span key={copy + slogan} className='flex items-center gap-8 pr-8'>{slogan}<Buransh /></span>))}
    </div>
  </div>
)

export default SloganBand
