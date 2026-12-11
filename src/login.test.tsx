import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Login } from './login';
import { sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth';

vi.mock('./config', () => ({ appName: 'FitCore', auth: {} }));
vi.mock('firebase/auth', () => ({ signInWithEmailAndPassword: vi.fn(), sendPasswordResetEmail: vi.fn() }));

describe('Staff sign-in', () => {
  beforeEach(() => vi.clearAllMocks());

  it('displays inline validation before submitting invalid credentials', async () => {
    render(<Login />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'invalid-email' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument();
    expect(signInWithEmailAndPassword).not.toHaveBeenCalled();
  });

  it('sends a reset email without exposing whether the account exists', async () => {
    render(<Login />);
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }));
    expect(screen.queryByLabelText('Password', { exact: true })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'staff@example.test' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));
    expect(await screen.findByRole('status')).toHaveTextContent('If the account can be reset');
    expect(sendPasswordResetEmail).toHaveBeenCalledWith({}, 'staff@example.test');
  });
});
