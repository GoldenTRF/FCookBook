import { version } from '../../../package.json';

export function AppVersion() {
    return <p className="text-left text-xs text-muted-foreground">Версия {version}</p>;
}
