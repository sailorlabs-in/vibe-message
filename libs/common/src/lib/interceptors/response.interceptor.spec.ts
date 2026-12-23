import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';

import { ResponseInterceptor } from './response.interceptor';

const context = {} as ExecutionContext;
const handler = (value: unknown): CallHandler => ({ handle: () => of(value) });

describe('ResponseInterceptor', () => {
  it('passes through bodies that already carry a boolean success', async () => {
    const body = { success: true, data: { id: 1 } };
    const result = await lastValueFrom(new ResponseInterceptor().intercept(context, handler(body)));
    expect(result).toBe(body);
  });

  it('wraps other values', async () => {
    const result = await lastValueFrom(
      new ResponseInterceptor().intercept(context, handler([1, 2]))
    );
    expect(result).toMatchObject({ success: true, data: [1, 2] });
  });

  it('strips secret fields at any depth', async () => {
    const result = await lastValueFrom(
      new ResponseInterceptor(['password_hash']).intercept(
        context,
        handler({ success: true, data: { user: { id: 1, password_hash: 'x' } } })
      )
    );
    expect(result).toEqual({ success: true, data: { user: { id: 1 } } });
  });
});
