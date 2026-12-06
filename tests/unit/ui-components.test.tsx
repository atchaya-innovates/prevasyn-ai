import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import LoginPage from '@/app/login/page';
import { ToastProvider } from '@/components/ui/primitives';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe('LoginPage Accessibility & Rendering', () => {
  it('renders semantic tabs, accessible inputs, and role quick-access buttons', () => {
    render(
      <ToastProvider>
        <LoginPage />
      </ToastProvider>
    );

    expect(screen.getByRole('heading', { name: /Predict • Prevent • Preserve/i })).toBeInTheDocument();
    expect(screen.getByRole('tablist', { name: /Authentication modes/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Work Email/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Administrator/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Viewer \(Read-Only\)/i })).toBeInTheDocument();
  });
});
