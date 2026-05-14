import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';

const CATEGORIES = [
  'Agreement', 'Quotation', 'Invoice', 'Offer',
  'Expense Report', 'Commercial Proposal', 'Maintenance Procedure', 'Payment',
];

const CreateRequest = ({ user }) => {
  const navigate = useNavigate();
  const [form, setForm] = useState({ title: '', description: '', amount: '', category: '', approverId: '' });
  const [approvers, setApprovers] = useState([]);
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    axios.get('/api/users/approvers')
      .then(r => setApprovers(r.data))
      .catch(() => setError('Could not load approvers. Please try again.'));
  }, []);

  if (user.role !== 'submitter') {
    return (
      <div className="page-enter">
        <div className="page-header">
          <h1 className="page-title">Access Denied</h1>
          <p className="page-subtitle">Only submitters can create approval requests.</p>
        </div>
        <div className="card" style={{ textAlign: 'center', padding: '48px 24px' }}>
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
    if (f.size > 5 * 1024 * 1024) { setFileError('File must be under 5 MB.'); return; }
    setFile(f);
  };

  const handleSubmit = async e => {
    e.preventDefault();
    if (!form.approverId) { setError('Please select an approver.'); return; }
    setLoading(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('title', form.title);
      fd.append('description', form.description);
      fd.append('amount', parseFloat(form.amount));
      fd.append('category', form.category);
      fd.append('approverId', form.approverId);
      if (file) fd.append('attachment', file);
      await axios.post('/api/requests', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      navigate('/requests');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create request.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-enter">
      <div className="page-header">
        <h1 className="page-title">New Request</h1>
        <p className="page-subtitle">Submit a document for approval</p>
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
              className="form-textarea" placeholder="Describe the purpose of this request…"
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
            <label className="form-label" htmlFor="approverId">Approver *</label>
            <select
              id="approverId" name="approverId" required
              className="form-select"
              value={form.approverId} onChange={handleChange}
            >
              <option value="">Select an approver</option>
              {approvers.map(a => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
            {approvers.length === 0 && (
              <div className="form-hint">No approvers available — contact your admin.</div>
            )}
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
            {!fileError && !file && <div className="form-hint">PDF only, max 5 MB</div>}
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
    </div>
  );
};

export default CreateRequest;
