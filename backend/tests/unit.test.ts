import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import type { Request, Response } from 'express';
import { csrfProtection } from '../src/middleware/csrf.js';
import { createTaskSchema, updateTaskSchema, taskQuerySchema } from '../src/validation/task.js';
import { registerSchema, loginSchema } from '../src/validation/auth.js';

function mockRes() {
  const res: Partial<Response> & { statusCode?: number; body?: unknown } = {};
  res.status = (code: number) => {
    res.statusCode = code;
    return res as Response;
  };
  res.json = (payload: unknown) => {
    res.body = payload;
    return res as Response;
  };
  return res;
}

describe('TaskBuddy Backend Middleware & Validation', () => {
  const originalEnv = process.env.NODE_ENV;
  const originalFrontend = process.env.FRONTEND_URL;

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
    process.env.FRONTEND_URL = originalFrontend;
  });

  it('rejects lookalike localhost hosts and malformed origins in csrfProtection', () => {
    process.env.NODE_ENV = 'development';
    process.env.FRONTEND_URL = 'https://app.example.com';

    let nextCalled = false;
    const res1 = mockRes();
    csrfProtection(
      { method: 'POST', headers: { origin: 'http://localhost.attacker.com' } } as Request,
      res1 as Response,
      () => {
        nextCalled = true;
      }
    );
    assert.equal(nextCalled, false);
    assert.equal(res1.statusCode, 403);

    const res2 = mockRes();
    csrfProtection(
      { method: 'POST', headers: { origin: 'not-a-valid-url' } } as Request,
      res2 as Response,
      () => {
        nextCalled = true;
      }
    );
    assert.equal(nextCalled, false);
    assert.equal(res2.statusCode, 403);

    const res3 = mockRes();
    csrfProtection(
      { method: 'POST', headers: { origin: 'http://localhost:5173' } } as Request,
      res3 as Response,
      () => {
        nextCalled = true;
      }
    );
    assert.equal(nextCalled, true);
  });

  it('enforces protocol match in production csrfProtection', () => {
    process.env.NODE_ENV = 'production';
    process.env.FRONTEND_URL = 'https://app.example.com';

    let nextCalled = false;
    const res1 = mockRes();
    csrfProtection(
      { method: 'DELETE', headers: { origin: 'http://app.example.com' } } as Request,
      res1 as Response,
      () => {
        nextCalled = true;
      }
    );
    assert.equal(nextCalled, false);
    assert.equal(res1.statusCode, 403);

    const res2 = mockRes();
    csrfProtection(
      { method: 'DELETE', headers: { origin: 'https://app.example.com' } } as Request,
      res2 as Response,
      () => {
        nextCalled = true;
      }
    );
    assert.equal(nextCalled, true);
  });

  it('validates task and auth Zod schemas cleanly', () => {
    const created = createTaskSchema.parse({
      title: '  Ship CSRF fix  ',
      priority: 'high',
      dueDate: '2026-12-10',
    });
    assert.equal(created.title, 'Ship CSRF fix');
    assert.equal(created.status, 'todo');

    assert.throws(() =>
      createTaskSchema.parse({ title: 'x', priority: 'high' })
    );
    assert.throws(() =>
      updateTaskSchema.parse({ dueDate: '12/10/2026' })
    );
    assert.equal(taskQuerySchema.parse({ sort: 'dueDate-asc' }).sort, 'dueDate-asc');

    const reg = registerSchema.parse({
      name: '  Rajath  ',
      email: 'USER@Example.COM',
      password: 'secretpassword',
    });
    assert.equal(reg.email, 'user@example.com');
    assert.throws(() => loginSchema.parse({ email: 'bad', password: '' }));
  });
});
