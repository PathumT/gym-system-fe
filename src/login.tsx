import { zodResolver } from '@hookform/resolvers/zod';
import { sendPasswordResetEmail, signInWithEmailAndPassword } from 'firebase/auth';
import { motion, useReducedMotion } from 'framer-motion';
import { Dumbbell } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from './components/ui/button';
import { appName, auth } from './config';

const fields = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().optional(),
});

export function Login() {
  const [reset, setReset] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const reduceMotion = useReducedMotion();
  const form = useForm({
    resolver: zodResolver(fields.refine((value) => reset || Boolean(value.password), {
      path: ['password'], message: 'Enter your password.',
    })),
    shouldUnregister: true,
    defaultValues: { email: '', password: '' },
  });
  const pending = form.formState.isSubmitting;
  const errors = form.formState.errors;

  return <main className="center">
    <motion.section className="panel" aria-labelledby="login-heading"
      initial={reduceMotion ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .2 }}>
      <div className="brand"><Dumbbell aria-hidden="true" />{appName}</div>
      <h1 id="login-heading">{reset ? 'Reset password' : 'Staff sign-in'}</h1>
      <form noValidate onSubmit={form.handleSubmit(async ({ email, password }) => {
        if (!auth) return;
        setMessage('');
        setFailed(false);
        try {
          if (reset) {
            await sendPasswordResetEmail(auth, email);
            setMessage('If the account can be reset, a link will arrive by email.');
          } else {
            await signInWithEmailAndPassword(auth, email, password ?? '');
          }
        } catch {
          setFailed(true);
          setMessage(reset ? 'The reset request could not be completed.' : 'Sign-in failed. Check your email and password.');
        }
      })}>
        <label>Email<input {...form.register('email')} type="email" autoComplete="username" required
          aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'login-email-error' : undefined} /></label>
        {errors.email && <p id="login-email-error" role="alert">{errors.email.message}</p>}
        {!reset && <>
          <label>Password<input {...form.register('password')} type="password" autoComplete="current-password" required
            aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? 'login-password-error' : undefined} /></label>
          {errors.password && <p id="login-password-error" role="alert">{errors.password.message}</p>}
        </>}
        {message && <p role={failed ? 'alert' : 'status'}>{message}</p>}
        <Button type="submit" disabled={pending}>{pending ? 'Please wait…' : reset ? 'Send reset link' : 'Sign in'}</Button>
        <Button variant="outline" disabled={pending} onClick={() => {
          setReset(!reset);
          setMessage('');
          form.clearErrors();
        }}>{reset ? 'Back to sign-in' : 'Forgot password?'}</Button>
      </form>
    </motion.section>
  </main>;
}
