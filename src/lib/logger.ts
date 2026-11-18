type Level = 'debug' | 'info' | 'warn' | 'error';

export type LogFields = Record<string, unknown>;

export interface Logger {
  debug(event: string, fields?: LogFields): void;
  info(event: string, fields?: LogFields): void;
  warn(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
  child(fields: LogFields): Logger;
}

function write(level: Level, event: string, fields: LogFields): void {
  if (process.env.NODE_ENV === 'test' && level !== 'error') return;
  const line = JSON.stringify({ ts: new Date().toISOString(), level, event, ...fields });
  (level === 'error' ? process.stderr : process.stdout).write(`${line}\n`);
}

export function createLogger(base: LogFields = {}): Logger {
  return {
    debug: (event, fields = {}) => write('debug', event, { ...base, ...fields }),
    info: (event, fields = {}) => write('info', event, { ...base, ...fields }),
    warn: (event, fields = {}) => write('warn', event, { ...base, ...fields }),
    error: (event, fields = {}) => write('error', event, { ...base, ...fields }),
    child: (fields) => createLogger({ ...base, ...fields }),
  };
}

export const logger = createLogger({ service: 'brewly-api' });
