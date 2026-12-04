import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import Navbar from './components/Navbar';
import RetractableSidebar from './components/RetractableSidebar';
import PaymentModal from './components/PaymentModal';
import LandingPage from './pages/LandingPage';
import AppsPage from './pages/AppsPage';
import DashboardApp from './pages/DashboardApp';
import TradesPage from './pages/TradesPage';
import PreviewStudioPage from './pages/PreviewStudioPage';
import TradePreviewPage from './pages/TradePreviewPage';
import OperatorDashboard from './pages/OperatorDashboard';
import BloomingFieldBrief from './pages/BloomingFieldBrief';
import OptOutPage from './pages/OptOutPage';
import { CLIENT_CONFIG } from './config/client';

const DEFAULT_BOOKING_CONTEXT = {
  tab: 'invoice',
  service: 'csv',
  plan: 'starter',
  businessName: '',
  templateId: '',
  customNote: '',
};

function AppShell() {
  const [modalState, setModalState] = useState({
    open: false,
    ...DEFAULT_BOOKING_CONTEXT,
  });
  const [waitingWorker, setWaitingWorker] = useState(null);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });
    navigator.serviceWorker.register('/sw.js').then((reg) => {
      if (reg.waiting) setWaitingWorker(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) {
            setWaitingWorker(nw);
          }
        });
      });
    }).catch(() => {});
  }, []);

  const location = useLocation();
  const isClientMode = CLIENT_CONFIG.mode === 'client';
  const isSitesRoute = location.pathname.startsWith('/sites');
  const isStudioRoute = location.pathname.startsWith('/studio');
  const isOptOutRoute = location.pathname.startsWith('/opt-out');
  const hideNavbar = isSitesRoute || isStudioRoute || isOptOutRoute;

  const openBooking = (arg = 'invoice') => {
    if (typeof arg === 'string') {
      const inferredService = location.pathname.startsWith('/trades') ? 'trades' : 'csv';
      setModalState({
        ...DEFAULT_BOOKING_CONTEXT,
        open: true,
        tab: arg,
        service: inferredService,
      });
      return;
    }

    if (arg && typeof arg === 'object') {
      setModalState({
        ...DEFAULT_BOOKING_CONTEXT,
        open: true,
        tab: arg.tab || 'invoice',
        service: arg.service || (location.pathname.startsWith('/trades') ? 'trades' : 'csv'),
        plan: arg.plan || 'starter',
        businessName: arg.businessName || '',
        templateId: arg.templateId || '',
        customNote: arg.customNote || '',
      });
      return;
    }

    setModalState({
      ...DEFAULT_BOOKING_CONTEXT,
      open: true,
    });
  };

  const closeBooking = () => setModalState((prev) => ({ ...prev, open: false }));

  return (
    <div className="min-h-screen bg-canvas text-fg antialiased md:pl-14">
      {!hideNavbar && <RetractableSidebar />}
      {!hideNavbar && <Navbar onOpenBooking={openBooking} />}

      <Routes>
        <Route path="/sites" element={<Navigate to="/sites/blooming-field" replace />} />
        <Route path="/sites/blooming-field" element={<BloomingFieldBrief />} />
        <Route path="/sites/:slug" element={<TradePreviewPage onOpenBooking={openBooking} />} />
        <Route path="/opt-out" element={<OptOutPage />} />

        {isClientMode ? (
          <>
            <Route path="/" element={<DashboardApp onOpenBooking={openBooking} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        ) : (
          <>
            <Route path="/" element={<LandingPage onOpenBooking={openBooking} />} />
            <Route path="/apps" element={<AppsPage />} />
            <Route path="/app" element={<DashboardApp onOpenBooking={openBooking} />} />
            <Route path="/demo" element={<DashboardApp onOpenBooking={openBooking} />} />
            <Route path="/trades" element={<TradesPage onOpenBooking={openBooking} />} />
            <Route path="/studio" element={<PreviewStudioPage onOpenBooking={openBooking} />} />
            <Route path="/ops" element={<OperatorDashboard />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </>
        )}
      </Routes>

      {!isClientMode && (
        <PaymentModal
          isOpen={modalState.open}
          initialTab={modalState.tab}
          bookingContext={modalState}
          onClose={closeBooking}
        />
      )}
      {waitingWorker && (
        <div className="fixed bottom-4 left-4 right-4 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-line bg-white p-3.5 shadow-2xl dark:bg-[#161619]">
          <span className="text-xs font-medium text-fg">A new version of AI Vanguard is ready.</span>
          <button
            type="button"
            onClick={() => waitingWorker.postMessage('SKIP_WAITING')}
            className="rounded-xl bg-fg px-3 py-1.5 text-xs font-semibold text-canvas"
          >
            Update Now
          </button>
        </div>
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
