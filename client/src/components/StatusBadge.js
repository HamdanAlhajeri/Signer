import React from 'react';

const StatusBadge = ({ status }) => {
  if (status === 'approved') return <span className="badge badge-success">Approved</span>;
  if (status === 'rejected') return <span className="badge badge-danger">Rejected</span>;
  return <span className="badge badge-warning">Pending</span>;
};

export default StatusBadge;
