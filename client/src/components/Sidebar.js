import React from 'react';
import { Link, useLocation } from 'react-router-dom';

const Sidebar = ({ user, onLogout }) => {
  const location = useLocation();
  const initials = user.name.split(' ').map(n => n[0]).join('').toUpperCase();

  const navItems = [
    { path: '/',                    label: 'Dashboard' },
    { path: '/approvals',           label: 'My Approvals' },
    { path: '/completed-approvals', label: 'Completed' },
    { path: '/requests',            label: 'Submitted Requests' },
  ];

  if (user.role === 'engineer') {
    navItems.push({ path: '/create', label: 'Create Request' });
  }

  if (user.role === 'admin' || user.role === 'cfo') {
    navItems.push({ path: '/admin', label: 'Admin Panel' });
  }

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <div className="sidebar-logo-name">ApprovalFlow</div>
        <div className="sidebar-logo-tagline">Document signing system</div>
      </div>

      <div className="sidebar-user">
        <div className="sidebar-user-avatar">{initials}</div>
        <div className="sidebar-user-info">
          <div className="sidebar-user-name">{user.name}</div>
          <div className="sidebar-user-role">{user.role}</div>
        </div>
      </div>

      <nav className="sidebar-nav">
        {navItems.map(item => (
          <Link
            key={item.path}
            to={item.path}
            className={`nav-item${location.pathname === item.path ? ' active' : ''}`}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="sidebar-footer">
        <button className="nav-item" onClick={onLogout}>
          Sign out
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
