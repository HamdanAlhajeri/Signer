import React from 'react';

const Header = ({ user }) => {
  const initials = user.name.split(' ').map(n => n[0]).join('').toUpperCase();

  return (
    <header className="app-header">
      <span className="header-title">ApprovalFlow</span>
      <div className="header-user">
        <span className="header-user-name">{user.name}</span>
        <div className="header-avatar">{initials}</div>
      </div>
    </header>
  );
};

export default Header;
