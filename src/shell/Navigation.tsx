import { domAnimation, LazyMotion, m, useReducedMotion } from 'motion/react'
import { type Destination, destinations } from './destinations'
import './navigation.css'

interface Props {
  active: Destination
  due: number
  select: (page: Destination) => void
}
export function Navigation({ active, due, select }: Props) {
  const quiet = useReducedMotion()
  return (
    <LazyMotion features={domAnimation}>
      <nav aria-label="主导航" className="dock">
        {destinations.map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            aria-label={label}
            title={label}
            aria-description={id === 'review' && due > 0 ? `${due} 项待复习` : undefined}
            aria-current={id === active ? 'page' : undefined}
            onClick={() => select(id)}
          >
            {active === id && (
              <m.span
                className="dock-current"
                layoutId="active-tab"
                transition={
                  quiet ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 34, mass: 0.8 }
                }
              />
            )}
            <Icon size={22} aria-hidden="true" />
            {id === 'review' && due > 0 && <small aria-hidden="true">{due > 99 ? '99+' : due}</small>}
          </button>
        ))}
      </nav>
    </LazyMotion>
  )
}
