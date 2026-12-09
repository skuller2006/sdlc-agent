import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { clsx } from 'clsx';
import AIStatus from './AIStatus';

interface NavItemDef {
  to: string;
  icon: React.ReactNode;
  label: string;
}

const navItems: NavItemDef[] = [
  {
    to: '/dashboard',
    label: 'Dashboard',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M3 7a2 2 0 012-2h4a2 2 0 012 2v4a2 2 0 01-2 2H5a2 2 0 01-2-2V7zM13 7a2 2 0 012-2h4a2 2 0 012 2v4a2 2 0 01-2 2h-4a2 2 0 01-2-2V7zM3 17a2 2 0 012-2h4a2 2 0 012 2v2a2 2 0 01-2 2H5a2 2 0 01-2-2v-2zM13 17a2 2 0 012-2h4a2 2 0 012 2v2a2 2 0 01-2 2h-4a2 2 0 01-2-2v-2z" />
      </svg>
    ),
  },
  {
    to: '/projects',
    label: 'Projects',
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
      </svg>
    ),
  },
];

interface LayoutProps {
  children: React.ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="app-shell">
      <header className="workspace-header">
        <NavLink to="/dashboard" className="workspace-brand" aria-label="SDLC Agent home">
          <span className="brand-mark" aria-hidden="true">S</span>
          <span>SDLC Agent<small>Specification workspace</small></span>
        </NavLink>
        <nav className="workspace-nav" aria-label="Main navigation">
          {navItems.map(item => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => clsx('workspace-nav-link', isActive && 'is-active')}>
              {item.icon}<span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="workspace-account">
          <AIStatus />
          <span className="account-avatar">{user?.username?.charAt(0).toUpperCase() ?? 'U'}</span>
          <span className="account-name">{user?.full_name || user?.username}<small>Your workspace</small></span>
          <button onClick={handleLogout} className="signout-button" title="Sign out" aria-label="Sign out">Sign out</button>
        </div>
      </header>
      <div className="workspace-context"><span>WORKSPACE / SPECIFICATIONS</span><span>From requirements to reviewed decisions</span></div>
      <main className="workspace-main">{children}</main>
      <footer className="workspace-footer"><span>SDLC Agent</span><span>Human-led. AI-assisted.</span></footer>
    </div>
  );
}
