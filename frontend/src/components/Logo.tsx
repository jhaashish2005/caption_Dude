interface LogoProps {
  className?: string
}

export default function Logo({ className = '' }: LogoProps) {
  return (
    <svg className={className} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#48a680" />
      <rect x="7" y="8" width="13" height="2" rx="1" fill="white" />
      <rect x="7" y="12.5" width="10" height="2" rx="1" fill="white" opacity="0.8" />
      <rect x="7" y="17" width="7" height="2" rx="1" fill="white" opacity="0.6" />
      <path d="M21.5 14L24 16L21.5 18V14Z" fill="white" opacity="0.9" />
    </svg>
  )
}