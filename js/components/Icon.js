import React from "react";

const paths = {
  display: <><rect x="2" y="3" width="20" height="14" rx="2" /><path d="M12 17v4M8 21h8" /></>,
  diagram: <><rect x="3" y="3" width="18" height="12" rx="2" /><path d="M12 15v4M5 21v-2h14v2" /></>,
  layers: <path d="m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5" />,
  matrix: <><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M9 3v18M15 3v18M3 9h18M3 15h18" /></>,
  arrow: <path d="M4 12h16m-7-7 7 7-7 7" />,
  back: <path d="M20 12H4m7-7-7 7 7 7" />,
  play: <path d="M6 4v16l13-8z" fill="currentColor" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 7 0 0 1 16 0" /></>,
  refresh: <path d="M20 5v6h-6M4 19v-6h6M20 11a8 8 0 0 0-14-4M4 13a8 8 0 0 0 14 4" />,
  plus: <path d="M12 4v16M4 12h16" />,
  edit: <path d="m15 5 4 4M4 16 17 3a2.83 2.83 0 0 1 4 4L8 20l-5 1z" />,
};

export default function Icon({ name, size = 20 }) {
  return <svg width={size} height={size} className="taisto-icon" aria-hidden="true" focusable="false"
    viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {paths[name]}
  </svg>;
}
