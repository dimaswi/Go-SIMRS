import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { authApi, settingsApi } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import {
  getSavedAccounts,
  removeSavedAccount,
  touchSavedAccount,
  upsertSavedAccount,
  type SavedAuthAccount,
} from '@/lib/saved-accounts';
import { setPageTitle, getAppName } from '@/lib/page-title';
import { Eye, EyeOff, Loader2, LogIn, ShieldCheck, Trash2 } from 'lucide-react';

const getBaseUrl = () => {
  const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8080/api';
  return apiUrl.replace(/\/api$/, '');
};

export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuthStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberLogin, setRememberLogin] = useState(true);
  const [savedAccounts, setSavedAccounts] = useState<SavedAuthAccount[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [appName, setAppName] = useState(() => getAppName() || 'SIMRS');
  const [appLogo, setAppLogo] = useState(() => localStorage.getItem('appLogo') || '');
  const [appSubtitle, setAppSubtitle] = useState(() => localStorage.getItem('appSubtitle') || 'Sistem Informasi Manajemen Rumah Sakit');
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    setPageTitle('Login');
    loadSettings();
    setSavedAccounts(getSavedAccounts());
  }, []);

  const refreshSavedAccounts = useCallback(() => {
    setSavedAccounts(getSavedAccounts());
  }, []);

  const updateFavicon = (faviconUrl: string) => {
    const BASE_URL = getBaseUrl();
    const fullUrl = faviconUrl.startsWith('http') ? faviconUrl : `${BASE_URL}${faviconUrl}`;
    let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = fullUrl;
  };

  const loadSettings = async () => {
    try {
      const response = await settingsApi.getAll();
      const settings = response.data.data;

      if (settings.app_name) {
        setAppName(settings.app_name);
        localStorage.setItem('appName', settings.app_name);
      }
      if (settings.app_subtitle) {
        setAppSubtitle(settings.app_subtitle);
        localStorage.setItem('appSubtitle', settings.app_subtitle);
      }
      if (settings.app_logo) {
        setAppLogo(settings.app_logo);
        localStorage.setItem('appLogo', settings.app_logo);
        setLogoError(false);
      }
      if (settings.app_favicon) {
        localStorage.setItem('appFavicon', settings.app_favicon);
        updateFavicon(settings.app_favicon);
      }
    } catch {
      setAppName(getAppName());
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await authApi.login({ identifier: email, password });
      login(response.data.token, response.data.user);
      if (rememberLogin) {
        upsertSavedAccount(response.data.token, response.data.user);
      }
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Login gagal. Periksa kembali NIP/Username dan kata sandi.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = async (account: SavedAuthAccount) => {
    try {
      setLoading(true);
      setError('');
      localStorage.setItem('token', account.token);
      await authApi.getProfile();
      login(account.token, account.user);
      touchSavedAccount(account.key);
      navigate('/dashboard');
    } catch {
      localStorage.removeItem('token');
      setError('Sesi telah berakhir atau tidak valid. Silakan login kembali.');
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveSavedAccount = (e: React.MouseEvent, accountKey: string) => {
    e.stopPropagation();
    removeSavedAccount(accountKey);
    refreshSavedAccounts();
  };

  const logoSrc = appLogo
    ? appLogo.startsWith('http')
      ? appLogo
      : `${getBaseUrl()}${appLogo}`
    : '';

  return (
    <div className="min-h-dvh w-full bg-[var(--rail)] text-[var(--ink)] flex flex-col items-center justify-center p-4 font-sans">
      <div className="w-full max-w-[400px] bg-[var(--canvas)] border border-[var(--line-strong)] rounded-[7px] shadow-[0_4px_16px_rgba(24,23,21,0.06)] overflow-hidden">
        <div className="p-6">
          {/* Brand Header */}
          <div className="flex items-center gap-2.5 mb-5 pb-4 border-b border-[var(--line)]">
            <div className="size-9 rounded-[6px] bg-[var(--wa-tint)] text-[var(--wa)] border border-[var(--wa)]/15 flex items-center justify-center overflow-hidden shrink-0">
              {logoSrc && !logoError ? (
                <img
                  src={logoSrc}
                  alt={appName}
                  className="size-full object-contain p-0.5"
                  onError={() => setLogoError(true)}
                />
              ) : (
                <ShieldCheck className="size-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-[13.5px] font-bold tracking-[-0.02em] text-[var(--ink)] truncate">
                {appName}
              </div>
              <div className="text-[11px] text-[var(--ink-3)] truncate">
                {appSubtitle || 'Sistem Informasi Manajemen Rumah Sakit'}
              </div>
            </div>
          </div>

          <div className="mb-4">
            <h1 className="text-[15px] font-bold tracking-[-0.015em] text-[var(--ink)]">
              Masuk ke Sistem
            </h1>
            <p className="text-[12px] text-[var(--ink-3)] mt-0.5">
              Masukkan NIP Pegawai / Username dan kata sandi Anda.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="space-y-1.5">
              <Label htmlFor="identifier" className="text-[12px] font-medium text-[var(--ink-2)]">
                NIP Pegawai / Username
              </Label>
              <Input
                id="identifier"
                type="text"
                placeholder="Masukkan NIP atau Username..."
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-9"
                required
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-[12px] font-medium text-[var(--ink-2)]">
                Kata Sandi
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-9 pr-9"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-3)] hover:text-[var(--ink)] cursor-pointer"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-0.5">
              <Checkbox
                id="remember-login"
                checked={rememberLogin}
                onCheckedChange={(checked) => setRememberLogin(checked === true)}
              />
              <Label htmlFor="remember-login" className="text-[12px] text-[var(--ink-2)] cursor-pointer">
                Simpan akun ini di perangkat
              </Label>
            </div>

            {error && (
              <div className="text-[12px] text-[var(--danger)] bg-[var(--danger-tint)] px-3 py-2 rounded-[5px] border border-[var(--danger)]/20">
                {error}
              </div>
            )}

            <Button
              type="submit"
              variant="brand"
              className="w-full h-9 text-[12.5px] font-semibold"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Memproses...
                </>
              ) : (
                'Masuk'
              )}
            </Button>

            {savedAccounts.length > 0 && (
              <div className="pt-2 space-y-2 border-t border-[var(--line)]">
                <p className="text-[10.5px] font-mono font-semibold uppercase tracking-wider text-[var(--ink-3)]">
                  Akun Tersimpan
                </p>
                <div className="space-y-1">
                  {savedAccounts.map((account) => (
                    <div
                      key={account.key}
                      className="flex w-full items-center justify-between rounded-[5px] border border-[var(--line)] bg-[var(--subtle)] px-2.5 py-1.5 hover:bg-[var(--hover)] transition-colors"
                    >
                      <span className="min-w-0 pr-2">
                        <span className="block truncate text-[12px] font-medium text-[var(--ink)]">
                          {account.user.full_name}
                        </span>
                        <span className="block truncate text-[11px] font-mono text-[var(--ink-3)]">
                          {account.user.email}
                        </span>
                      </span>
                      <span className="flex items-center gap-1 shrink-0">
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => handleQuickLogin(account)}
                        >
                          <LogIn className="size-3" />
                          Masuk
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          className="px-1.5"
                          onClick={(e) => handleRemoveSavedAccount(e, account.key)}
                        >
                          <Trash2 className="size-3 text-[var(--ink-3)]" />
                        </Button>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </form>
        </div>

        <div className="px-6 py-3 bg-[var(--subtle)] border-t border-[var(--line)] text-center text-[11px] text-[var(--ink-3)] font-mono">
          &copy; {new Date().getFullYear()} {appName}
        </div>
      </div>
    </div>
  );
}
