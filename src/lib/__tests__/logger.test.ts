import { describe, it, expect, vi, afterEach } from 'vitest';
import { logError, logWarn } from '../logger.js';

describe('logger', () => {
  const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

  afterEach(() => {
    errorSpy.mockClear();
  });

  it('logError writes [error] prefix and message to stderr', () => {
    logError('test message');

    expect(errorSpy).toHaveBeenCalledOnce();
    const output = errorSpy.mock.calls[0][0] as string;
    expect(output).toMatch(/\[error\] test message/);
  });

  it('logWarn writes [warn] prefix and message to stderr', () => {
    logWarn('test message');

    expect(errorSpy).toHaveBeenCalledOnce();
    const output = errorSpy.mock.calls[0][0] as string;
    expect(output).toMatch(/\[warn\] test message/);
  });
});
