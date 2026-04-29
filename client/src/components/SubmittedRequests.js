import React, { useState, useEffect } from 'react';
import axios from 'axios';

function statusBadge(status) {
  if (status === 'approved') return <span className="badge badge-success">Approved</span>;
  if (status === 'rejected') return <span className="badge badge-danger">Rejected</span>;
  return <span className="badge badge-warning">Pending</span>;
}

const SubmittedRequests = () => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios.get('/api/requests/my')
      .then(r => setRequests(r.data))
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="loading-wrap"><div className="spinner" /></div>;

  return (
    <div className="page-enter">
      <div className="page-header">
        <h1 className="page-title">Submitted Requests</h1>
        <p className="page-subtitle">All approval requests you have submitted</p>
      </div>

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
                <th>Status</th>
                <th>Approvals</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {requests.map(r => (
                <tr key={r.id}>
                  <td className="td-primary">{r.title}</td>
                  <td>${r.amount.toLocaleString()}</td>
                  <td className="td-muted">{r.category}</td>
                  <td>{statusBadge(r.status)}</td>
                  <td className="td-muted">
                    {r.approved_count || 0} / {r.total_approvals || 0}
                  </td>
                  <td className="td-muted">{new Date(r.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default SubmittedRequests;
