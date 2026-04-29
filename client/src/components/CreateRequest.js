import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';

const CATEGORIES = [
  'Agreement', 'Quotation', 'Invoice', 'Offer',
  'Expense Report', 'Commercial Proposal', 'Maintenance Procedure', 'Payment',
];

function approverCount(amount) {
  if (amount <= 1000)  return 1;
  if (amount <= 5000)  return 2;
  if (amount <= 10000) return 3;
  if (amount <= 25000) return 4;
  return 5;
}

const CreateRequest = ({ user }) => {
  const navigate = useNavigate();
  const [form, setForm] = useState({ title: '', description: '', amount: '', category: '' });
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (user.role !== 'engineer') {
    return (
      <div className="page-enter">
        <div className="page-header">
          <h1 className="page-title">Access Denied</h1>
          <p className="page-subtitle">Only engineers can create approval requests.</p>
        </div>
        <div className="card" style={{ textAlign: 'center', padding: '48px 24px' }}>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16 }}>
            Contact an administrator if you believe this is an error.
          </p>
          <button className="btn btn-secondary" onClick={() => navigate('/')}>
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const handleChange = e => setForm(p => ({ ...p, [e.target.name]: e.target.value }));

  const handleFile = e => {
    const f = e.target.files[0];
    setFileError('');
    if (!f) return;
    if (f.type !== 'application/pdf') { setFileError('Only PDF files are allowed.'); return; }
    if (f.size > 5 * 1024 * 1024)    { setFileError('File must be under 5 MB.'); return; }
    setFile(f);
  };

  const handleSubmit = async e => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('title', form.title);
      fd.append('description', form.description);
      fd.append('amount', parseFloat(form.amount));
      fd.append('category', form.category);
      if (file) fd.append('attachment', file);
      await axios.post('/api/requests', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      navigate('/requests');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create request.');
    } finally {
      setLoading(false);
    }
  };

  const parsedAmount = parseFloat(form.amount) || 0;

  return (
    <div className="page-enter">
      <div className="page-header">
        <h1 className="page-title">Create Request</h1>
        <p className="page-subtitle">Submit a new document for approval</p>
      </div>

      <div className="card" style={{ maxWidth: 600 }}>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="title">Title *</label>
            <input
              id="title" name="title" type="text" required
              className="form-input" placeholder="e.g. Q3 Software License Agreement"
              value={form.title} onChange={handleChange}
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="description">Description</label>
            <textarea
              id="description" name="description"
              className="form-textarea" placeholder="Describe the purpose and context of this request…"
              value={form.description} onChange={handleChange}
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="amount">Amount (USD) *</label>
            <input
              id="amount" name="amount" type="number" required
              min="0.01" step="0.01"
              className="form-input" placeholder="0.00"
              value={form.amount} onChange={handleChange}
            />
            {parsedAmount > 0 && (
              <div className="form-hint">
                Requires {approverCount(parsedAmount)} approver{approverCount(parsedAmount) > 1 ? 's' : ''}
              </div>
            )}
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="category">Category *</label>
            <select
              id="category" name="category" required
              className="form-select"
              value={form.category} onChange={handleChange}
            >
              <option value="">Select a category</option>
              {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="attachment">Attachment (PDF)</label>
            <input
              id="attachment" type="file" accept=".pdf"
              className="form-input" style={{ padding: '6px 12px' }}
              onChange={handleFile}
            />
            {file && (
              <div className="form-hint" style={{ color: 'var(--success)' }}>
                {file.name} — {(file.size / 1024 / 1024).toFixed(2)} MB
              </div>
            )}
            {fileError && <div className="form-error">{fileError}</div>}
            {!fileError && !file && (
              <div className="form-hint">PDF only, max 5 MB</div>
            )}
          </div>

          {error && <div className="form-error" style={{ marginBottom: 14 }}>{error}</div>}

          <div className="form-actions">
            <button type="submit" disabled={loading} className="btn btn-primary">
              {loading ? 'Submitting…' : 'Submit Request'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => navigate('/requests')}>
              Cancel
            </button>
          </div>
        </form>
      </div>

      <div className="approval-info" style={{ maxWidth: 600, marginTop: 16 }}>
        <div className="approval-info-title">Approval thresholds</div>
        <div className="approval-info-grid">
          <div className="approval-info-row"><strong>≤ $1,000</strong> — 1 approver</div>
          <div className="approval-info-row"><strong>$1,001 – $5,000</strong> — 2 approvers</div>
          <div className="approval-info-row"><strong>$5,001 – $10,000</strong> — 3 approvers</div>
          <div className="approval-info-row"><strong>$10,001 – $25,000</strong> — 4 approvers</div>
          <div className="approval-info-row"><strong>&gt; $25,000</strong> — 5 approvers</div>
        </div>
      </div>
    </div>
  );
};

export default CreateRequest;
