import { VEHICLES } from '../utils/format'
import Field from './Field'
import { t } from '../utils/i18n'

// Name and vehicle fields shared by the sign-up and profile forms
const AccountFields = ({ role, form, setForm }) => {
  const bind = name => ({
    value: form[name],
    onChange: e => setForm({ ...form, [name]: e.target.value }),
  })

  return (
    <>
      <div className='grid grid-cols-2 gap-3'>
        <Field label={t('First name')} required minLength={2} autoComplete='given-name' {...bind('firstname')} />
        <Field label={t('Last name')} autoComplete='family-name' {...bind('lastname')} />
      </div>

      {role === 'captain' && (
        <>
          <div className='grid grid-cols-2 gap-3'>
            <Field label={t('Vehicle')} value={form.type}
              onChange={e => setForm({ ...form, type: e.target.value, capacity: VEHICLES[e.target.value].seats })}>
              {Object.entries(VEHICLES).map(([type, { kind }]) => <option key={type} value={type}>{kind}</option>)}
            </Field>
            <Field label={t('Seats for riders')} type='number' required min={1} max={8} {...bind('capacity')} />
          </div>
          <div className='grid grid-cols-2 gap-3'>
            <Field label={t('Number plate')} required minLength={4} maxLength={15} placeholder='UK07 AB 1234' {...bind('plate')} />
            <Field label={t('Colour')} required minLength={3} placeholder={t('Green')} {...bind('color')} />
          </div>
          <Field label={t('UPI ID (optional)')} placeholder='name@bank' autoCapitalize='none' {...bind('upiId')}
            hint={t('Riders scan a QR code to pay you directly. Without it, you collect cash.')} />
        </>
      )}
    </>
  )
}

export default AccountFields
