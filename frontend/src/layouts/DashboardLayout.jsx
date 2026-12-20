import { Navigate, Outlet } from "react-router-dom";
import Navbar from "../components/Navbar";
import Backdrop from "../components/Backdrop";
import PointerField from "../components/PointerField";
import { useAuth } from "../context/AuthContext";
import { useIdleLogout } from "../hooks/useIdleLogout";

const IDLE_MINUTES = 15;

/** Protected app shell: starfield backdrop + sticky top navigation + page content (no sidebar). */
export default function DashboardLayout() {
  const { isAuthenticated, booting, user, logout, clearSession } = useAuth();

  // "Auto sign-out after 15 min" control (Profile → Alerts & controls).
  useIdleLogout({
    enabled: isAuthenticated && Boolean(user?.settings?.session_timeout),
    minutes: IDLE_MINUTES,
    onIdle: () => {
      logout();
      clearSession(`You were signed out after ${IDLE_MINUTES} minutes of inactivity.`);
    },
  });

  if (booting) return null;
  if (!isAuthenticated) return <Navigate to="/login" replace />;

  return (
    <div className="console-shell console-bg min-h-screen">
      <Backdrop intensity="calm" />
      <div className="console-content">
        <Navbar />
        <main className="mx-auto w-full max-w-[1360px] px-4 py-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
      <PointerField />
    </div>
  );
}
