import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { returnToFromState } from '@/lib/redirect';
import { LoadingScreen } from '@/components/common/LoadingScreen';

export function GuestRoute() {
    const { isLoading, isAuthenticated, isApproved, isAdmin } = useAuth();
    const location = useLocation();
    // Keep forms mounted during submission so field values and errors survive.
    if (isLoading || !isAuthenticated) return <Outlet />;
    return <Navigate to={isApproved ? returnToFromState(location.state, isAdmin) : '/account/status'} state={location.state} replace />;
}

export function AuthenticatedRoute() {
    const { isAuthenticated, isLoading } = useAuth();
    const location = useLocation();
    if (isAuthenticated) return <Outlet />;
    if (isLoading) return <LoadingScreen />;
    return <Navigate to="/login" state={{ from: location.pathname + location.search + location.hash }} replace />;
}

// Compose inside AuthenticatedRoute; previously verified access survives token rotation.
export function ApprovedRoute() {
    const { isApproved, isLoading } = useAuth();
    const location = useLocation();
    if (isApproved) return <Outlet />;
    if (isLoading) return <LoadingScreen />;
    return <Navigate to="/account/status" state={{ from: location.pathname + location.search + location.hash }} replace />;
}

// Compose inside ApprovedRoute.
export function AdminRoute() {
    const { isAdmin, isLoading } = useAuth();
    if (isAdmin) return <Outlet />;
    if (isLoading) return <LoadingScreen />;
    return <Navigate to="/" replace />;
}
