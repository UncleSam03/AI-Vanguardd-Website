import React, { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import Navbar from './components/Navbar';
import PaymentModal from './components/PaymentModal';
import LandingPage from './pages/LandingPage';
import DashboardApp from './pages/DashboardApp';
import { CLIENT_CONFIG } from './config/client';

export default function App() {
  const [modalState, setModalState] = useState({ open: false, tab: 'checkout' });
  const isClientMode = CLIENT_CONFIG.mode === 'client';

  const openBooking = (tab = 'checkout') => setModalState({ open: true, tab });
  const closeBooking = () => setModalState((prev) => ({ ...prev, open: false }));

  return (
    <ThemeProvider>
      <BrowserRouter>
        <div className="min-h-screen bg-canvas text-fg antialiased">
          <Navbar onOpenBooking={openBooking} />

          <Routes>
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

          {!isClientMode && (
            <PaymentModal
              isOpen={modalState.open}
              initialTab={modalState.tab}
              onClose={closeBooking}
            />
          )}
        </div>
      </BrowserRouter>
    </ThemeProvider>
  );
}
