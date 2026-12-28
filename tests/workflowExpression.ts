// Minimal evaluator for the GitHub Actions expression subset used by the workflow gates (issue #215):
// property paths, string/boolean/null literals, ==, !=, &&, ||, !, parentheses, format() and the status functions.
// Like GitHub, && and || return an operand and string equality ignores case.
type Value = string | boolean | number | null | Record<string, unknown>;
export interface ExpressionContext {
    [name: string]: unknown;
    status?: { cancelled?: boolean; failure?: boolean; success?: boolean };
}

const tokenPattern = /\s*(?:(\$\{\{|\}\})|('(?:[^']|'')*')|(==|!=|&&|\|\||[!(),])|([A-Za-z_][\w-]*\()|([A-Za-z_][\w.-]*)|(\S))/gy;

function tokenize(source: string): string[] {
    const tokens: string[] = [];
    tokenPattern.lastIndex = 0;
    for (let match = tokenPattern.exec(source); match; match = tokenPattern.exec(source)) {
        if (match[6]) throw new Error(`Unsupported expression character ${match[6]}`);
        if (!match[1]) tokens.push(match[0].trim());
        if (tokenPattern.lastIndex >= source.length) break;
    }
    return tokens;
}

function truthy(value: Value): boolean {
    return value !== null && value !== false && value !== '' && value !== 0;
}

function equal(left: Value, right: Value): boolean {
    if (typeof left === 'string' && typeof right === 'string') return left.toLowerCase() === right.toLowerCase();
    return left === right;
}

export function evaluate(expression: string, context: ExpressionContext): Value {
    const tokens = tokenize(expression);
    let position = 0;
    const peek = () => tokens[position];
    const take = (expected?: string) => {
        const token = tokens[position++];
        if (expected !== undefined && token !== expected) throw new Error(`Expected ${expected}, got ${token}`);
        return token;
    };
    const primary = (): Value => {
        const token = take();
        if (token === undefined) throw new Error('Unexpected end of expression');
        if (token === '!') return !truthy(primary());
        if (token === '(') {
            const value = or();
            take(')');
            return value;
        }
        if (token.startsWith("'")) return token.slice(1, -1).replaceAll("''", "'");
        if (token === 'true' || token === 'false') return token === 'true';
        if (token === 'null') return null;
        if (token.endsWith('(')) {
            const name = token.slice(0, -1);
            const args: Value[] = [];
            while (peek() !== ')') {
                args.push(or());
                if (peek() === ',') take(',');
            }
            take(')');
            const status = context.status ?? {};
            if (name === 'cancelled') return status.cancelled === true;
            if (name === 'always') return true;
            if (name === 'failure') return status.failure === true;
            if (name === 'success') return status.success ?? (status.failure !== true && status.cancelled !== true);
            if (name === 'format') {
                const [template, ...values] = args;
                return String(template).replace(/\{(\d+)\}/g, (_match, index: string) => String(values[Number(index)] ?? ''));
            }
            throw new Error(`Unsupported function ${name}`);
        }
        let value: unknown = context;
        for (const key of token.split('.')) {
            value = value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined;
        }
        return (value ?? null) as Value;
    };
    const comparison = (): Value => {
        let left = primary();
        while (peek() === '==' || peek() === '!=') {
            const operator = take();
            const right = primary();
            left = operator === '==' ? equal(left, right) : !equal(left, right);
        }
        return left;
    };
    const and = (): Value => {
        let left = comparison();
        while (peek() === '&&') {
            take();
            const right = comparison();
            left = truthy(left) ? right : left;
        }
        return left;
    };
    const or = (): Value => {
        let left = and();
        while (peek() === '||') {
            take();
            const right = and();
            left = truthy(left) ? left : right;
        }
        return left;
    };
    const result = or();
    if (position !== tokens.length) throw new Error(`Unexpected token ${tokens[position]}`);
    return result;
}

export function condition(expression: string | undefined, context: ExpressionContext): boolean {
    return expression === undefined ? true : truthy(evaluate(expression, context));
}

const statusFunction = /\b(?:success|failure|cancelled|always)\(\)/;

// GitHub prefixes a job condition without a status function with success(). For a job, success() is true only when
// every job in its transitive needs chain succeeded, so a skipped ancestor skips it too; failure() is true when any
// ancestor failed. ancestors defaults to the direct needs; runWorkflow passes the whole chain.
export function jobRuns(expression: string | undefined, needs: Record<string, { result: string; outputs?: Record<string, string> }>,
    context: ExpressionContext, ancestors: string[] = Object.values(needs).map(need => need.result)): boolean {
    const cancelled = context.status?.cancelled === true;
    const success = !cancelled && ancestors.every(result => result === 'success');
    const status = { cancelled, failure: context.status?.failure === true || ancestors.includes('failure'), success };
    const scoped = { ...context, needs, status };
    if (expression !== undefined && statusFunction.test(expression)) return condition(expression, scoped);
    return success && condition(expression, scoped);
}

// Runs the jobs in declaration order (each job's needs must come first). A running job gets results[job] (default
// success) and outputs[job]; a job whose condition is false is skipped. Returns every job's result.
export function runWorkflow(jobs: Record<string, { if?: string; needs?: string | string[] }>, context: ExpressionContext,
    results: Record<string, string> = {}, outputs: Record<string, Record<string, string>> = {}): Record<string, string> {
    const finished: Record<string, string> = {};
    const chains: Record<string, Set<string>> = {};
    for (const [name, job] of Object.entries(jobs)) {
        const direct = job.needs === undefined ? [] : [job.needs].flat();
        const chain = new Set<string>();
        const needs: Record<string, { result: string; outputs: Record<string, string> }> = {};
        for (const need of direct) {
            if (!(need in finished)) throw new Error(`Job ${name} needs ${need}, which is not declared before it`);
            chain.add(need);
            chains[need]!.forEach(ancestor => chain.add(ancestor));
            needs[need] = { result: finished[need]!, outputs: finished[need] === 'skipped' ? {} : outputs[need] ?? {} };
        }
        chains[name] = chain;
        const runs = jobRuns(job.if, needs, context, [...chain].map(ancestor => finished[ancestor]!));
        finished[name] = runs ? results[name] ?? 'success' : 'skipped';
    }
    return finished;
}

// Value fields (for example a concurrency group) are literal text with ${{ }} interpolation.
export function interpolate(value: string, context: ExpressionContext): string {
    return value.replace(/\$\{\{([\s\S]*?)\}\}/g, (_match, expression: string) => String(evaluate(expression, context) ?? ''));
}
