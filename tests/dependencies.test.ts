// @vitest-environment node
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { IncomingMessage } from 'node:http';
import { Socket } from 'node:net';
import { Duplex } from 'node:stream';
import { setImmediate } from 'node:timers/promises';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);

interface AjvConstructor {
    new(): {
        compile(schema: object): (value: unknown) => boolean;
    };
}

interface WebSocketConnection {
    readyState: number;
    terminate(): void;
}

interface WebSocketServerConstructor {
    new(options: object): {
        handleUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer, callback: (connection: WebSocketConnection) => void): void;
        close(): void;
    };
}

const websocketConsumers = ['miniflare', 'jsdom'] as const;

function expectPatchedWebSocket(version: string, context: string) {
    // GHSA-37g9-w4hg-h9qr: ws 8.x is patched starting with 8.23.0.
    // A future major or prerelease needs review rather than implicit acceptance.
    expect(version, context).toMatch(/^8\.\d+\.\d+$/);
    expect(Number(version.split('.')[1]), `${context}: ws 8.23.0 security floor`).toBeGreaterThanOrEqual(23);
}

function openWebSocket(consumer: typeof websocketConsumers[number]) {
    const consumerRequire = createRequire(require.resolve(consumer));
    const { WebSocketServer } = consumerRequire('ws') as { WebSocketServer: WebSocketServerConstructor };
    const server = new WebSocketServer({ noServer: true, maxPendingAutoPongs: 2, allowSynchronousEvents: true });
    const writes: Buffer[] = [];
    let blocked = false;
    const transport = new Duplex({
        read() {},
        write(chunk: Buffer, _encoding, complete) {
            writes.push(Buffer.from(chunk));
            // The peer may stop reading. Only the transport boundary is controlled.
            if (!blocked) complete();
        }
    });
    const request = new IncomingMessage(new Socket());
    request.method = 'GET';
    request.url = '/';
    request.headers = {
        upgrade: 'websocket',
        'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==',
        'sec-websocket-version': '13'
    };
    let connection: WebSocketConnection | undefined;
    server.handleUpgrade(request, transport, Buffer.alloc(0), upgraded => { connection = upgraded; });
    if (!connection) throw new Error(`${consumer}: valid WebSocket upgrade did not complete`);
    const upgradedConnection = connection;
    writes.length = 0;

    return {
        connection: upgradedConnection,
        transport,
        writes,
        blockWrites() { blocked = true; },
        close() {
            upgradedConnection.terminate();
            transport.destroy();
            request.destroy();
            server.close();
        }
    };
}

describe('dependency compatibility and security', () => {
    it('resolves compatible AJV separately for the optional resolver peer and ESLint', () => {
        for (const [consumer, expectedMajor] of [['@hookform/resolvers', 8], ['eslint', 6]] as const) {
            const consumerRequire = createRequire(require.resolve(consumer));
            const metadata = consumerRequire('ajv/package.json') as { version: string };

            expect(Number(metadata.version.split('.')[0]), `${consumer} must resolve AJV ${expectedMajor}`).toBe(expectedMajor);

            const Ajv = consumerRequire('ajv') as AjvConstructor;
            const validate = new Ajv().compile({
                type: 'object',
                properties: { servings: { type: 'integer', minimum: 1 } },
                required: ['servings'],
                additionalProperties: false
            });

            expect(validate({ servings: 2 }), `${consumer}: valid schema input`).toBe(true);
            expect(validate({ servings: 0 }), `${consumer}: below minimum`).toBe(false);
            expect(validate({}), `${consumer}: missing required value`).toBe(false);
            expect(validate({ servings: 2, extra: true }), `${consumer}: unexpected property`).toBe(false);
        }
    });

    it('keeps every locked external WebSocket dependency above the advisory floor', () => {
        const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')) as {
            packages: Record<string, { version?: string }>;
        };
        const entries = Object.entries(lock.packages).filter(([path]) => /(^|\/)node_modules\/ws$/.test(path));

        expect(entries.length, 'the dependency contract must inspect at least one ws installation').toBeGreaterThan(0);
        for (const [path, metadata] of entries) expectPatchedWebSocket(metadata.version ?? '', path);
    });

    it.each(websocketConsumers)('resolves a patched external WebSocket implementation for %s', consumer => {
        const consumerRequire = createRequire(require.resolve(consumer));
        const { version } = consumerRequire('ws/package.json') as { version: string };

        expectPatchedWebSocket(version, consumer);
    });

    it.each(websocketConsumers)('preserves normal automatic Ping/Pong for %s', async consumer => {
        const socket = openWebSocket(consumer);
        try {
            // A masked client Ping containing "hi", then its unmasked server Pong.
            socket.transport.push(Buffer.from([0x89, 0x82, 0, 0, 0, 0, 0x68, 0x69]));
            await setImmediate();

            expect(Buffer.concat(socket.writes)).toEqual(Buffer.from([0x8a, 0x02, 0x68, 0x69]));
            expect(socket.transport.destroyed).toBe(false);
            expect(socket.connection.readyState).toBe(1);
        } finally {
            socket.close();
        }
    });

    it.each(websocketConsumers)('terminates bounded automatic Pong backlogs for %s', async consumer => {
        const socket = openWebSocket(consumer);
        try {
            socket.blockWrites();
            // Two empty masked Pings fit the configured pending limit.
            socket.transport.push(Buffer.from([
                0x89, 0x80, 0, 0, 0, 0,
                0x89, 0x80, 0, 0, 0, 0
            ]));
            await setImmediate();
            expect(socket.transport.destroyed, `${consumer}: allow backlog at the limit`).toBe(false);

            // Only one additional Ping crosses the limit; no flooding or OOM stress.
            socket.transport.push(Buffer.from([0x89, 0x80, 0, 0, 0, 0]));
            await setImmediate();

            expect(socket.transport.destroyed, `${consumer}: terminate when automatic Pong backlog exceeds two`).toBe(true);
        } finally {
            socket.close();
        }
    });
});
