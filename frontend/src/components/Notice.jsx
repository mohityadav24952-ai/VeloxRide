import { t } from '../utils/i18n'

const STYLES = {
  error: ['bg-danger-soft text-danger', 'ri-error-warning-line'],
  info: ['bg-tint text-[var(--notice)]', 'ri-information-line'],
}

const Notice = ({ type = 'error', children, onClose }) => {
  if (!children) return null
  const [style, icon] = STYLES[type]
  return (
    <div role={type === 'error' ? 'alert' : 'status'} className={`flex items-start gap-2.5 rounded-xl px-3.5 pb-2 pt-2.5 ${style}`}>
      <i className={`${icon} text-lg leading-6`} aria-hidden='true' />
      <p className='flex-1'>{children}</p>
      {onClose && (
        <button type='button' onClick={onClose} aria-label={t('Dismiss')} className='-mr-1 px-1'>
          <i className='ri-close-line text-lg leading-6' aria-hidden='true' />
        </button>
      )}
    </div>
  )
}

export default Notice
