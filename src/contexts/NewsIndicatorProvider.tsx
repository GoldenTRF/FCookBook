import { useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { acknowledgeVersion, getAcknowledgedVersion } from '@/services/update-notifications';
import { isNewerVersion } from '@/lib/versions';
import { version as bundleVersion } from '../../package.json';
import { NewsIndicatorContext } from './NewsIndicatorContext';

const newsPath = '/news';

// Acknowledgement failures never block the app; the indicator may reappear on the next load (ADR 0009).
function acknowledgeBundle() {
    acknowledgeVersion(bundleVersion).catch(() => undefined);
}

/**
 * Account-wide "unread News" state (ADR 0009, issue #19). Mount it once per account (keyed by the user id) inside
 * the approved route branch. A missing acknowledgement means a new account: the bundle version is acknowledged and
 * nothing is shown. Visiting News acknowledges the bundle and hides the indicator for the rest of the session.
 */
export function NewsIndicatorProvider({ children }: { children: ReactNode }) {
    const { pathname } = useLocation();
    const [behind, setBehind] = useState(false);
    const [newsVisited, setNewsVisited] = useState(false);
    // Adjusting state during render (not in an Effect) hides the indicator in the same render that shows News.
    if (pathname === newsPath && !newsVisited) setNewsVisited(true);

    useEffect(() => {
        let active = true;
        getAcknowledgedVersion().then(stored => {
            if (!active) return;
            if (stored === null) acknowledgeBundle();
            else setBehind(isNewerVersion(bundleVersion, stored));
        }, () => undefined);
        return () => { active = false; };
    }, []);

    useEffect(() => {
        if (newsVisited) acknowledgeBundle();
    }, [newsVisited]);

    return <NewsIndicatorContext.Provider value={behind && !newsVisited}>{children}</NewsIndicatorContext.Provider>;
}
