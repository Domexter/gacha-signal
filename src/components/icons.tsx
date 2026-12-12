// Line icons from the mockup. All decorative (aria-hidden); the control carries the label.
import type { ReactNode } from "react";
type P = { size?: number };
const svg = (size: number, children: ReactNode, sw = 2) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} aria-hidden="true">
    {children}
  </svg>
);

export const Logo = ({ size = 28 }: P) => (
  <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
    <path d="M14 2 L26 14 L14 26 L2 14 Z" fill="none" stroke="#EDEDED" strokeWidth="2" />
    <path d="M14 8 L20 14 L14 20 L8 14 Z" fill="#EDEDED" />
  </svg>
);
export const IconExternal = ({ size = 14 }: P) => svg(size, <path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />);
export const IconBell = ({ size = 16 }: P) => svg(size, <><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10 21h4" /></>, 2.2);
export const IconBack = ({ size = 14 }: P) => svg(size, <path d="M15 5l-7 7 7 7" />);
export const IconNext = ({ size = 14 }: P) => svg(size, <path d="M9 5l7 7-7 7" />);
export const IconClose = ({ size = 16 }: P) => svg(size, <path d="M6 6l12 12M18 6L6 18" />);
export const IconCheck = ({ size = 14 }: P) => svg(size, <path d="M5 12l5 5L20 7" />);
export const IconPlus = ({ size = 14 }: P) => svg(size, <path d="M12 5v14M5 12h14" />);
export const IconEdit = ({ size = 15 }: P) => svg(size, <path d="M4 20h4L19 9l-4-4L4 16z" />);
export const IconCalendar = ({ size = 14 }: P) => svg(size, <><rect x="3" y="5" width="18" height="16" rx="1" /><path d="M3 10h18M8 3v4M16 3v4" /></>);
export const IconDiamond = ({ size = 14 }: P) => svg(size, <path d="M12 3l9 9-9 9-9-9z" />);
export const IconGear = ({ size = 14 }: P) =>
  svg(size, <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" /></>);
export const IconYoutube = ({ size = 14 }: P) => svg(size, <><rect x="2" y="5" width="20" height="14" rx="3" /><path d="M10 9l5 3-5 3z" /></>);
export const IconChat = ({ size = 14 }: P) => svg(size, <path d="M4 5h16v11H9l-5 4z" />);
export const IconFeed = ({ size = 20 }: P) => svg(size, <path d="M4 6h16M4 12h16M4 18h10" />);
export const IconLink = ({ size = 20 }: P) =>
  svg(size, <path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1" />);
export const IconWarn = ({ size = 12 }: P) => svg(size, <path d="M12 7v6M12 17v.5" />, 3);
export const IconPlay = ({ size = 16 }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 4l13 8-13 8z" fill="#EDEDED" />
  </svg>
);
export const IconTicket = ({ size = 16 }: P) =>
  svg(size, <><path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z" /><path d="M14 7v10" strokeDasharray="2 2" /></>);
export const IconCopy = ({ size = 14 }: P) => svg(size, <><rect x="8" y="8" width="12" height="12" /><path d="M16 8V4H4v12h4" /></>);
