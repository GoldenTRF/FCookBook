import { Outlet } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { useNewerDeployment } from '@/hooks/useNewerDeployment';
import { NewsIndicatorProvider } from '@/contexts/NewsIndicatorProvider';
import { UpdatePrompt } from '@/components/common/UpdatePrompt';

// Approved-only frame (issue #19): News indicator state per account and the in-session update prompt.
export function UpdateNotifierLayout() {
    const { session } = useAuth();
    const updateAvailable = useNewerDeployment();
    return <NewsIndicatorProvider key={session?.user.id ?? ''}>
        <Outlet />
        {updateAvailable && <UpdatePrompt />}
    </NewsIndicatorProvider>;
}
