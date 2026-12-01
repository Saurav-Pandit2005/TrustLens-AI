import { Navigate, Outlet } from "react-router-dom";
import Navbar from "../components/Navbar";
import { useAuth } from "../context/AuthContext";

/** Protected app shell: sticky top navigation + page content (no sidebar). */
export default function DashboardLayout() {
  const { isAuthenticated, booting } = useAuth();

  if (booting) return null;
  // FUTURE: replace with real session/JWT validation
  if (!isAuthenticated) return <Navigate to="/login" replace />;

  return (
    <div className="console-shell console-bg min-h-screen">
      <Navbar />
      <main className="mx-auto w-full max-w-[1360px] px-4 py-6 lg:px-8 lg:py-8">
        <Outlet />
      </main>
    </div>
  );
}
