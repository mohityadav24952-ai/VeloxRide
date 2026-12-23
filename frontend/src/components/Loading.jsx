import { t } from '../utils/i18n'

const Loading = ({ text = t('Loading') }) => (
  <div className='grid min-h-dvh place-items-center p-6'>
    <div className='w-64 text-center' role='status'>
      <div className='road-line mb-4' />
      <p className='text-muted'>{text}</p>
    </div>
  </div>
)

export default Loading
