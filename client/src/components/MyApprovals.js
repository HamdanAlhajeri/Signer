import React, { useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import * as pdfjsLib from 'pdfjs-dist/webpack';
import StatusBadge from './StatusBadge';

pdfjsLib.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;

function createPdfViewer(container, fileUrl) {
  let pdfDoc = null;
  let currentPage = 1;
  let totalPages = 0;
  const scale = 1.5;

  const wrapper = document.createElement('div');
  wrapper.style.cssText = 'background:#f4f4f3;padding:16px;border-radius:6px;';

  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;margin:0 auto;background:white;border:1px solid #e4e4e7;border-radius:4px;';

  const controls = document.createElement('div');
  controls.style.cssText = 'display:flex;align-items:center;gap:8px;justify-content:center;margin-top:12px;';

  const mkBtn = label => {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'padding:5px 12px;background:#18181b;color:white;border:none;border-radius:5px;cursor:pointer;font-size:12px;';
    return b;
  };

  const prevBtn = mkBtn('← Prev');
  const nextBtn = mkBtn('Next →');
  const pageInfo = document.createElement('span');
  pageInfo.style.cssText = 'font-size:12px;color:#71717a;min-width:80px;text-align:center;';

  controls.append(prevBtn, pageInfo, nextBtn);
  wrapper.append(canvas, controls);
  container.innerHTML = '';
  container.appendChild(wrapper);

  async function loadPdf() {
    try {
      // Fix S1: include auth token so the authenticated file endpoint works
      const token = localStorage.getItem('token');
      const res = await fetch(fileUrl, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = await res.arrayBuffer();
      pdfDoc = await pdfjsLib.getDocument({ data: new Uint8Array(buf) }).promise;
      totalPages = pdfDoc.numPages;
      await renderPage();
    } catch {
      container.innerHTML = '<div style="color:#dc2626;padding:16px;font-size:13px;">Failed to load PDF.</div>';
    }
  }

  async function renderPage() {
    const page = await pdfDoc.getPage(currentPage);
    const vp = page.getViewport({ scale });
    canvas.width = vp.width;
    canvas.height = vp.height;
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    pageInfo.textContent = `Page ${currentPage} of ${totalPages}`;
    prevBtn.disabled = currentPage <= 1;
    nextBtn.disabled = currentPage >= totalPages;
  }

  prevBtn.onclick = () => { if (currentPage > 1) { currentPage--; renderPage(); } };
  nextBtn.onclick = () => { if (currentPage < totalPages) { currentPage++; renderPage(); } };

  loadPdf();
}

// Fix B2: accept the user prop that App.js passes
const MyApprovals = ({ user }) => {
  const [approvals, setApprovals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(''); // Fix Q4: surface fetch errors to the user
  const [selected, setSelected] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [notes, setNotes] = useState('');
  const [showReject, setShowReject] = useState(false);
  const [rejectError, setRejectError] = useState(''); // Fix B5: surface rejection validation error
  const pdfRef = useRef(null);

  // Fix Q2: wrap in useCallback so the useEffect dep is stable
  const fetchApprovals = useCallback(async () => {
    try {
      const r = await axios.get('/api/approvals/pending');
      setApprovals(r.data);
      setFetchError('');
    } catch (err) {
      console.error(err);
      setFetchError('Could not load pending approvals. Please refresh.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchApprovals(); }, [fetchApprovals]);

  useEffect(() => {
    if (selected?.attachment_path && pdfRef.current) {
      createPdfViewer(pdfRef.current, `/api/files/${selected.attachment_path}`);
    }
  }, [selected]);

  const openModal = a => {
    setSelected(a);
    setNotes('');
    setShowReject(false);
    setRejectError('');
  };

  const closeModal = () => {
    setSelected(null);
    setNotes('');
    setShowReject(false);
    setRejectError('');
  };

  const handleAction = async status => {
    // Fix B5: show an explicit error instead of silently returning
    if (status === 'rejected' && !notes.trim()) {
      setRejectError('Notes are required when rejecting a request.');
      return;
    }
    setActionLoading(true);
    try {
      await axios.put(`/api/approvals/${selected.id}`, { status, comments: notes });
      closeModal();
      fetchApprovals();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to update approval.');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) return <div className="loading-wrap"><div className="spinner" /></div>;

  return (
    <div className="page-enter">
      <div className="page-header">
        <h1 className="page-title">My Approvals</h1>
        <p className="page-subtitle">Pending requests waiting for your review</p>
      </div>

      {fetchError && (
        <div className="form-error" style={{ marginBottom: 16 }}>{fetchError}</div>
      )}

      <div className="table-container">
        {approvals.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-title">All caught up</div>
            <div className="empty-state-desc">No requests are waiting for your approval.</div>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Title</th>
                <th>Requester</th>
                <th>Amount</th>
                <th>Category</th>
                <th>Date</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {approvals.map(a => (
                <tr key={a.id}>
                  <td className="td-primary">{a.title}</td>
                  <td className="td-muted">{a.requester_name}</td>
                  <td>${a.amount.toLocaleString()}</td>
                  <td className="td-muted">{a.category}</td>
                  <td className="td-muted">{new Date(a.created_at).toLocaleDateString()}</td>
                  <td>
                    <button className="btn btn-primary btn-sm" onClick={() => openModal(a)}>
                      Review
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {selected && (
        <div className="modal-overlay">
          <div className="modal modal-lg">
            <div className="modal-header">
              <div>
                <div className="modal-title">{selected.title}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                  {selected.requester_name} · ${selected.amount.toLocaleString()}
                </div>
              </div>
              <button className="modal-close" onClick={closeModal}>✕</button>
            </div>

            <div className="modal-body">
              <div className="detail-grid">
                <div className="detail-field">
                  <label>Category</label>
                  <p>{selected.category}</p>
                </div>
                <div className="detail-field">
                  <label>Amount</label>
                  <p>${selected.amount.toLocaleString()}</p>
                </div>
                <div className="detail-field">
                  <label>Requester</label>
                  <p>{selected.requester_name}</p>
                </div>
                <div className="detail-field">
                  <label>Submitted</label>
                  <p>{new Date(selected.created_at).toLocaleDateString()}</p>
                </div>
              </div>

              {selected.description && (
                <div style={{ marginBottom: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)', marginBottom: 4 }}>Description</div>
                  <p style={{ fontSize: 13 }}>{selected.description}</p>
                </div>
              )}

              {selected.attachment_path && (
                <div style={{ marginBottom: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)', marginBottom: 8 }}>Document</div>
                  <div ref={pdfRef} style={{ minHeight: 400 }} />
                </div>
              )}

              <div className="inline-panel">
                <div className="inline-panel-title">Notes</div>
                <textarea
                  className="form-textarea"
                  rows="3"
                  placeholder="Add notes about your decision (required for rejection)…"
                  value={notes}
                  onChange={e => { setNotes(e.target.value); setRejectError(''); }}
                />
                {rejectError && (
                  <div className="form-error" style={{ marginTop: 6 }}>{rejectError}</div>
                )}
              </div>

              {showReject && (
                <div className="inline-panel inline-panel-danger" style={{ marginTop: 12 }}>
                  <div className="inline-panel-title">Confirm Rejection</div>
                  <div className="inline-panel-text">
                    The submitter will be notified with your notes. Notes are required.
                  </div>
                  <div className="panel-actions">
                    <button
                      className="btn btn-danger"
                      onClick={() => handleAction('rejected')}
                      disabled={actionLoading || !notes.trim()}
                    >
                      {actionLoading ? 'Processing…' : 'Confirm Rejection'}
                    </button>
                    <button className="btn btn-secondary" onClick={() => setShowReject(false)} disabled={actionLoading}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={closeModal}>Cancel</button>
              <button
                className="btn btn-danger"
                onClick={() => setShowReject(true)}
                disabled={actionLoading || showReject}
              >
                Reject
              </button>
              <button
                className="btn btn-success"
                onClick={() => handleAction('approved')}
                disabled={actionLoading || showReject}
              >
                {actionLoading ? 'Processing…' : 'Approve'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MyApprovals;
