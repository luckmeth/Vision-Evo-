import { cn } from '@/lib/utils'

interface LogoProps {
  className?: string
}

export function NexaMindLogo({ className }: LogoProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('text-nexamind-500', className)}
    >
      {/* Hexagonal base */}
      <path
        d="M16 2L28 9V23L16 30L4 23V9L16 2Z"
        fill="currentColor"
        fillOpacity="0.15"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      {/* Neural connections */}
      <circle cx="16" cy="16" r="3" fill="currentColor" />
      <circle cx="10" cy="11" r="1.5" fill="currentColor" fillOpacity="0.7" />
      <circle cx="22" cy="11" r="1.5" fill="currentColor" fillOpacity="0.7" />
      <circle cx="10" cy="21" r="1.5" fill="currentColor" fillOpacity="0.7" />
      <circle cx="22" cy="21" r="1.5" fill="currentColor" fillOpacity="0.7" />
      <line x1="13" y1="15" x2="11" y2="12" stroke="currentColor" strokeWidth="1" strokeOpacity="0.5" />
      <line x1="19" y1="15" x2="21" y2="12" stroke="currentColor" strokeWidth="1" strokeOpacity="0.5" />
      <line x1="13" y1="17" x2="11" y2="20" stroke="currentColor" strokeWidth="1" strokeOpacity="0.5" />
      <line x1="19" y1="17" x2="21" y2="20" stroke="currentColor" strokeWidth="1" strokeOpacity="0.5" />
    </svg>
  )
}
