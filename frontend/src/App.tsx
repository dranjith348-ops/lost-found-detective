import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './components/AuthContext';
import { Layout, Protected } from './components/Layout';
import { ToastProvider } from './components/Toast';
import Landing from './pages/Landing';
import Auth from './pages/Auth';
import ReportForm from './pages/ReportForm';
import Search from './pages/Search';
import Dashboard from './pages/Dashboard';
import Staff from './pages/Staff';
import Admin from './pages/Admin';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Landing />} />
              <Route path="auth" element={<Auth />} />
              <Route path="search" element={<Search />} />
              <Route path="report/:kind" element={<Protected><ReportForm /></Protected>} />
              <Route path="dashboard" element={<Protected><Dashboard /></Protected>} />
              <Route path="staff" element={<Protected roles={['staff', 'admin']}><Staff /></Protected>} />
              <Route path="admin" element={<Protected roles={['admin']}><Admin /></Protected>} />
              <Route path="*" element={<p className="p-12 text-center">Page not found.</p>} />
            </Route>
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
