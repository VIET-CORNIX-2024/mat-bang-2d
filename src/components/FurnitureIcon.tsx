import React from 'react';

interface FurnitureIconProps {
  icon: string;
  size?: number;
  className?: string;
}

/**
 * Compact top-down architectural SVG icon for each furniture catalog item.
 * Uses `currentColor` so it adapts cleanly to both Dark and Light modes.
 */
export const FurnitureIcon: React.FC<FurnitureIconProps> = ({
  icon,
  size = 18,
  className = '',
}) => {
  const s = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.55,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className: `shrink-0 ${className}`,
  };

  switch (icon) {
    case 'sofa':
      return (
        <svg {...s}>
          <rect x="3" y="8" width="18" height="9" rx="1.5" />
          <path d="M5.5 8V6.5A1.5 1.5 0 0 1 7 5h10a1.5 1.5 0 0 1 1.5 1.5V8" />
          <path d="M3 11.5h2.5v5.5M18.5 17v-5.5H21" />
          <path d="M9 8v9M15 8v9" />
        </svg>
      );
    case 'sofa-1':
      return (
        <svg {...s}>
          <rect x="5" y="7" width="14" height="11" rx="2" />
          <path d="M7.5 7v2.5h9V7M5 10.5h2.5v7.5M16.5 18v-7.5H19" />
        </svg>
      );
    case 'sofa-l':
      return (
        <svg {...s}>
          <path d="M3 5h18v7H10v7H3V5Z" />
          <path d="M5.5 5v2.5H19M3 14.5h7" />
        </svg>
      );
    case 'sofa-u':
      return (
        <svg {...s}>
          <path d="M3 5h18v14h-5.5v-8h-7v8H3V5Z" />
          <path d="M5.5 5v2.5h13V5" />
        </svg>
      );
    case 'table':
      return (
        <svg {...s}>
          <rect x="4" y="6" width="16" height="12" rx="2" />
          <rect x="7" y="9" width="10" height="6" rx="1" strokeWidth="1" opacity="0.55" />
        </svg>
      );
    case 'table-round':
      return (
        <svg {...s}>
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="5" strokeWidth="1" opacity="0.55" />
        </svg>
      );
    case 'tv':
      return (
        <svg {...s}>
          <rect x="3" y="8" width="18" height="8" rx="1" />
          <path d="M7 11.5h10" strokeWidth="2.2" />
          <path d="M12 11.5v2" />
        </svg>
      );
    case 'bookshelf':
      return (
        <svg {...s}>
          <rect x="3" y="7" width="18" height="10" rx="1" />
          <path d="M7.5 7v10M12 7v10M16.5 7v10" />
        </svg>
      );
    case 'piano':
      return (
        <svg {...s}>
          <rect x="3" y="6" width="18" height="12" rx="1" />
          <path d="M3 14h18" />
          <path d="M6.5 14v4M9.5 14v4M12.5 14v4M15.5 14v4M18.5 14v4" strokeWidth="1.2" />
        </svg>
      );
    case 'rug':
      return (
        <svg {...s}>
          <rect x="3" y="5" width="18" height="14" rx="1" strokeDasharray="2.5 1.8" />
          <rect x="6" y="8" width="12" height="8" rx="0.5" strokeWidth="1" opacity="0.6" />
        </svg>
      );
    case 'plant':
      return (
        <svg {...s}>
          <circle cx="12" cy="12" r="5" />
          <path d="M12 4v3M12 17v3M4 12h3M17 12h3M6.5 6.5l2.2 2.2M15.3 15.3l2.2 2.2M17.5 6.5l-2.2 2.2M8.7 15.3l-2.2 2.2" />
        </svg>
      );
    case 'bed':
      return (
        <svg {...s}>
          <rect x="4" y="3" width="16" height="18" rx="1.5" />
          <rect x="6" y="5" width="5" height="3.5" rx="0.8" />
          <rect x="13" y="5" width="5" height="3.5" rx="0.8" />
          <path d="M4 11h16" />
        </svg>
      );
    case 'bed-single':
      return (
        <svg {...s}>
          <rect x="6" y="3" width="12" height="18" rx="1.5" />
          <rect x="8.5" y="5" width="7" height="3.5" rx="0.8" />
          <path d="M6 11h12" />
        </svg>
      );
    case 'bed-round':
      return (
        <svg {...s}>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M7.5 14a5.5 5.5 0 0 0 9 0" />
          <rect x="8" y="6.8" width="3.5" height="2.4" rx="0.7" />
          <rect x="12.5" y="6.8" width="3.5" height="2.4" rx="0.7" />
        </svg>
      );
    case 'bunk-bed':
      return (
        <svg {...s}>
          <rect x="5" y="3" width="13" height="18" rx="1.2" />
          <rect x="7.5" y="5" width="8" height="3.2" rx="0.7" />
          <path d="M18 7h2v10h-2M18 10.3h2M18 13.6h2" strokeWidth="1.2" />
        </svg>
      );
    case 'crib':
      return (
        <svg {...s}>
          <rect x="6" y="4" width="12" height="16" rx="1.2" />
          <rect x="8" y="6" width="8" height="12" rx="0.6" strokeWidth="1" opacity="0.65" />
        </svg>
      );
    case 'wardrobe':
      return (
        <svg {...s}>
          <rect x="3" y="7" width="18" height="10" rx="1" />
          <path d="M3 12h18" />
          <path d="M7 7l10 10M17 7L7 17" strokeWidth="1" opacity="0.45" />
        </svg>
      );
    case 'vanity':
      return (
        <svg {...s}>
          <rect x="4" y="5" width="16" height="8" rx="1" />
          <path d="M7 7h10" strokeWidth="1.2" />
          <circle cx="12" cy="17" r="2.5" />
        </svg>
      );
    case 'desk':
      return (
        <svg {...s}>
          <rect x="3" y="6" width="18" height="9" rx="1" />
          <path d="M9 15v2a3 3 0 0 0 6 0v-2" />
        </svg>
      );
    case 'chair':
      return (
        <svg {...s}>
          <rect x="6.5" y="6" width="11" height="12" rx="2" />
          <path d="M6.5 9.5h11" />
        </svg>
      );
    case 'kitchen':
      return (
        <svg {...s}>
          <rect x="3" y="6" width="18" height="12" rx="1" />
          <circle cx="8" cy="10" r="1.8" />
          <circle cx="8" cy="14.5" r="1.2" />
          <circle cx="15" cy="10" r="1.2" />
          <circle cx="15" cy="14.5" r="1.8" />
        </svg>
      );
    case 'kitchen-l':
      return (
        <svg {...s}>
          <path d="M3 4h18v6H9v10H3V4Z" />
          <circle cx="14.5" cy="7" r="1.3" />
          <circle cx="18" cy="7" r="1" />
        </svg>
      );
    case 'stove':
      return (
        <svg {...s}>
          <rect x="4" y="6" width="16" height="12" rx="1.2" />
          <circle cx="8.8" cy="12" r="2.6" />
          <circle cx="15.2" cy="12" r="2.6" />
        </svg>
      );
    case 'dining-4':
      return (
        <svg {...s}>
          <rect x="6" y="7" width="12" height="10" rx="1.2" />
          <path d="M8.5 4.8h2.5M13 4.8h2.5M8.5 19.2h2.5M13 19.2h2.5" />
        </svg>
      );
    case 'dining-6':
      return (
        <svg {...s}>
          <rect x="5" y="7" width="14" height="10" rx="1.2" />
          <path d="M7.5 4.8h2M11 4.8h2M14.5 4.8h2M7.5 19.2h2M11 19.2h2M14.5 19.2h2" />
        </svg>
      );
    case 'dining-8':
      return (
        <svg {...s}>
          <rect x="3.5" y="7.5" width="17" height="9" rx="1.2" />
          <path d="M6 5.2h2M9.5 5.2h2M13 5.2h2M16.5 5.2h2M6 18.8h2M9.5 18.8h2M13 18.8h2M16.5 18.8h2" />
        </svg>
      );
    case 'dining-round':
      return (
        <svg {...s}>
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="4.8" r="1.2" />
          <circle cx="12" cy="19.2" r="1.2" />
          <circle cx="5.7" cy="8.4" r="1.2" />
          <circle cx="18.3" cy="8.4" r="1.2" />
          <circle cx="5.7" cy="15.6" r="1.2" />
          <circle cx="18.3" cy="15.6" r="1.2" />
        </svg>
      );
    case 'fridge':
      return (
        <svg {...s}>
          <rect x="6" y="5" width="12" height="14" rx="1.5" />
          <path d="M6 15h12" />
          <path d="M12 15v4" />
        </svg>
      );
    case 'sink':
      return (
        <svg {...s}>
          <rect x="4" y="6" width="16" height="12" rx="2" />
          <rect x="7" y="9" width="10" height="7" rx="1.5" />
          <circle cx="12" cy="12.5" r="1" />
          <path d="M12 6v2.5" />
        </svg>
      );
    case 'toilet':
      return (
        <svg {...s}>
          <rect x="7" y="4" width="10" height="5" rx="1" />
          <ellipse cx="12" cy="14.5" rx="4.5" ry="5.5" />
        </svg>
      );
    case 'urinal':
      return (
        <svg {...s}>
          <rect x="7" y="4" width="10" height="13" rx="4" />
          <ellipse cx="12" cy="11.5" rx="2.5" ry="3.5" strokeWidth="1" opacity="0.65" />
        </svg>
      );
    case 'shower':
      return (
        <svg {...s}>
          <rect x="4" y="4" width="16" height="16" rx="1.5" />
          <path d="M4 4l16 16M20 4L4 20" strokeWidth="1" opacity="0.55" />
          <circle cx="12" cy="12" r="1.5" />
        </svg>
      );
    case 'bathtub':
      return (
        <svg {...s}>
          <rect x="3" y="6" width="18" height="12" rx="2.5" />
          <rect x="5.5" y="8.5" width="13" height="7" rx="3" strokeWidth="1.2" />
          <circle cx="7.5" cy="12" r="0.8" />
        </svg>
      );
    case 'bathtub-corner':
      return (
        <svg {...s}>
          <path d="M4 4h16A16 16 0 0 1 4 20V4Z" />
          <path d="M6.5 6.5h9a9 9 0 0 1-9 9v-9Z" strokeWidth="1" opacity="0.6" />
        </svg>
      );
    case 'washer':
      return (
        <svg {...s}>
          <rect x="4" y="4" width="16" height="16" rx="1.5" />
          <path d="M4 8h16" />
          <circle cx="12" cy="13.5" r="4" />
        </svg>
      );
    case 'altar':
      return (
        <svg {...s}>
          <rect x="3" y="6" width="18" height="12" rx="1" />
          <circle cx="12" cy="12" r="2.2" />
          <path d="M6.5 9.5h1.5M16 9.5h1.5" />
          <path d="M3 15h18" strokeWidth="1" opacity="0.55" />
        </svg>
      );
    case 'stairs':
      return (
        <svg {...s}>
          <rect x="5" y="3" width="14" height="18" rx="1" />
          <path d="M5 7h14M5 11h14M5 15h14" />
          <path d="M12 19V5m0 0-2.5 2.5M12 5l2.5 2.5" strokeWidth="1.2" />
        </svg>
      );
    case 'stairs-u':
      return (
        <svg {...s}>
          <rect x="3" y="3" width="18" height="18" rx="1" />
          <path d="M3 9h18M12 9v12" />
          <path d="M3 13h9M12 13h9M3 17h9M12 17h9" strokeWidth="1.1" />
        </svg>
      );
    case 'stairs-spiral':
      return (
        <svg {...s}>
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="12" cy="12" r="1.8" />
          <path d="M12 3.5v6.7M12 13.8v6.7M3.5 12h6.7M13.8 12h6.7M6 6l4.7 4.7M13.3 13.3L18 18M18 6l-4.7 4.7M10.7 13.3L6 18" strokeWidth="1.1" />
        </svg>
      );
    case 'elevator':
      return (
        <svg {...s}>
          <rect x="4" y="4" width="16" height="16" rx="1" />
          <rect x="6.5" y="6.5" width="11" height="11" rx="0.5" />
          <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" strokeWidth="1" />
        </svg>
      );
    case 'column':
      return (
        <svg {...s}>
          <rect x="6" y="6" width="12" height="12" rx="0.5" fill="currentColor" fillOpacity="0.22" />
          <path d="M6 6l12 12M18 6L6 18" strokeWidth="1.2" />
        </svg>
      );
    case 'column-round':
      return (
        <svg {...s}>
          <circle cx="12" cy="12" r="6.5" fill="currentColor" fillOpacity="0.2" />
          <path d="M7.4 7.4l9.2 9.2M16.6 7.4l-9.2 9.2" strokeWidth="1.1" />
        </svg>
      );
    case 'partition':
      return (
        <svg {...s}>
          <rect x="2.5" y="9.5" width="19" height="5" rx="0.8" />
          <path d="M6.5 9.5v5M10.5 9.5v5M14.5 9.5v5M18 9.5v5" strokeWidth="1.1" />
        </svg>
      );
    case 'car':
      return (
        <svg {...s}>
          <rect x="6.5" y="2.5" width="11" height="19" rx="3" />
          <path d="M8 8h8M8 16h8" strokeWidth="1.2" />
          <rect x="8.5" y="9.5" width="7" height="5" rx="1" strokeWidth="1" />
        </svg>
      );
    case 'motorbike':
      return (
        <svg {...s}>
          <rect x="10.2" y="2.5" width="3.6" height="5" rx="1.5" />
          <rect x="10" y="16.5" width="4" height="5" rx="1.5" />
          <rect x="8.5" y="7" width="7" height="10" rx="2.5" />
          <path d="M6 7.5h12" />
        </svg>
      );
    default:
      return (
        <svg {...s}>
          <rect x="5" y="5" width="14" height="14" rx="2" />
        </svg>
      );
  }
};
