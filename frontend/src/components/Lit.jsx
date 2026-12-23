import { useEffect, useRef, useState } from 'react'

// A heading that stands in the dark until a headlamp sweeps over it, once, when it comes
// into view.
const Lit = ({ as: Tag = 'h2', className = '', children }) => {
  const heading = useRef(null)
  const [on, setOn] = useState(false)

  useEffect(() => {
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      setOn(true)
      seen.disconnect()
    }, { threshold: 0.6 })
    seen.observe(heading.current)
    return () => seen.disconnect()
  }, [])

  return (
    <Tag ref={heading} className={`lit ${on ? 'lit-on' : ''} ${className}`}>
      <span className='lit-text'>
        {/* A line breaks between sentences before it breaks inside one */}
        {children.split(/(?<=[.।]) /).flatMap((sentence, i) => [i > 0 && ' ', <span key={i} className='inline-block'>{sentence}</span>])}
      </span>
    </Tag>
  )
}

export default Lit
