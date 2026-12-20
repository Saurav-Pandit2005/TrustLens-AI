// HashRouter keeps deep links working when the built app is served as a
// single static file. Swap for BrowserRouter once a server with SPA
// fallback routing is available.
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import DashboardLayout from "./layouts/DashboardLayout";

import Login from "./pages/Login";
import Signup from "./pages/Signup";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Dashboard from "./pages/Dashboard";
import TransactionCheck from "./pages/TransactionCheck";
import FraudResult from "./pages/FraudResult";
import TransactionHistory from "./pages/TransactionHistory";
import Analytics from "./pages/Analytics";
import Profile from "./pages/Profile";
import HeroPage from "./pages/HeroPage";
import EnterConsole from "./pages/EnterConsole";
import FraudSpikes from "./pages/FraudSpikes";

/**
 * TrustLens — application routes
 *
 *  /                  Login          (public)
 *  /signup            Sign Up        (public)
 *  /forgot-password   Request a reset email (public)
 *  /reset-password    Choose a new password  (public, from the emailed link)
 *  /entering          Post-login entry sequence → /dashboard
 *  /dashboard         Dashboard      (protected)
 *  /transaction-check Transaction Check
 *  /fraud-result      Fraud Result
 *  /history           Transaction History
 *  /analytics         Risk Analytics
 *  /fraud-spikes      Fraud-spike detector
 *  /profile           Profile / Settings
 */
export default function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <Routes>
          {/* Public */}
          <Route  path="/" element={<HeroPage/>} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />

          {/* Post-login hand-off animation (guards auth itself) */}
          <Route path="/entering" element={<EnterConsole />} />

          {/* Protected app shell */}
          <Route element={<DashboardLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/transaction-check" element={<TransactionCheck />} />
            <Route path="/fraud-result" element={<FraudResult />} />
            <Route path="/history" element={<TransactionHistory />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/fraud-spikes" element={<FraudSpikes />} />
            <Route path="/profile" element={<Profile />} />
          </Route>

          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
  );
}
