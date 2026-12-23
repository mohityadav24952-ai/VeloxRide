import Landscape from './Landscape'
import VehicleArt from './VehicleArt'

// A vehicle below the hills: driving while we search or wait, parked while the captain is offline
const RoadScene = ({ type = 'auto', parked = false }) => (
  <div className='road-scene relative isolate overflow-hidden rounded-3xl pt-9' aria-hidden='true'>
    <Landscape className='absolute inset-x-0 bottom-14 top-0 -z-10' />
    <div className='absolute inset-x-0 bottom-0 h-14 bg-[var(--tar-foot)]' />
    <div className={`road-dashes absolute inset-x-0 bottom-2 h-2 ${parked ? '![animation:none]' : ''}`} />
    <VehicleArt lit={!parked} frame={parked ? 0 : undefined} type={type === 'moto' ? 'rider' : type} className={`relative mx-auto mb-3 ${{ auto: 'w-52', car: 'w-60', moto: 'w-40' }[type]}`} />
  </div>
)

export default RoadScene
