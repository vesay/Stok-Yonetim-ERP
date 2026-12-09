import React, { useEffect, useState, useCallback } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  Layers,
  Warehouse,
  FileText,
  BarChart3,
  Activity,
  Bell,
  Sun,
  Moon,
  User,
  Menu,
  X,
  Boxes,
  ExternalLink,
  LogOut,
  KeyRound,
  UserCog,
} from 'lucide-react';
import { healthApi, stockAlertsApi } from './services/api';
import { ToastProvider } from './components/ToastContext';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { LoginView } from './components/auth/LoginView';
import { ChangePasswordForm } from './components/auth/ChangePasswordForm';
import { UsersView } from './components/UsersView';
import { NavTab, ROUTES } from './routes';
import { ROLE_META } from './types/api';
import { DashboardView } from './components/DashboardView';
import { ProductsView } from './components/ProductsView';
import { CategoriesView } from './components/CategoriesView';
import { WarehousesView } from './components/WarehousesView';
import { StockDocumentsView } from './components/documents/StockDocumentsView';
import { StockBalancesView } from './components/StockBalancesView';
import { StockMovementsView } from './components/StockMovementsView';
import { StockAlertsView } from './components/StockAlertsView';

const ErpShell: React.FC = () => {
  const { user, logout, can } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const activeTab: NavTab =
    (Object.keys(ROUTES) as NavTab[]).find((t) => t !== 'dashboard' && location.pathname.startsWith(ROUTES[t].path)) ??
    'dashboard';
  const setActiveTab = useCallback((tab: NavTab) => navigate(ROUTES[tab].path), [navigate]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);

  // Theme state
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('stok_yonetim_theme') === 'dark';
  });

  // Live API Health & Open Alerts Count
  const [apiHealthy, setApiHealthy] = useState<boolean | null>(null);
  const [openAlertCount, setOpenAlertCount] = useState<number>(0);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('stok_yonetim_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('stok_yonetim_theme', 'light');
    }
  }, [darkMode]);

  const checkSystemStatus = useCallback(async () => {
    const ok = await healthApi.check();
    setApiHealthy(ok);
    if (ok) {
      try {
        setOpenAlertCount(await stockAlertsApi.countOpen());
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    checkSystemStatus();
    const timer = setInterval(checkSystemStatus, 30000);
    return () => clearInterval(timer);
  }, [checkSystemStatus]);

  const navGroups: {
    title: string;
    items: { id: NavTab; label: string; icon: React.ReactNode; badge?: number }[];
  }[] = [
    {
      title: 'GENEL BAKIŞ',
      items: [
        {
          id: 'dashboard',
          label: 'Kontrol Paneli',
          icon: <LayoutDashboard className="w-4 h-4" />,
        },
      ],
    },
    {
      title: 'KATALOG & TANIMLAR',
      items: [
        {
          id: 'products',
          label: 'Ürün Kartları',
          icon: <Package className="w-4 h-4" />,
        },
        {
          id: 'categories',
          label: 'Kategoriler',
          icon: <Layers className="w-4 h-4" />,
        },
        {
          id: 'warehouses',
          label: 'Depolar',
          icon: <Warehouse className="w-4 h-4" />,
        },
      ],
    },
    {
      title: 'ENVANTER & OPERASYON',
      items: [
        {
          id: 'documents',
          label: 'Stok Fişleri',
          icon: <FileText className="w-4 h-4" />,
        },
        {
          id: 'balances',
          label: 'Stok Bakiyeleri',
          icon: <BarChart3 className="w-4 h-4" />,
        },
        {
          id: 'movements',
          label: 'Envanter Defteri',
          icon: <Activity className="w-4 h-4" />,
        },
        {
          id: 'alerts',
          label: 'Kritik Stok Uyarıları',
          icon: <Bell className="w-4 h-4" />,
          badge: openAlertCount,
        },
      ],
    },
    ...(can('admin')
      ? [
          {
            title: 'YÖNETİM',
            items: [{ id: 'admin' as NavTab, label: 'Kullanıcılar & Sistem', icon: <UserCog className="w-4 h-4" /> }],
          },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen flex bg-slate-100/70 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Mobil Arka Plan Karartma */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-slate-950/50 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Sol Yan Menü (Sidebar) */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-white dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800 flex flex-col justify-between transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          {/* Logo Alanı */}
          <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-sm">
                <Boxes className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-white leading-none">
                  StokYönetim
                </div>
                <div className="text-[11px] font-medium text-slate-400 mt-0.5">
                  ERP & Envanter Sistemi
                </div>
              </div>
            </div>
            <button
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-1 rounded-lg text-slate-400 hover:text-slate-600"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Menü Grupları */}
          <nav className="p-3.5 space-y-5">
            {navGroups.map((group) => (
              <div key={group.title}>
                <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {group.title}
                </div>
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          setActiveTab(item.id);
                          setSidebarOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                          active
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          {item.icon}
                          {item.label}
                        </span>
                        {item.badge !== undefined && item.badge > 0 && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              active
                                ? 'bg-white text-indigo-700'
                                : 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Alt Sistem Bilgisi */}
        <div className="p-4 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-medium">Backend API</span>
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <span
                  className={`w-2 h-2 rounded-full ${
                    apiHealthy === null
                      ? 'bg-amber-400 animate-pulse'
                      : apiHealthy
                      ? 'bg-emerald-500'
                      : 'bg-rose-500'
                  }`}
                />
                {apiHealthy === null
                  ? 'Kontrol...'
                  : apiHealthy
                  ? 'Çevrimiçi'
                  : 'Bağlantı Yok'}
              </span>
            </div>
            <div className="mt-2 pt-2 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between text-[11px] text-slate-400">
              <span>.NET 8 CQRS + DDD</span>
              <a
                href="/swagger"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
              >
                Swagger <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      </aside>

      {/* Sağ Ana İçerik Alanı */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Üst Çubuk (Topbar) */}
        <header className="h-16 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:block text-xs text-slate-500 dark:text-slate-400">
              Clean Architecture • Transactional Outbox • Ağırlıklı Ortalama Maliyet
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Oturumdaki kullanıcı */}
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs bg-slate-100 dark:bg-slate-800">
              <User className="w-3.5 h-3.5 text-indigo-500" />
              <strong>{user?.fullName}</strong>
              <span className="text-slate-500">({user ? ROLE_META[user.role].label : ''})</span>
            </div>
            <button
              onClick={() => setPasswordOpen(true)}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              title="Şifre Değiştir"
              aria-label="Şifre değiştir"
            >
              <KeyRound className="w-4 h-4" />
            </button>
            <button
              onClick={logout}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              title="Çıkış Yap"
              aria-label="Çıkış yap"
            >
              <LogOut className="w-4 h-4" />
            </button>

            {/* Kritik Stok Uyarı Zili */}
            <button
              onClick={() => setActiveTab('alerts')}
              className="relative p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
              title="Kritik Stok Uyarıları"
            >
              <Bell className="w-4 h-4" />
              {openAlertCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {openAlertCount}
                </span>
              )}
            </button>

            {/* Açık / Koyu Tema Geçişi */}
            <button
              onClick={() => setDarkMode((d) => !d)}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
              title={darkMode ? 'Açık Temaya Geç' : 'Koyu Temaya Geç'}
            >
              {darkMode ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* Sayfa İçeriği */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          <Routes>
            <Route path={ROUTES.dashboard.path} element={<DashboardView onNavigate={setActiveTab} onAlertsChanged={checkSystemStatus} />} />
            <Route path={ROUTES.products.path} element={<ProductsView />} />
            <Route path={ROUTES.categories.path} element={<CategoriesView />} />
            <Route path={ROUTES.warehouses.path} element={<WarehousesView />} />
            <Route path={ROUTES.documents.path} element={<StockDocumentsView onStockChanged={checkSystemStatus} />} />
            <Route path={ROUTES.balances.path} element={<StockBalancesView />} />
            <Route path={ROUTES.movements.path} element={<StockMovementsView />} />
            <Route path={ROUTES.alerts.path} element={<StockAlertsView onAlertsChanged={checkSystemStatus} />} />
            {can('admin') && <Route path={ROUTES.admin.path} element={<UsersView />} />}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>

      {passwordOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full p-6">
            <ChangePasswordForm onDone={() => setPasswordOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
};

/** Oturum durumuna göre giriş, zorunlu şifre değişikliği veya uygulama kabuğunu gösterir. */
const AuthGate: React.FC = () => {
  const { user, initializing } = useAuth();

  if (initializing) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">Oturum kontrol ediliyor...</div>;
  }
  if (!user) return <LoginView />;
  if (user.mustChangePassword) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 dark:bg-slate-950 p-4">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-7">
          <ChangePasswordForm forced />
        </div>
      </div>
    );
  }
  return <ErpShell />;
};

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <AuthGate />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
};

export default App;
