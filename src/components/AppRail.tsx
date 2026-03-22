import { useLocation, useNavigate } from 'react-router-dom';
import { Plus, FileText, BarChart3, Search, Settings, type LucideIcon } from 'lucide-react';

interface AppRailProps {
  onNewBrief: () => void;
}

interface RailItem {
  icon: LucideIcon;
  label: string;
  action: 'navigate' | 'callback';
  path?: string;
  matchPrefix?: string;
  callback?: () => void;
  shortcut?: string;
}

export function AppRail({ onNewBrief }: AppRailProps) {
  const location = useLocation();
  const navigate = useNavigate();

  const isActive = (item: RailItem) => {
    if (!item.path) return false;
    if (item.matchPrefix) return location.pathname.startsWith(item.matchPrefix);
    return location.pathname === item.path;
  };

  const topItems: RailItem[] = [
    {
      icon: Plus,
      label: 'New Brief',
      action: 'callback',
      callback: onNewBrief,
      shortcut: 'Cmd+K',
    },
    {
      icon: FileText,
      label: 'Briefs',
      action: 'navigate',
      path: '/',
      matchPrefix: '/brief',
    },
    {
      icon: BarChart3,
      label: 'Analytics',
      action: 'navigate',
      path: '/analytics',
    },
  ];

  const bottomItems: RailItem[] = [
    {
      icon: Search,
      label: 'Search',
      action: 'callback',
      callback: onNewBrief,
      shortcut: 'Cmd+K',
    },
    {
      icon: Settings,
      label: 'Settings',
      action: 'navigate',
      path: '/settings',
      shortcut: 'Cmd+,',
    },
  ];

  const handleClick = (item: RailItem) => {
    if (item.action === 'callback' && item.callback) {
      item.callback();
    } else if (item.action === 'navigate' && item.path) {
      navigate(item.path);
    }
  };

  const renderItem = (item: RailItem, isPrimary = false) => {
    const active = isActive(item);
    const Icon = item.icon;

    return (
      <button
        key={item.label}
        onClick={() => handleClick(item)}
        className="rail-btn"
        data-active={active}
        data-primary={isPrimary}
        title={item.shortcut ? `${item.label} (${item.shortcut})` : item.label}
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '48px',
          height: '40px',
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          color: isPrimary
            ? 'var(--ds-primary)'
            : active
              ? 'var(--ds-primary)'
              : 'var(--ds-tertiary)',
          borderLeft: active ? '2px solid var(--ds-primary)' : '2px solid transparent',
        }}
      >
        <Icon size={isPrimary ? 20 : 18} strokeWidth={isPrimary ? 2.5 : 1.5} />
      </button>
    );
  };

  return (
    <nav
      className="app-rail"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        bottom: 0,
        width: '48px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        background: 'var(--bg)',
        borderRight: '1px solid var(--ds-border)',
        zIndex: 50,
        paddingTop: '12px',
        paddingBottom: '12px',
      }}
    >
      <div className="flex flex-col items-center gap-1">
        {renderItem(topItems[0], true)}
        <div style={{ width: '20px', height: '1px', background: 'var(--ds-border)', margin: '4px 0' }} />
        {topItems.slice(1).map((item) => renderItem(item))}
      </div>
      <div className="flex flex-col items-center gap-1">
        {bottomItems.map((item) => renderItem(item))}
      </div>
    </nav>
  );
}
