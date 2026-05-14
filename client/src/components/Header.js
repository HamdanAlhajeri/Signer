import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';

const Header = ({ user }) => {
  const [notifs, setNotifs] = useState([]);
  const [open, setOpen] = useState(false);
  const dropRef = useRef(null);
  const initials = user.name.split(' ').map(n => n[0]).join('').toUpperCase();
  const unread = notifs.filter(n => !n.read_status).length;

  useEffect(() => {
    fetchNotifs();
    const interval = setInterval(fetchNotifs, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleClick = e => {
      if (dropRef.current && !dropRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const fetchNotifs = () => {
    axios.get('/api/notifications').then(r => setNotifs(r.data)).catch(() => {});
  };

  const handleBellClick = async () => {
    const opening = !open;
    setOpen(opening);
    if (opening && unread > 0) {
      await axios.post('/api/notifications/read-all').catch(() => {});
      setNotifs(prev => prev.map(n => ({ ...n, read_status: 1 })));
    }
  };

  return (
    <header className="app-header">
      <span className="header-title">ApprovalFlow</span>
      <div className="header-user">
        <div className="notif-wrap" ref={dropRef}>
          <button className="notif-btn" onClick={handleBellClick} aria-label="Notifications">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
              <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
            </svg>
            {unread > 0 && (
              <span className="notif-badge">{unread > 9 ? '9+' : unread}</span>
            )}
          </button>

          {open && (
            <div className="notif-dropdown">
              <div className="notif-header">
                <span className="notif-header-title">Notifications</span>
              </div>
              <div className="notif-list">
                {notifs.length === 0 ? (
                  <div className="notif-empty">No notifications yet</div>
                ) : (
                  notifs.map(n => (
                    <div key={n.id} className={`notif-item${!n.read_status ? ' unread' : ''}`}>
                      <div className="notif-item-title">{n.title}</div>
                      <div className="notif-item-msg">{n.message}</div>
                      <div className="notif-item-time">{new Date(n.created_at).toLocaleString()}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <span className="header-user-name">{user.name}</span>
        <div className="header-avatar">{initials}</div>
      </div>
    </header>
  );
};

export default Header;
