/** Inline SVG icons (no emoji as UI per the style guide). Stroke = currentColor. */
import type { CSSProperties } from 'react';

type P = { size?: number; className?: string; style?: CSSProperties };

const wrap = (children: React.ReactNode) =>
  function Icon({ size = 16, className, style }: P) {
    return (
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        style={style}
      >
        {children}
      </svg>
    );
  };

export const IconDashboard = wrap(
  <>
    <rect x="3" y="3" width="7" height="9" rx="1.5" />
    <rect x="14" y="3" width="7" height="5" rx="1.5" />
    <rect x="14" y="12" width="7" height="9" rx="1.5" />
    <rect x="3" y="16" width="7" height="5" rx="1.5" />
  </>,
);
export const IconAgents = wrap(
  <>
    <circle cx="9" cy="8" r="3" />
    <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
    <path d="M16 7a3 3 0 0 1 0 6" />
    <path d="M19.5 19a5 5 0 0 0-3.5-4.7" />
  </>,
);
export const IconWorkflows = wrap(
  <>
    <rect x="3" y="4" width="6" height="5" rx="1.2" />
    <rect x="15" y="4" width="6" height="5" rx="1.2" />
    <rect x="9" y="15" width="6" height="5" rx="1.2" />
    <path d="M6 9v3h12V9M12 12v3" />
  </>,
);
export const IconChannels = wrap(
  <>
    <path d="m21.5 4-9 13.5-3-4.5-6-2 18-7Z" />
    <path d="m21.5 4-9.5 9" />
  </>,
);
export const IconMessages = wrap(<path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.6L3 21l1.9-5.6A8.5 8.5 0 1 1 21 11.5Z" />);
export const IconSettings = wrap(
  <>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 0 1-4 0v-.1a1.6 1.6 0 0 0-2.7-1.1l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.6 1.6 0 0 0 4 15a2 2 0 0 1 0-4 1.6 1.6 0 0 0 1.1-2.7l-.1-.1A2 2 0 1 1 7.8 5.4l.1.1A1.6 1.6 0 0 0 10.6 4.6V4a2 2 0 0 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.6 1.6 0 0 0 20 11a2 2 0 0 1 0 4Z" />
  </>,
);
export const IconPlay = wrap(<path d="m6 4 14 8-14 8V4Z" />);
export const IconPlus = wrap(<path d="M12 5v14M5 12h14" />);
export const IconCheck = wrap(<path d="M5 13l4 4L19 7" />);
export const IconRefresh = wrap(
  <>
    <path d="M3 12a9 9 0 0 1 15-6.7L21 8" />
    <path d="M21 3v5h-5" />
  </>,
);
export const IconClock = wrap(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </>,
);
export const IconArrowRight = wrap(<path d="M5 12h14M13 6l6 6-6 6" />);
export const IconArrowLeft = wrap(<path d="M19 12H5M11 6l-6 6 6 6" />);
export const IconArrowUp = wrap(<path d="M12 19V5M5 12l7-7 7 7" />);
export const IconArrowDown = wrap(<path d="M12 5v14M5 12l7 7 7-7" />);
export const IconSearch = wrap(
  <>
    <circle cx="11" cy="11" r="7" />
    <path d="m21 21-4.3-4.3" />
  </>,
);
export const IconCode = wrap(<path d="m16 18 6-6-6-6M8 6l-6 6 6 6" />);
export const IconShield = wrap(<path d="M12 2 3 7v10l9 5 9-5V7l-9-5Z" />);
export const IconList = wrap(<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />);
export const IconGrid = wrap(
  <>
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <rect x="14" y="14" width="7" height="7" rx="1" />
  </>,
);
export const IconTrash = wrap(
  <>
    <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
  </>,
);
export const IconStop = wrap(<rect x="6" y="6" width="12" height="12" rx="2" />);
export const IconDownload = wrap(
  <>
    <path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
  </>,
);
export const IconAlert = wrap(
  <>
    <path d="M12 9v4M12 17h.01" />
    <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
  </>,
);
export const IconBolt = wrap(<path d="M13 2 3 14h7l-1 8 10-12h-7l1-8Z" />);
export const IconInbox = wrap(
  <>
    <path d="M22 12h-6l-2 3h-4l-2-3H2" />
    <path d="M5.5 5h13l3.5 7v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6l3.5-7Z" />
  </>,
);
