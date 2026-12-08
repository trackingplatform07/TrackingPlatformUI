import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Icon from './Icon';
import BrandLogo from './BrandLogo';
import { navItems, findPage } from './navItems';
import '../css/Header.css';

const AFFILIATES_API = 'https://localhost:7029/api/Affiliates';
const CHANGE_LOGS_API = 'https://localhost:7150/api/ChangeLogs';
const READ_KEY = 'nf-read-notifications';

// Shortcuts menu: quick links to existing pages, grouped like the sidebar
const SHORTCUTS = [
  {
    title: 'Offers',
    tone: 'green',
    items: [
      { label: 'Create Offer', note: 'Set up a new offer', icon: 'plusSquare', to: '/offers/create' },
      { label: 'Smart Offer', note: 'Rotate traffic across offers', icon: 'repeat', to: '/offers/smart' },
      { label: 'Offer Events', note: 'Manage conversion events', icon: 'pulse', to: '/offers/live' },
      { label: 'Offer Categories', note: 'Group offers by category', icon: 'list', to: '/offers/live' },
      { label: 'Pending Offer Request', note: 'Approve affiliate access requests', icon: 'clock', to: '/offers/approve-requests' },
    ],
  },
  {
    title: 'Affiliate',
    tone: 'blue',
    items: [
      { label: 'Affiliate Postback Logs', note: 'Postbacks sent to affiliates', icon: 'fileText', to: '/reports/affiliate-postback-logs' },
      { label: 'Affiliate Tracking URL', note: 'Generate affiliate tracking links', icon: 'link', to: '/offers/affiliate-links' },
      { label: 'Pending Affiliates', note: 'Review new affiliate signups', icon: 'userCheck', to: '/affiliates/pending' },
      { label: 'Affiliate Login/Signup URL', note: 'Share the affiliate portal links', icon: 'login', to: '/affiliate-signup' },
    ],
  },
  {
    title: 'Postback',
    tone: 'violet',
    items: [
      { label: 'Postback', note: 'Global postback setup', icon: 'repeat', to: '/offers/postback' },
      { label: 'Postback Test', note: 'Fire a test postback', icon: 'flask', to: '/affiliates/postback-test' },
    ],
  },
];

const readUser = () => {
  try {
    return JSON.parse(localStorage.getItem('user')) || null;
  } catch {
    return null;
  }
};

const readIds = () => {
  try {
    return JSON.parse(localStorage.getItem(READ_KEY)) || [];
  } catch {
    return [];
  }
};

