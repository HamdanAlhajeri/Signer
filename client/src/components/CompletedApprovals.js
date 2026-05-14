import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import * as pdfjsLib from 'pdfjs-dist/webpack';
import StatusBadge from './StatusBadge';

// Fix D1: removed unused PDFDocument, rgb import from pdf-lib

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

  const mkBtn = (label) => {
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

const FILTERS = ['all', 'approved', 'rejected'];

const CompletedApprovals = () => {
  const [approvals, setApprovals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState(null);
  const pdfRef = useRef(null);

  useEffect(() => {
    axios.get('/api/approvals/completed')
      .then(r => setApprovals(r.data))
      .catch(err => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (selected?.attachment_path && pdfRef.current) {
      createPdfViewer(pdfRef.current, `/api/files/${selected.attachment_path}`);
    }
  }, [selected]);

  const filtered = filter === 'all' ? approvals : approvals.filter(a => a.status === filter);
  const count = s => approvals.filter(a => a.status === s).length;

  if (loading) return <div className="loading-wrap"><div className="spinner" /></div>;

  return (
    <div className="page-enter">
      <div className="page-header">
        <h1 className="page-title">Completed Approvals</h1>
        <p className="page-subtitle">Requests you have approved or rejected</p>
      </div>

      <div className="filter-bar">
        {FILTERS.map(f => (
          <button
            key={f}
            className={`filter-pill${filter === f ? ' active' : ''}`}
            onClick={() => setFilter(f)}
          >
            {f === 'all' ? `All (${approvals.length})` : f === 'approved' ? `Approved (${count('approved')})` : `Rejected (${count('rejected')})`}
          </button>
        ))}
      </div>

      <div className="table-container">
        {filtered.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-title">Nothing here</div>
            <div className="empty-state-desc">
              {filter === 'all' ? 'No completed approvals yet.' : `No ${filter} approvals.`}
            </div>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Title</th>
                <th>Requester</th>
                <th>Amount</th>
                <th>My Decision</th>
                <th>Request Status</th>
                <th>Date</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(a => (
                <tr key={a.id}>
                  <td className="td-primary">{a.title}</td>
                  <td className="td-muted">{a.requester_name}</td>
                  <td>${a.amount.toLocaleString()}</td>
                  <td><StatusBadge status={a.status} /></td>
                  <td><StatusBadge status={a.request_status} /></td>
                  <td className="td-muted">{new Date(a.approval_date).toLocaleDateString()}</td>
                  <td>
                    {a.attachment_path && (
                      <button className="btn btn-secondary btn-sm" onClick={() => setSelected(a)}>
                        View PDF
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {selected && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setSelected(null)}>
          <div className="modal modal-lg">
            <div className="modal-header">
              <div>
                <div className="modal-title">{selected.title}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                  You {selected.status} this on {new Date(selected.approval_date).toLocaleDateString()}
                </div>
              </div>
              <button className="modal-close" onClick={() => setSelected(null)}>✕</button>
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
                  <label>Overall Status</label>
                  <p><StatusBadge status={selected.request_status} /></p>
                </div>
              </div>

              {selected.description && (
                <div style={{ marginBottom: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)', marginBottom: 4 }}>Description</div>
                  <p style={{ fontSize: 13, color: 'var(--text-primary)' }}>{selected.description}</p>
                </div>
              )}

              {selected.comments && (
                <div style={{ marginBottom: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)', marginBottom: 4 }}>Your Comments</div>
                  <p style={{ fontSize: 13, color: 'var(--text-primary)' }}>{selected.comments}</p>
                </div>
              )}

              {selected.attachment_path && (
                <div>
                  <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-secondary)', marginBottom: 8 }}>Document</div>
                  <div ref={pdfRef} style={{ minHeight: 400 }} />
                </div>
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

export default CompletedApprovals;
