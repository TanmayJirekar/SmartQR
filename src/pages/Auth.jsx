import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, QrCode } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function submit(event) {
    event.preventDefault();
    if (!isSupabaseConfigured) return toast.error('Configure Supabase environment variables first.');
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success('Welcome back');
    navigate('/dashboard');
  }

  return (
    <AuthCard title="Welcome back" subtitle="Sign in to manage your business">
      <form className="form" onSubmit={submit}>
        <label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" /></label>
        <label>Password<div className="password-field"><input type={show ? 'text' : 'password'} required value={password} onChange={(e) => setPassword(e.target.value)} /><button type="button" onClick={() => setShow(!show)}>{show ? <EyeOff /> : <Eye />}</button></div></label>
        <Link className="text-link" to="/forgot-password">Forgot password?</Link>
        <button className="button primary full" disabled={busy}>{busy ? 'Signing in...' : 'Login'}</button>
      </form>
      <p className="auth-switch">New to SmartQR? <Link to="/register">Create a free account</Link></p>
    </AuthCard>
  );
}

export function Register() {
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function submit(event) {
    event.preventDefault();
    if (!isSupabaseConfigured) return toast.error('Configure Supabase environment variables first.');
    const form = new FormData(event.currentTarget);
    const password = form.get('password');
    const confirm = form.get('confirm');
    if (password !== confirm) return toast.error('Passwords do not match');
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: form.get('email'),
      password,
      options: { data: { full_name: form.get('name'), business_name: form.get('business') } },
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    if (data.session) {
      toast.success('Account created');
      navigate('/setup');
    } else {
      toast.success('Check your email to verify your account');
    }
  }

  return (
    <AuthCard title="Create your free account" subtitle="Start building your digital storefront">
      <form className="form" onSubmit={submit}>
        <label>Full name<input name="name" required minLength={2} /></label>
        <label>Email<input name="email" type="email" required /></label>
        <label>Business name <small>(optional)</small><input name="business" /></label>
        <label>Password<input name="password" type="password" required minLength={8} /></label>
        <label>Confirm password<input name="confirm" type="password" required minLength={8} /></label>
        <button className="button primary full" disabled={busy}>{busy ? 'Creating account...' : 'Create Free Account'}</button>
      </form>
      <p className="auth-switch">Already have an account? <Link to="/login">Login</Link></p>
    </AuthCard>
  );
}

export function ForgotPassword() {
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventEvent?.();
    event.preventDefault();
    if (!isSupabaseConfigured) return toast.error('Configure Supabase first.');
    setBusy(true);
    const email = new FormData(event.currentTarget).get('email');
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success('Password reset email sent');
  }
  return <AuthCard title="Reset your password" subtitle="We will email you a secure reset link"><form className="form" onSubmit={submit}><label>Email<input name="email" type="email" required /></label><button className="button primary full" disabled={busy}>{busy ? 'Sending...' : 'Send reset link'}</button></form></AuthCard>;
}

export function ResetPassword() {
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get('password') !== form.get('confirm')) return toast.error('Passwords do not match');
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: form.get('password') });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success('Password updated');
  }
  return <AuthCard title="Choose a new password"><form className="form" onSubmit={submit}><label>New password<input name="password" type="password" minLength={8} required /></label><label>Confirm password<input name="confirm" type="password" minLength={8} required /></label><button className="button primary full" disabled={busy}>Update password</button></form></AuthCard>;
}

function AuthCard({ title, subtitle, children }) {
  return (
    <div className="auth-page">
      <Link className="auth-logo" to="/"><span className="brand-mark"><QrCode /></span><b>SmartQR Business</b></Link>
      <div className="auth-card"><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}{children}</div>
    </div>
  );
}
