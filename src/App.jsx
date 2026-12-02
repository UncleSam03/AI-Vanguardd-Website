import React, { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import Navbar from './components/Navbar';
import PaymentModal from './components/PaymentModal';
import LandingPage from './pages/LandingPage';
import DashboardApp from './pages/DashboardApp';
import BloomingFieldBrief from './pages/BloomingFieldBrief';
import { CLIENT_CONFIG } from './config/client';

function AppShell() {
  const [modalState, setModalState] = useState({ open: false, tab: 'invoice' });
  const location = useLocation();
  const isClientMode = CLIENT_CONFIG.mode === 'client';
  const isSitesRoute = location.pathname.startsWith('/sites');

  const openBooking = (tab = 'invoice') => setModalState({ open: true, tab });
  const closeBooking = () => setModalState((prev) => ({ ...prev, open: false }));

  return (
    <div className="min-h-screen bg-canvas text-fg antialiased">
      {!isSitesRoute && <Navbar onOpenBooking={openBooking} />}

      <Routes>
        <Route path="/sites" element={<Navigate to="/sites/blooming-field" replace />} />
        <Route path="/sites/blooming-field" element={<BloomingFieldBrief />} />
        {isClientMode ? (
          <>
            <Route path="/" element={<DashboardApp onOpenBooking={openBooking} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : (
          <>
            <Route path="/" element={<LandingPage onOpenBooking={openBooking} />} />
            <Route path="/app" element={<DashboardApp onOpenBooking={openBooking} />} />
            <Route path="/demo" element={<DashboardApp onOpenBooking={openBooking} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        )}
      </Routes>

      {!isClientMode && !isSitesRoute && (
        <PaymentModal
          isOpen={modalState.open}
          initialTab={modalState.tab}
          onClose={closeBooking}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </ThemeProvider>
  );
}
