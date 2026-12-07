import { useId } from "react"
import type { DockAppId } from "./data"

export function DockAppIcon({
  id,
  className,
}: {
  id: DockAppId
  className?: string
}) {
  const uid = useId().replace(/:/g, "")

  switch (id) {
    case "terminal":
      return (
        <svg
          className={className}
          viewBox="0 0 56 56"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`${uid}-bg`} x1="28" y1="2" x2="28" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#26262a" />
              <stop offset="100%" stopColor="#101012" />
            </linearGradient>
            <linearGradient id={`${uid}-rim`} x1="28" y1="2" x2="28" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.04" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="52" height="52" rx="13" fill={`url(#${uid}-bg)`} />
          <rect x="2.5" y="2.5" width="51" height="51" rx="12.5" stroke={`url(#${uid}-rim)`} />
          <rect x="7" y="7" width="42" height="42" rx="8.5" fill="#09090b" stroke="#27272a" strokeWidth="1" />
          <path
            d="M16 21.5L23.5 28L16 34.5"
            stroke="#34d399"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="27.5" y="32" width="12.5" height="3.2" rx="1.6" fill="#fafafa" />
          <circle cx="13.5" cy="12.5" r="1.4" fill="#52525b" />
          <circle cx="18" cy="12.5" r="1.4" fill="#52525b" />
          <circle cx="22.5" cy="12.5" r="1.4" fill="#34d399" />
        </svg>
      )

    case "figma":
      return (
        <svg
          className={className}
          viewBox="0 0 56 56"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`${uid}-bg`} x1="28" y1="2" x2="28" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#27272b" />
              <stop offset="100%" stopColor="#121215" />
            </linearGradient>
            <linearGradient id={`${uid}-rim`} x1="28" y1="2" x2="28" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.05" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="52" height="52" rx="13" fill={`url(#${uid}-bg)`} />
          <rect x="2.5" y="2.5" width="51" height="51" rx="12.5" stroke={`url(#${uid}-rim)`} />
          <path d="M22.5 11.5H28V22.5H22.5C19.46 22.5 17 20.04 17 17C17 13.96 19.46 11.5 22.5 11.5Z" fill="#f43f5e" />
          <path d="M28 11.5H33.5C36.54 11.5 39 13.96 39 17C39 20.04 36.54 22.5 33.5 22.5H28V11.5Z" fill="#fb923c" />
          <path d="M22.5 22.5H28V33.5H22.5C19.46 33.5 17 31.04 17 28C17 24.96 19.46 22.5 22.5 22.5Z" fill="#a78bfa" />
          <circle cx="33.5" cy="28" r="5.5" fill="#2dd4bf" />
          <path d="M22.5 33.5H28V39C28 42.04 25.54 44.5 22.5 44.5C19.46 44.5 17 42.04 17 39C17 35.96 19.46 33.5 22.5 33.5Z" fill="#34d399" />
        </svg>
      )

    case "linear":
      return (
        <svg
          className={className}
          viewBox="0 0 56 56"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`${uid}-bg`} x1="28" y1="2" x2="28" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#2c2c32" />
              <stop offset="100%" stopColor="#121215" />
            </linearGradient>
            <linearGradient id={`${uid}-rim`} x1="28" y1="2" x2="28" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.06" />
            </linearGradient>
            <clipPath id={`${uid}-disc`}>
              <circle cx="28" cy="28" r="15.5" />
            </clipPath>
          </defs>
          <rect x="2" y="2" width="52" height="52" rx="13" fill={`url(#${uid}-bg)`} />
          <rect x="2.5" y="2.5" width="51" height="51" rx="12.5" stroke={`url(#${uid}-rim)`} />
          <circle cx="28" cy="28" r="15.5" fill="#fafafa" />
          <g clipPath={`url(#${uid}-disc)`}>
            <path d="M9 28L28 47L24 51L5 32Z" fill="#18181b" />
            <path d="M12 20L36 44L33 47L9 23Z" fill="#18181b" />
            <path d="M16 14L42 40L39.5 42.5L13.5 16.5Z" fill="#18181b" />
          </g>
          <circle cx="28" cy="28" r="15.5" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1" />
        </svg>
      )

    case "arc":
      return (
        <svg
          className={className}
          viewBox="0 0 56 56"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`${uid}-bg`} x1="10" y1="4" x2="46" y2="52" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#351b14" />
              <stop offset="55%" stopColor="#1e1312" />
              <stop offset="100%" stopColor="#111011" />
            </linearGradient>
            <linearGradient id={`${uid}-stroke`} x1="14" y1="12" x2="42" y2="44" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="55%" stopColor="#ff4d00" />
              <stop offset="100%" stopColor="#f43f5e" />
            </linearGradient>
            <linearGradient id={`${uid}-rim`} x1="28" y1="2" x2="28" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.06" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="52" height="52" rx="13" fill={`url(#${uid}-bg)`} />
          <rect x="2.5" y="2.5" width="51" height="51" rx="12.5" stroke={`url(#${uid}-rim)`} />
          <path
            d="M15 40C15 24.5 21 15 28 15C35 15 41 24.5 41 40"
            stroke={`url(#${uid}-stroke)`}
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <path
            d="M20.5 40C20.5 29.8 24 23 28 23C32 23 35.5 29.8 35.5 40"
            stroke="#fafafa"
            strokeOpacity="0.88"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path d="M18.5 34.5H37.5" stroke="#fbbf24" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="28" cy="15" r="2.4" fill="#fafafa" />
        </svg>
      )

    case "git":
      return (
        <svg
          className={className}
          viewBox="0 0 56 56"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`${uid}-bg`} x1="28" y1="2" x2="28" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#291c18" />
              <stop offset="100%" stopColor="#131010" />
            </linearGradient>
            <linearGradient id={`${uid}-rim`} x1="28" y1="2" x2="28" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ff4d00" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.05" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="52" height="52" rx="13" fill={`url(#${uid}-bg)`} />
          <rect x="2.5" y="2.5" width="51" height="51" rx="12.5" stroke={`url(#${uid}-rim)`} />
          <path d="M21 17V39" stroke="#ff4d00" strokeWidth="3.2" strokeLinecap="round" />
          <path
            d="M21 25C21 20.5 35 24 35 17"
            stroke="#fb923c"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M35 17V27C35 32.5 28 33 21 33"
            stroke="#fafafa"
            strokeOpacity="0.72"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle cx="21" cy="16.5" r="4" fill="#fafafa" stroke="#ff4d00" strokeWidth="2.4" />
          <circle cx="35" cy="16.5" r="4" fill="#ff4d00" stroke="#fafafa" strokeWidth="2" />
          <circle cx="21" cy="39.5" r="4" fill="#fafafa" stroke="#ff4d00" strokeWidth="2.4" />
        </svg>
      )

    case "synth":
      return (
        <svg
          className={className}
          viewBox="0 0 56 56"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`${uid}-bg`} x1="28" y1="2" x2="28" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#261f33" />
              <stop offset="100%" stopColor="#121017" />
            </linearGradient>
            <linearGradient id={`${uid}-wave`} x1="10" y1="28" x2="46" y2="28" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#c4b5fd" />
              <stop offset="50%" stopColor="#a78bfa" />
              <stop offset="100%" stopColor="#ff4d00" />
            </linearGradient>
            <linearGradient id={`${uid}-rim`} x1="28" y1="2" x2="28" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.06" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="52" height="52" rx="13" fill={`url(#${uid}-bg)`} />
          <rect x="2.5" y="2.5" width="51" height="51" rx="12.5" stroke={`url(#${uid}-rim)`} />
          <line x1="10" y1="28" x2="46" y2="28" stroke="#ffffff" strokeOpacity="0.14" strokeWidth="1" />
          <path
            d="M11 28C14.5 14.5 18 14.5 21.5 28C25 41.5 28.5 41.5 32 28C35.5 14.5 39 14.5 42.5 28L45 33"
            stroke={`url(#${uid}-wave)`}
            strokeWidth="3.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="16.5" cy="18" r="2.2" fill="#fafafa" />
          <circle cx="37.2" cy="18" r="2.6" fill="#ff4d00" />
          <rect x="13" y="42" width="30" height="2.4" rx="1.2" fill="#27272a" />
          <rect x="13" y="42" width="19" height="2.4" rx="1.2" fill="#a78bfa" />
        </svg>
      )

    case "notes":
      return (
        <svg
          className={className}
          viewBox="0 0 56 56"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`${uid}-cap`} x1="28" y1="2" x2="28" y2="17" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#d97706" />
            </linearGradient>
            <linearGradient id={`${uid}-bg`} x1="28" y1="16" x2="28" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#262629" />
              <stop offset="100%" stopColor="#141417" />
            </linearGradient>
            <clipPath id={`${uid}-clip`}>
              <rect x="2" y="2" width="52" height="52" rx="13" />
            </clipPath>
          </defs>
          <g clipPath={`url(#${uid}-clip)`}>
            <rect x="2" y="2" width="52" height="52" fill={`url(#${uid}-bg)`} />
            <rect x="2" y="2" width="52" height="15" fill={`url(#${uid}-cap)`} />
            <line x1="2" y1="17" x2="54" y2="17" stroke="#09090b" strokeOpacity="0.45" strokeWidth="1" />
          </g>
          <rect x="2.5" y="2.5" width="51" height="51" rx="12.5" stroke="#ffffff" strokeOpacity="0.18" />
          <rect x="12" y="24" width="24" height="3" rx="1.5" fill="#fafafa" />
          <rect x="12" y="31.5" width="32" height="2.5" rx="1.25" fill="#a1a1aa" />
          <rect x="12" y="38.5" width="27" height="2.5" rx="1.25" fill="#71717a" />
          <rect x="12" y="45" width="16" height="2.5" rx="1.25" fill="#f59e0b" />
        </svg>
      )

    case "radar":
      return (
        <svg
          className={className}
          viewBox="0 0 56 56"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`${uid}-bg`} x1="28" y1="2" x2="28" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#16221e" />
              <stop offset="100%" stopColor="#0b110f" />
            </linearGradient>
            <linearGradient id={`${uid}-sweep`} x1="28" y1="28" x2="42" y2="14" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#34d399" stopOpacity="0.06" />
            </linearGradient>
            <linearGradient id={`${uid}-rim`} x1="28" y1="2" x2="28" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#34d399" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.05" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="52" height="52" rx="13" fill={`url(#${uid}-bg)`} />
          <rect x="2.5" y="2.5" width="51" height="51" rx="12.5" stroke={`url(#${uid}-rim)`} />
          <circle cx="28" cy="28" r="17" stroke="#10b981" strokeOpacity="0.28" strokeWidth="1.2" />
          <circle cx="28" cy="28" r="11" stroke="#10b981" strokeOpacity="0.42" strokeWidth="1.2" />
          <circle cx="28" cy="28" r="5" stroke="#34d399" strokeOpacity="0.65" strokeWidth="1.2" />
          <path d="M28 28L28 11A17 17 0 0 1 42.7 19.5Z" fill={`url(#${uid}-sweep)`} />
          <line x1="28" y1="28" x2="40" y2="16" stroke="#34d399" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="36.5" cy="19.5" r="2.6" fill="#fafafa" />
          <circle cx="28" cy="28" r="2.2" fill="#34d399" />
        </svg>
      )

    case "vault":
      return (
        <svg
          className={className}
          viewBox="0 0 56 56"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`${uid}-bg`} x1="28" y1="2" x2="28" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#2a2824" />
              <stop offset="100%" stopColor="#121214" />
            </linearGradient>
            <linearGradient id={`${uid}-rim`} x1="28" y1="2" x2="28" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.06" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="52" height="52" rx="13" fill={`url(#${uid}-bg)`} />
          <rect x="2.5" y="2.5" width="51" height="51" rx="12.5" stroke={`url(#${uid}-rim)`} />
          <polygon
            points="28,11 42.5,19.5 42.5,36.5 28,45 13.5,36.5 13.5,19.5"
            fill="#18181b"
            stroke="#d4d4d8"
            strokeOpacity="0.5"
            strokeWidth="1.6"
          />
          <circle cx="28" cy="28" r="8.5" stroke="#fbbf24" strokeWidth="2.2" />
          <line x1="28" y1="15.5" x2="28" y2="19.5" stroke="#fafafa" strokeWidth="2" strokeLinecap="round" />
          <line x1="28" y1="36.5" x2="28" y2="40.5" stroke="#fafafa" strokeWidth="2" strokeLinecap="round" />
          <line x1="17" y1="28" x2="20.5" y2="28" stroke="#fafafa" strokeWidth="2" strokeLinecap="round" />
          <line x1="35.5" y1="28" x2="39" y2="28" stroke="#fafafa" strokeWidth="2" strokeLinecap="round" />
          <circle cx="28" cy="27" r="2.6" fill="#fbbf24" />
          <rect x="26.8" y="28.2" width="2.4" height="4.4" rx="1.2" fill="#fbbf24" />
        </svg>
      )
  }
}
