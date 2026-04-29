import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import axios from 'axios';
import './App.css';
import Login from './components/Login';
import Dashboard from './components/Dashboard';
import MyApprovals from './components/MyApprovals';
import SubmittedRequests from './components/SubmittedRequests';
import CreateRequest from './components/CreateRequest';
import AdminPanel from './components/AdminPanel';
import CompletedApprovals from './components/CompletedApprovals';
import Sidebar from './components/Sidebar';
import Header from './components/Header';

axios.defaults.baseURL = 'http://localhost:5000';

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      checkAuth();
    } else {
      setLoading(false);
    }
  }, []);

  const checkAuth = async () => {
    try {
      const response = await axios.get('/api/auth/me');
      setUser(response.data);
    } catch {
      localStorage.removeItem('token');
      delete axios.defaults.headers.common['Authorization'];
    } finally {
      setLoading(false);
    }
  };

  const login = async (email, password) => {
    try {
      const response = await axios.post('/api/auth/login', { email, password });
      const { token, user } = response.data;
      localStorage.setItem('token', token);
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      setUser(user);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.response?.data?.error || 'Login failed' };
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    delete axios.defaults.headers.common['Authorization'];
    setUser(null);
  };

  if (loading) {
    return (
      <div className="loading-wrap" style={{ height: '100vh' }}>
        <div className="spinner" />
      </div>
    );
  }

  if (!user) {
    return <Login onLogin={login} />;
  }

  return (
    <Router>
      <div className="app-shell">
        <Sidebar user={user} onLogout={logout} />
        <div className="app-body">
          <Header user={user} />
          <main className="app-main">
            <Routes>
              <Route path="/" element={<Dashboard user={user} />} />
              <Route path="/approvals" element={<MyApprovals user={user} />} />
              <Route path="/completed-approvals" element={<CompletedApprovals user={user} />} />
              <Route path="/requests" element={<SubmittedRequests user={user} />} />
              {user.role === 'engineer' && (
                <Route path="/create" element={<CreateRequest user={user} />} />
              )}
              {(user.role === 'admin' || user.role === 'cfo') && (
                <Route path="/admin" element={<AdminPanel user={user} />} />
              )}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
        </div>
      </div>
    </Router>
  );
}

export default App;
