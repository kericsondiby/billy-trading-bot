import type { SVGProps } from 'react'

// Hand-drawn 24×24 line icons on a single stroke weight, so the set reads as
// one family. Small enough to ship inline — a whole icon package would be
// several hundred kilobytes for the seven glyphs this console uses.

type IconProps = SVGProps<SVGSVGElement>

function Icon({ children, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  )
}

export const PulseIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M3 13h4l3 7 4-16 3 9h4" />
  </Icon>
)

export const LedgerIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H19v16H5.5A1.5 1.5 0 0 1 4 18.5Z" />
    <path d="M8 8.5h7M8 12h7M8 15.5h4" />
  </Icon>
)

export const KeyIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="8" cy="15" r="4" />
    <path d="m10.85 12.15 8.65-8.65M16 7l2.5 2.5M13.5 9.5 15.5 11.5" />
  </Icon>
)

export const DocIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10A.5.5 0 0 1 7 20Z" />
    <path d="M14 3.5V8h4M9.5 12.5h5M9.5 16h5" />
  </Icon>
)

export const MoonIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M20.5 14.2A8.4 8.4 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z" />
  </Icon>
)

export const SunIcon = (props: IconProps) => (
  <Icon {...props}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 4.5V2M12 22v-2.5M4.5 12H2M22 12h-2.5M6.2 6.2 4.4 4.4M19.6 19.6l-1.8-1.8M6.2 17.8l-1.8 1.8M19.6 4.4l-1.8 1.8" />
  </Icon>
)

export const SignOutIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M14 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h9" />
  </Icon>
)

export const CollapseIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 5v14M19 12H9m0 0 3.5-3.5M9 12l3.5 3.5" />
  </Icon>
)

export const ExpandIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 5v14M9 12h10m0 0-3.5-3.5M19 12l-3.5 3.5" />
  </Icon>
)

export const MenuIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </Icon>
)

export const CandlesIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M7 3v3M7 15v6M17 3v5M17 17v4" />
    <rect x="4.5" y="6" width="5" height="9" rx="1" />
    <rect x="14.5" y="8" width="5" height="9" rx="1" />
  </Icon>
)

export const ChevronRightIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="m9 5 7 7-7 7" />
  </Icon>
)

export const ChevronLeftIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="m15 5-7 7 7 7" />
  </Icon>
)

export const CheckIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Icon>
)

export const PlusIcon = (props: IconProps) => (
  <Icon {...props}>
    <path d="M12 5v14M5 12h14" />
  </Icon>
)

export const PhoneIcon = (props: IconProps) => (
  <Icon {...props}>
    <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
    <path d="M10.5 18.5h3" />
  </Icon>
)
