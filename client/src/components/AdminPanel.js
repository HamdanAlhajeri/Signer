import React, { useState, useEffect } from 'react';
import axios from 'axios';

const ROLES = ['employee', 'engineer', 'manager', 'director', 'vp', 'cfo', 'admin'];

function statusBadge(status) {
  if (status === 'approved') return <span className="badge badge-success">Approved</span>;
  if (status === 'rejected') return <span className="badge badge-danger">Rejected</span>;
  return <span className="badge badge-warning">Pending</span>;
}

const AdminPanel = ({ user }) => {
  const [tab, setTab] = useState('overview');
  const [users, setUsers] = useState([]);
  const [stats, setStats] = useState({});
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [showResetPw, setShowResetPw] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);

  const [createForm, setCreateForm] = useState({ name: '', email: '', role: 'employee', password: '' });
  const [editForm, setEditForm] = useState({ name: '', email: '', role: '' });
  const [pwForm, setPwForm] = useState({ password: '', confirm: '' });

  useEffect(() => { fetchData(); }, []);

  const fetchData = async () => {
    try {
      const [statsRes, usersRes] = await Promise.all([
        axios.get('/api/admin/stats'),
        axios.get('/api/users'),
      ]);
      setStats(statsRes.data);
      setUsers(usersRes.data);
    } catch (err) {
      console.error(err);
      alert('Failed to load admin data.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async e => {
    e.preventDefault();
    if (createForm.password.length < 6) { alert('Password must be at least 6 characters.'); return; }
    setActionLoading(true);
    try {
      await axios.post('/api/admin/users', createForm);
      setShowCreate(false);
      setCreateForm({ name: '', email: '', role: 'employee', password: '' });
      fetchData();
    } catch (err) { alert(err.response?.data?.error || 'Failed to create user.'); }
    finally { setActionLoading(false); }
  };

  const handleEdit = async e => {
    e.preventDefault();
    setActionLoading(true);
    try {
      await axios.put(`/api/admin/users/${selectedUser.id}`, editForm);
      setShowEdit(false);
      fetchData();
    } catch (err) { alert(err.response?.data?.error || 'Failed to update user.'); }
    finally { setActionLoading(false); }
  };

  const handleDelete = async (uid, name) => {
    if (!window.confirm(`Delete "${name}"? This cannot be undone.`)) return;
    setActionLoading(true);
    try {
      await axios.delete(`/api/admin/users/${uid}`);
      fetchData();
    } catch (err) { alert(err.response?.data?.error || 'Failed to delete user.'); }
    finally { setActionLoading(false); }
  };

  const handleResetPw = async e => {
    e.preventDefault();
    if (pwForm.password !== pwForm.confirm) { alert('Passwords do not match.'); return; }
    if (pwForm.password.length < 6) { alert('Password must be at least 6 characters.'); return; }
    setActionLoading(true);
    try {
      await axios.post(`/api/admin/users/${selectedUser.id}/reset-password`, { password: pwForm.password });
      setShowResetPw(false);
      setPwForm({ password: '', confirm: '' });
    } catch (err) { alert(err.response?.data?.error || 'Failed to reset password.'); }
    finally { setActionLoading(false); }
  };

  const openEdit = u => { setSelectedUser(u); setEditForm({ name: u.name, email: u.email, role: u.role }); setShowEdit(true); };
  const openResetPw = u => { setSelectedUser(u); setPwForm({ password: '', confirm: '' }); setShowResetPw(true); };

  if (loading) return <div className="loading-wrap"><div className="spinner" /></div>;

  return (
    <div className="page-enter">
      <div className="page-header">
        <h1 className="page-title">Admin Panel</h1>
        <p className="page-subtitle">Manage users and view system statistics</p>
      </div>

      <div className="tabs">
        {[['overview', 'Overview'], ['users', 'User Management']].map(([id, label]) => (
          <button key={id} className={`tab-btn${tab === id ? ' active' : ''}`} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      {/* OVERVIEW */}
      {tab === 'overview' && (
        <>
          <div className="stats-grid" style={{ marginBottom: 20 }}>
            <div className="stat-card"><div className="stat-label">Total Users</div><div className="stat-value">{stats.totalUsers}</div></div>
            <div className="stat-card"><div className="stat-label">Approved</div><div className="stat-value">{stats.approvedRequests}</div></div>
            <div className="stat-card"><div className="stat-label">Pending</div><div className="stat-value">{stats.pendingRequests}</div></div>
            <div className="stat-card"><div className="stat-label">Rejected</div><div className="stat-value">{stats.rejectedRequests}</div></div>
          </div>

          <div className="overview-grid">
            <div className="card">
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 14 }}>Users by Role</div>
              {stats.usersByRole?.map(r => (
                <div className="role-row" key={r.role}>
                  <span className="badge-role">{r.role}</span>
                  <span className="role-count">{r.count}</span>
                </div>
              ))}
            </div>

            <div className="card">
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 14 }}>Request Summary</div>
              <div className="summary-row">
                <span className="summary-label">Total</span>
                <span className="summary-value">{stats.totalRequests}</span>
              </div>
              <div className="summary-row">
                <span className="summary-label">Approval rate</span>
                <span className="summary-value summary-value-success">
                  {stats.totalRequests > 0 ? Math.round((stats.approvedRequests / stats.totalRequests) * 100) : 0}%
                </span>
              </div>
            </div>
          </div>
        </>
      )}

      {/* USERS */}
      {tab === 'users' && (
        <>
          <div className="action-bar">
            <span className="action-bar-title">Users</span>
            <button className="btn btn-primary" onClick={() => setShowCreate(true)}>+ New User</button>
          </div>

          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Created</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id}>
                    <td className="td-primary">{u.name}</td>
                    <td className="td-muted">{u.email}</td>
                    <td><span className="badge-role">{u.role}</span></td>
                    <td className="td-muted">{new Date(u.created_at).toLocaleDateString()}</td>
                    <td>
                      <div className="td-actions">
                        <button className="btn btn-secondary btn-sm" onClick={() => openEdit(u)} disabled={actionLoading}>Edit</button>
                        <button className="btn btn-secondary btn-sm" onClick={() => openResetPw(u)} disabled={actionLoading}>Reset Password</button>
                        {u.id !== user.id && (
                          <button className="btn btn-danger btn-sm" onClick={() => handleDelete(u.id, u.name)} disabled={actionLoading}>Delete</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* CREATE USER MODAL */}
      {showCreate && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <span className="modal-title">Create User</span>
              <button className="modal-close" onClick={() => setShowCreate(false)}>✕</button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">Name</label>
                  <input className="form-input" required value={createForm.name} onChange={e => setCreateForm(p => ({ ...p, name: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Email</label>
                  <input type="email" className="form-input" required value={createForm.email} onChange={e => setCreateForm(p => ({ ...p, email: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Role</label>
                  <select className="form-select" value={createForm.role} onChange={e => setCreateForm(p => ({ ...p, role: e.target.value }))}>
                    {ROLES.map(r => <option key={r} value={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</option>)}
                  </select>
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Password</label>
                  <input type="password" className="form-input" required minLength={6} value={createForm.password} onChange={e => setCreateForm(p => ({ ...p, password: e.target.value }))} />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={actionLoading}>{actionLoading ? 'Creating…' : 'Create'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT USER MODAL */}
      {showEdit && selectedUser && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <span className="modal-title">Edit User</span>
              <button className="modal-close" onClick={() => setShowEdit(false)}>✕</button>
            </div>
            <form onSubmit={handleEdit}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">Name</label>
                  <input className="form-input" required value={editForm.name} onChange={e => setEditForm(p => ({ ...p, name: e.target.value }))} />
                </div>
                <div className="form-group">
                  <label className="form-label">Email</label>
                  <input type="email" className="form-input" required value={editForm.email} onChange={e => setEditForm(p => ({ ...p, email: e.target.value }))} />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Role</label>
                  <select className="form-select" value={editForm.role} onChange={e => setEditForm(p => ({ ...p, role: e.target.value }))}>
                    {ROLES.map(r => <option key={r} value={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</option>)}
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowEdit(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={actionLoading}>{actionLoading ? 'Saving…' : 'Save'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESET PASSWORD MODAL */}
      {showResetPw && selectedUser && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <span className="modal-title">Reset Password</span>
              <button className="modal-close" onClick={() => setShowResetPw(false)}>✕</button>
            </div>
            <form onSubmit={handleResetPw}>
              <div className="modal-body">
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16 }}>
                  Setting new password for <strong>{selectedUser.name}</strong>.
                </p>
                <div className="form-group">
                  <label className="form-label">New Password</label>
                  <input type="password" className="form-input" required minLength={6} value={pwForm.password} onChange={e => setPwForm(p => ({ ...p, password: e.target.value }))} />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Confirm Password</label>
                  <input type="password" className="form-input" required minLength={6} value={pwForm.confirm} onChange={e => setPwForm(p => ({ ...p, confirm: e.target.value }))} />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowResetPw(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={actionLoading}>{actionLoading ? 'Resetting…' : 'Reset'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPanel;
