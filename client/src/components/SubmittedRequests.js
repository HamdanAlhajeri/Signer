import React, { useState, useEffect } from 'react';
import axios from 'axios';
import StatusBadge from './StatusBadge';

function TimelineItem({ item }) {
  const dotClass = item.action === 'approved'
    ? 'timeline-dot timeline-dot-success'
    : item.action === 'rejected'
    ? 'timeline-dot timeline-dot-danger'
    : 'timeline-dot timeline-dot-default';

  const actionLabel = {
    submitted: 'Submitted',
    approved:  'Approved',
    rejected:  'Rejected',
    pending:   'Awaiting review',
  }[item.action] || item.action;

  return (
    <div className="timeline-item">
      <div className={dotClass} />
      <div className="timeline-content-row">
        <span className="timeline-action">{actionLabel}</span>
        <span className="timeline-user">by {item.user_name}</span>
        <span className="timeline-time">{new Date(item.time).toLocaleString()}</span>
      </div>
      {item.comments && (
        <div className="timeline-comments">"{item.comments}"</div>
      )}
    </div>
  );
}

// Fix B3: accept the user prop that App.js passes
const SubmittedRequests = ({ user }) => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(''); // Fix Q5: surface fetch errors
  const [selected, setSelected] = useState(null);
  const [details, setDetails] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  useEffect(() => {
    axios.get('/api/requests/my')
      .then(r => setRequests(r.data))
      .catch(err => {
        console.error(err);
        setFetchError('Could not load your requests. Please refresh.');
      })
      .finally(() => setLoading(false));
  }, []);

  const openDetails = async r => {
    setSelected(r);
    setDetails(null);
    setDetailsLoading(true);
    try {
      const res = await axios.get(`/api/requests/${r.id}`);
      setDetails(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setDetailsLoading(false);
    }
  };

  // Fix S1: open PDFs via authenticated fetch → blob URL instead of a plain <a> link
  const openPdf = async (attachmentPath) => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/files/${attachmentPath}`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
    } catch {
      alert('Could not open the PDF. Please try again.');
    }
  };

  if (loading) return <div className="loading-wrap"><div className="spinner" /></div>;

  return (
    <div className="page-enter">
      <div className="page-header">
        <h1 className="page-title">Submitted Requests</h1>
        <p className="page-subtitle">All approval requests you have submitted</p>
      </div>

      {fetchError && (
        <div className="form-error" style={{ marginBottom: 16 }}>{fetchError}</div>
      )}

      <div className="table-container">
        {requests.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-title">No requests yet</div>
            <div className="empty-state-desc">Requests you submit will appear here.</div>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Title</th>
                <th>Amount</th>
                <th>Category</th>
                <th>Approver</th>
                <th>Status</th>
                <th>Date</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {requests.map(r => (
                <tr key={r.id}>
                  <td className="td-primary">{r.title}</td>
                  <td>${r.amount.toLocaleString()}</td>
                  <td className="td-muted">{r.category}</td>
                  <td className="td-muted">{r.approver_name || '—'}</td>
                  <td><StatusBadge status={r.status} /></td>
                  <td className="td-muted">{new Date(r.created_at).toLocaleDateString()}</td>
                  <td>
                    <button className="btn btn-secondary btn-sm" onClick={() => openDetails(r)}>
                      Details
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {selected && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setSelected(null)}>
          <div className="modal">
            <div className="modal-header">
              <div>
                <div className="modal-title">{selected.title}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                  {selected.category} · ${selected.amount.toLocaleString()}
                </div>
              </div>
              <button className="modal-close" onClick={() => setSelected(null)}>✕</button>
            </div>

            <div className="modal-body">
              {detailsLoading ? (
                <div className="loading-wrap" style={{ height: 120 }}><div className="spinner" /></div>
              ) : details ? (
                <>
                  <div className="detail-grid">
                    <div className="detail-field">
                      <label>Status</label>
                      <p><StatusBadge status={details.status} /></p>
                    </div>
                    <div className="detail-field">
                      <label>Amount</label>
                      <p>${details.amount.toLocaleString()}</p>
                    </div>
                    <div className="detail-field">
                      <label>Category</label>
                      <p>{details.category}</p>
                    </div>
                    <div className="detail-field">
                      <label>Submitted</label>
                      <p>{new Date(details.created_at).toLocaleDateString()}</p>
                    </div>
                  </div>

                  {details.description && (
                    <div style={{ marginBottom: 20 }}>
                      <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)', marginBottom: 4 }}>Description</div>
                      <p style={{ fontSize: 13 }}>{details.description}</p>
                    </div>
                  )}

                  <div>
                    <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)', marginBottom: 12 }}>Activity</div>
                    <div className="timeline">
                      {details.timeline.map((item, i) => (
                        <TimelineItem key={i} item={item} />
                      ))}
                    </div>
                  </div>

                  {details.attachment_path && (
                    <div style={{ marginTop: 20 }}>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => openPdf(details.attachment_path)}
                      >
                        View PDF
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Could not load details.</p>
              )}
            </div>

            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setSelected(null)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SubmittedRequests;
