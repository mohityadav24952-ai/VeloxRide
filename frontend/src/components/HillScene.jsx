import Landscape from './Landscape'
import VehicleArt from './VehicleArt'

// The road into Dehradun below the Mussoorie hills: lamps and headlamp at night, sun and clouds by day
const HillScene = ({ className = '', autoClass = 'w-[min(74vw,520px)]', lamps = true, type = 'auto' }) => (
  <div className={`pointer-events-none relative flex flex-col justify-end overflow-x-clip ${className}`} aria-hidden='true'>
    <Landscape className='landscape-soft absolute inset-x-0 bottom-[84px] top-0 md:bottom-[118px]' />
    {/* Street lamps pass by; their light also glides over the auto (see .vehicle-sheen) */}
    {lamps && <div className='street-lamp'><span /></div>}
    <div className='absolute inset-x-0 bottom-0 h-[92px] [background:var(--tar)] md:h-[128px]'>
      <div className='h-px bg-white/10' />
      <div className='road-dashes absolute inset-x-0 bottom-3 h-2.5 md:bottom-5 md:h-3' />
    </div>
    <VehicleArt lit type={type} className={`relative z-10 mb-7 ml-auto mr-[12%] md:mb-10 ${autoClass}`} />
  </div>
)

export default HillScene
