import { useEffect, useState } from 'react';
import { fetchDeployedVersion } from '@/services/update-notifications';
import { isNewerVersion } from '@/lib/versions';
import { version as bundleVersion } from '../../package.json';

const pollMs = 10 * 60 * 1000;

/**
 * True once `/version.json` reports a release newer than this bundle (ADR 0009, issue #19). Checks every 10 minutes
 * and whenever the tab becomes visible; one request at a time, aborted on unmount. Once true it stays true and
 * polling stops, because only a reload can load the new bundle.
 */
export function useNewerDeployment() {
    const [available, setAvailable] = useState(false);
    useEffect(() => {
        if (available) return;
        let inFlight: AbortController | null = null;
        const check = () => {
            if (inFlight) return;
            const controller = new AbortController();
            inFlight = controller;
            void fetchDeployedVersion(controller.signal).then(deployed => {
                if (controller.signal.aborted) return;
                inFlight = null;
                if (deployed !== null && isNewerVersion(deployed, bundleVersion)) setAvailable(true);
            });
        };
        const onVisibilityChange = () => { if (document.visibilityState === 'visible') check(); };
        const timer = setInterval(check, pollMs);
        document.addEventListener('visibilitychange', onVisibilityChange);
        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', onVisibilityChange);
            inFlight?.abort();
        };
    }, [available]);
    return available;
}