const timeAgo = (value) => {
  const time = new Date(value).getTime();
  if (!time) return '';
  const minutes = Math.max(1, Math.round((Date.now() - time) / 60000));
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days > 1 ? 's' : ''} ago`;
};

const Header = ({ isSidebarCollapsed, onToggleSidebar, onMenuClick }) => {

  const location = useLocation();
  const [user] = useState(readUser);
  // which top-bar menu is open: 'shortcuts' | 'notifications' | 'user' | null
  const [openMenu, setOpenMenu] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [readNotificationIds, setReadNotificationIds] = useState(readIds);
  const actionsRef = useRef(null);

  useEffect(() => {
    if (!openMenu) return undefined;
    const close = (e) => { if (actionsRef.current && !actionsRef.current.contains(e.target)) setOpenMenu(null); };
    const onKey = (e) => { if (e.key === 'Escape') setOpenMenu(null); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

  // notifications: affiliates waiting for approval and the latest change-log entries
  useEffect(() => {
    const controller = new AbortController();
    const load = (url) => fetch(url, { headers: { accept: '*/*' }, signal: controller.signal })
      .then((response) => (response.ok ? response.json() : []))
      .catch(() => []);

    Promise.all([load(AFFILIATES_API), load(CHANGE_LOGS_API)]).then(([affiliates, changeLogs]) => {
      if (controller.signal.aborted) return;
      const pending = (Array.isArray(affiliates) ? affiliates : [])
        .filter((affiliate) => String(affiliate.status || '').toLowerCase() === 'pending')
        .map((affiliate) => ({
          id: `affiliate-${affiliate.id}`,
          icon: 'userCheck',
          tone: 'blue',
          title: 'New affiliate request',
          text: `${[affiliate.firstName, affiliate.lastName].filter(Boolean).join(' ') || affiliate.email} applied to join your network and is waiting for approval.`,
          time: affiliate.signupDate || affiliate.createdOn,
          to: '/affiliates/pending',
        }));
      const changes = (Array.isArray(changeLogs) ? changeLogs : [])
        .map((log) => ({
          id: `change-${log.id}`,
          icon: 'history',
          tone: 'green',
          title: `${log.changeType || 'Change'} ${String(log.actionType || '').toLowerCase()}`.trim(),
          text: [log.affectedEntity, log.actionBy && `by ${log.actionBy}`].filter(Boolean).join(' '),
          time: log.occurredOn,
          to: '/account/change-logs',
        }));
      const all = [...pending, ...changes]
        .sort((a, b) => new Date(b.time || 0) - new Date(a.time || 0))
        .slice(0, 12);
      setNotifications(all);
    });

    return () => controller.abort();
  }, []);

  const unreadCount = notifications.filter((item) => !readNotificationIds.includes(item.id)).length;

  const markAllRead = () => {
    const ids = [...new Set([...readNotificationIds, ...notifications.map((item) => item.id)])];
    setReadNotificationIds(ids);
    try { localStorage.setItem(READ_KEY, JSON.stringify(ids)); } catch { /* private mode */ }
  };

  const toggleMenu = (name) => setOpenMenu((current) => (current === name ? null : name));

  // On phones/tablets the sidebar is a slide-out drawer owned by <Sidebar />;
  // on desktop the button keeps collapsing/expanding it as before.
  const handleMenuClick = () => {
    if (window.matchMedia('(max-width: 991px)').matches) {
      window.dispatchEvent(new Event('nf:toggle-nav'));
    } else {
      (onToggleSidebar || onMenuClick)?.();
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('user');
    localStorage.removeItem('token');
  };

  // name of the open page (e.g. "Pending Affiliates") with its section's icon
  const section = findPage(navItems, location.pathname);

  const displayName = user?.firstName || user?.role || 'User';
  const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || displayName;

  return (
    <header className="of-header nf-topbar">

      <div className="nf-topbar-left">
        <button
          type="button"
          className="of-collapse-btn nf-top-btn"
          onClick={handleMenuClick}
          aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <Icon name="menu" className="of-top-icon" />
        </button>

        <Link to="/dashboard" className="nf-topbar-brand">
          <BrandLogo />
        </Link>

        {section && (
          <span className="nf-section-chip">
            <Icon name={section.icon} className="of-top-icon" />
            {section.label}
          </span>
        )}
      </div>

      <div className="of-top-actions nf-topbar-right" ref={actionsRef}>
        <div className="nf-top-menu">
          <button
            type="button"
            className={`of-shortcuts nf-top-link ${openMenu === 'shortcuts' ? 'is-open' : ''}`}
            onClick={() => toggleMenu('shortcuts')}
            aria-expanded={openMenu === 'shortcuts'}
          >
            <Icon name="bookmark" className="of-top-icon" />
            <span>Shortcuts</span>
            <Icon name="chevronDown" className="nf-top-caret" />
          </button>
          {openMenu === 'shortcuts' && (
            <div className="nf-dropdown nf-shortcuts-menu" role="menu">
              {SHORTCUTS.map((group) => (
                <section key={group.title} className={`nf-shortcuts-group tone-${group.tone}`}>
                  <h4>{group.title}</h4>
                  <div className="nf-shortcuts-grid">
                    {group.items.map((item) => (
                      <Link key={item.label} to={item.to} className="nf-shortcut" role="menuitem">
                        <span className="nf-shortcut-icon"><Icon name={item.icon} /></span>
                        <span className="nf-shortcut-text">
                          <strong>{item.label}</strong>
                          <small>{item.note}</small>
                        </span>
                        <Icon name="arrowRight" className="nf-shortcut-arrow" />
                      </Link>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>

        <Link to="/billing" className="nf-top-link">
          <Icon name="card" className="of-top-icon" />
          <span>Billing</span>
        </Link>

        <Link to="/support/call" className="nf-top-link">
          <Icon name="lifeRing" className="of-top-icon" />
          <span>Support</span>
        </Link>

        <div className="nf-top-menu">
          <button
            type="button"
            className={`nf-top-btn nf-bell ${openMenu === 'notifications' ? 'is-open' : ''}`}
            onClick={() => toggleMenu('notifications')}
            aria-expanded={openMenu === 'notifications'}
            aria-label={`Notifications (${unreadCount})`}
            title={`Notifications (${unreadCount})`}
          >
            <Icon name="bell" className="of-top-icon" />
            {unreadCount > 0 && <span className="nf-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>}
          </button>
          {openMenu === 'notifications' && (
            <div className="nf-dropdown nf-notifications-menu" role="menu">
              <div className="nf-notifications-head">
                <strong>Notifications</strong>
                {unreadCount > 0 && (
                  <button type="button" onClick={markAllRead}>
                    <Icon name="checkAll" /> Mark all as read
                  </button>
                )}
              </div>
              <div className="nf-notifications-list">
                {notifications.length === 0 && (
                  <div className="nf-notifications-empty">
                    <Icon name="bell" />
                    <span>You&apos;re all caught up</span>
                  </div>
                )}
                {notifications.map((item) => {
                  const unread = !readNotificationIds.includes(item.id);
                  return (
                    <Link key={item.id} to={item.to} className={`nf-notification ${unread ? 'is-unread' : ''}`} role="menuitem">
                      <span className={`nf-notification-icon tone-${item.tone}`}><Icon name={item.icon} /></span>
                      <span className="nf-notification-body">
                        <strong>{item.title}</strong>
                        {item.text && <span>{item.text}</span>}
                        {item.time && <small>{timeAgo(item.time)}</small>}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="nf-user nf-top-menu">
          <button type="button" className="nf-user-trigger" onClick={() => toggleMenu('user')} aria-expanded={openMenu === 'user'}>
            <span className="nf-user-avatar">{displayName.charAt(0).toUpperCase()}</span>
            <span className="nf-user-name">{displayName}</span>
            <Icon name="chevronDown" className="nf-top-caret" />
          </button>
          {openMenu === 'user' && (
            <div className="nf-dropdown nf-user-menu" role="menu">
              {user && (
                <div className="nf-user-head">
                  <span className="nf-user-head-avatar">{displayName.charAt(0).toUpperCase()}</span>
                  <span className="nf-user-head-text">
                    <strong>{fullName}</strong>
                    {user.email && <span>{user.email}</span>}
                    {user.role && <em>{user.role}</em>}
                  </span>
                </div>
              )}
              <Link to="/account/profile" role="menuitem"><span className="nf-menu-icon"><Icon name="user" /></span>Profile</Link>
              <Link to="/account/settings" role="menuitem"><span className="nf-menu-icon"><Icon name="settings" /></span>Settings</Link>
              {/* opens the Notifications tab of the Settings page */}
              <Link to="/account/settings" state={{ tab: 'Notifications' }} role="menuitem">
                <span className="nf-menu-icon"><Icon name="bell" /></span>Notifications
                {unreadCount > 0 && <span className="nf-badge nf-badge-inline">{unreadCount}</span>}
              </Link>
              <div className="nf-menu-divider" />
              <Link to="/account/change-logs" role="menuitem"><span className="nf-menu-icon"><Icon name="history" /></span>Change logs</Link>
              <Link to="/account/access-logs" role="menuitem"><span className="nf-menu-icon"><Icon name="lock" /></span>Access logs</Link>
              <div className="nf-menu-divider" />
              <Link to="/account/referral" role="menuitem"><span className="nf-menu-icon"><Icon name="gift" /></span>Referral</Link>
              <div className="nf-menu-divider" />
              <Link to="/login" role="menuitem" className="is-danger" onClick={handleLogout}><span className="nf-menu-icon"><Icon name="logout" /></span>Logout</Link>
            </div>
          )}
        </div>
      </div>

    </header>
  );
};

export default Header;
