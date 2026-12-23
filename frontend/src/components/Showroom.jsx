import Landscape from './Landscape'
import Spin from './Spin'
import { VEHICLES } from '../utils/format'
import { t } from '../utils/i18n'

// How wide each one stands on the floor, so a bike does not look as big as a car
const WIDTHS = { auto: 'w-[86%] max-w-[640px]', car: 'w-[104%] max-w-[800px] -mx-[2%]', moto: 'w-[74%] max-w-[540px]' }

export const VehicleTabs = ({ type, onChange, className = '' }) => (
  <div className={`grid grid-cols-3 rounded-xl bg-mist/70 p-1 ${className}`} role='radiogroup' aria-label={t('Vehicle')}>
    {Object.entries(VEHICLES).map(([key, { kind }]) => (
      <button key={key} type='button' role='radio' aria-checked={type === key} onClick={() => onChange(key)} className='choice'>{kind}</button>
    ))}
  </div>
)

// A round floor on a terrace above the valley, with a vehicle to walk around
const Showroom = ({ type, face = 0, className = '' }) => (
  <div className={`relative isolate flex flex-col justify-end overflow-hidden ${className}`}>
    <Landscape className='absolute inset-x-0 bottom-[24%] top-0 -z-10' />
    <div className='showroom-floor absolute inset-x-0 bottom-0 -z-10 h-[24%]' aria-hidden='true' />
    <div className='relative mx-auto flex w-full justify-center pb-[7%]'>
      <div className='showroom-disc' aria-hidden='true' />
      <Spin key={type} type={type} face={face} className={`relative ${WIDTHS[type]}`} />
    </div>
    <p className='pointer-events-none absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-[#0b1030]/70 px-4 pb-1.5 pt-2 text-sm font-bold text-white'>
      <i className='ri-drag-move-2-line' aria-hidden='true' />{t('Drag to turn it around')}
    </p>
  </div>
)

export default Showroom
