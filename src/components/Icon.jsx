import React from 'react';

const paths = {
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  dashboard: <path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z" />,
  offers: <path d="M4 7h16v10H4zM8 4l1.5 3M16 4l-1.5 3M8 12h8" />,
  reports: <path d="M6 20V9M12 20V4M18 20v-7" />,
  users: <path d="M8 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8 2a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a5 5 0 0 1 10 0M11 20a5 5 0 0 1 10 0" />,
  shield: <path d="M12 3l7 3v6c0 5-3 8-7 9-4-1-7-4-7-9V6z" />,
  puzzle: <path d="M9 4h3a2 2 0 1 1 4 0h3v3a2 2 0 1 1 0 4v3h-3a2 2 0 1 1-4 0H9v3H6v-3a2 2 0 1 1 0-4V7h3z" />,
  tool: <path d="M6 8l2-2 10 10-2 2L6 8zm10-2l2-2 2 2-2 2-2-2zM4 20l4-1-3-3-1 4z" />,
  user: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0" />,
  wallet: <path d="M3 7h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H3V7zm0 0V5a2 2 0 0 1 2-2h12v4M16 13h5" />,
  support: <path d="M4 12a8 8 0 0 1 16 0v5h-4v-5a4 4 0 0 0-8 0v5H4v-5zm8 8h2" />,
  settings: <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm8 4l-2 .7a6.8 6.8 0 0 1-.3 1l1.2 1.8-1.7 1.7-1.8-1.2a6.8 6.8 0 0 1-1 .3L14 20h-4l-.7-2a6.8 6.8 0 0 1-1-.3l-1.8 1.2-1.7-1.7 1.2-1.8a6.8 6.8 0 0 1-.3-1L4 12l2-.7c.1-.3.2-.7.3-1L5.1 8.5l1.7-1.7 1.8 1.2c.3-.1.7-.2 1-.3L10 4h4l.7 2c.3.1.7.2 1 .3l1.8-1.2 1.7 1.7-1.2 1.8c.1.3.2.7.3 1L20 12z" />,
  arrowRight: <path d="M9 6l6 6-6 6" />,
  bell: <path d="M18 16H6l1-2v-3a5 5 0 0 1 10 0v3l1 2zm-8 3h4" />,
  globe: <path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18M4.5 7h15M4.5 17h15" />,
  palette: <path d="M12 3a9 9 0 1 0 0 18c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.3A4.7 4.7 0 0 0 22 9.7C22 6 17.5 3 12 3zM7.5 12a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3-4a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm5 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z" />,
  spark: <path d="M12 4l1.5 3.5L17 9l-3.5 1.5L12 14l-1.5-3.5L7 9l3.5-1.5L12 4z" />,
  // top bar, Shortcuts, Notifications and Admin menu (same outline style)
  bookmark: <path d="M7 4h10v16l-5-4-5 4z" />,
  chevronDown: <path d="M6 9l6 6 6-6" />,
  card: <path d="M3 6h18v12H3zM3 10h18M7 15h3" />,
  lifeRing: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4" /><path d="M5.6 5.6l3.6 3.6M14.8 14.8l3.6 3.6M18.4 5.6l-3.6 3.6M9.2 14.8l-3.6 3.6" /></>,
  history: <path d="M4 12a8 8 0 1 0 2.3-5.7L4 8.5M4 4v4.5h4.5M12 8v4l3 2" />,
  lock: <path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3" />,
  gift: <path d="M4 9h16v4H4zM6 13h12v7H6zM12 9v11M12 9c-1.5-3-5-3-5-1s3 1 5 1zm0 0c1.5-3 5-3 5-1s-3 1-5 1z" />,
  logout: <path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10" />,
  checkAll: <path d="M2 12l4 4 8-8M10 15l1 1 8-8" />,
  plusSquare: <path d="M4 4h16v16H4zM12 8v8M8 12h8" />,
  repeat: <path d="M4 9h13l-3-3M20 15H7l3 3" />,
  pulse: <path d="M3 12h4l2-5 4 10 2-5h6" />,
  list: <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  fileText: <path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6" />,
  link: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
  userCheck: <path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-6 9a6 6 0 0 1 12 0M16 11l2 2 4-4" />,
  login: <path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H8" />,
  flask: <path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3M7.5 15h9" />,
  shieldAlert: <path d="M12 3l7 3v6c0 5-3 8-7 9-4-1-7-4-7-9V6zM12 8v5M12 16h.01" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>
};

const Icon = ({ name, className = '' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {paths[name] ?? paths.dashboard}
  </svg>
);

export default Icon;
