import { useId } from 'react'

// A labelled input. Pass `children` to use a <select>'s options instead.
const Field = ({ label, hint, children, ...props }) => {
  const id = useId()
  const Input = children ? 'select' : 'input'
  return (
    <div>
      <label htmlFor={id} className='mb-1 block font-bold'>{label}</label>
      <Input id={id} className='field' aria-describedby={hint ? `${id}-hint` : undefined} {...props}>{children}</Input>
      {hint && <p id={`${id}-hint`} className='mt-1 text-sm text-muted'>{hint}</p>}
    </div>
  )
}

export default Field
