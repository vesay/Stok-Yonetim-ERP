import React, { useEffect, useState, useCallback } from 'react';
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
} from 'lucide-react';
import {
  healthApi,
  stockAlertsApi,
  getCurrentUserName,
  setCurrentUserName,
} from './services/api';
import { ToastProvider, useToast } from './components/ToastContext';
import { DashboardView, NavTab } from './components/DashboardView';
import { ProductsView } from './components/ProductsView';
import { CategoriesView } from './components/CategoriesView';
import { WarehousesView } from './components/WarehousesView';
import { StockDocumentsView } from './components/StockDocumentsView';
import { StockBalancesView } from './components/StockBalancesView';
import { StockMovementsView } from './components/StockMovementsView';
import { StockAlertsView } from './components/StockAlertsView';

const ErpShell: React.FC = () => {
  const { showSuccess } = useToast();
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Theme state
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('stok_yonetim_theme') === 'dark';
  });

  // Current User (X-User-Name header)
  const [userName, setUserName] = useState<string>(() => getCurrentUserName());
  const [editingUser, setEditingUser] = useState(false);
  const [tempUser, setTempUser] = useState(userName);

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
        const alerts = await stockAlertsApi.getAll(true);
        setOpenAlertCount(alerts.length);
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    checkSystemStatus();
    const timer = setInterval(checkSystemStatus, 8000);
    return () => clearInterval(timer);
  }, [checkSystemStatus]);

  const handleSaveUser = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = tempUser.trim() || 'admin';
    setCurrentUserName(cleaned);
    setUserName(cleaned);
    setEditingUser(false);
    showSuccess(
      'Aktif Operatör Güncellendi',
      `Bundan sonraki işlemlerde X-User-Name başlığı '${cleaned}' olarak gönderilecek.`
    );
  };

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
                href="http://localhost:5080/swagger"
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
            {/* Aktif Kullanıcı (X-User-Name Header) */}
            {editingUser ? (
              <form onSubmit={handleSaveUser} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={tempUser}
                  onChange={(e) => setTempUser(e.target.value)}
                  maxLength={40}
                  placeholder="Kullanıcı adı..."
                  className="px-2.5 py-1 rounded-lg text-xs bg-slate-100 dark:bg-slate-800 border border-indigo-400 focus:outline-none"
                  autoFocus
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-indigo-600 text-white"
                >
                  Kaydet
                </button>
              </form>
            ) : (
              <button
                onClick={() => {
                  setTempUser(userName);
                  setEditingUser(true);
                }}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 hover:bg-slate-200/70 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
                title="Audit kayıtlarında (CreatedBy / UpdatedBy / AcknowledgedBy) kullanılacak X-User-Name başlığını değiştirin"
              >
                <User className="w-3.5 h-3.5 text-indigo-500" />
                <span>Operatör:</span>
                <strong className="font-mono">{userName}</strong>
              </button>
            )}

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
          {activeTab === 'dashboard' && (
            <DashboardView
              onNavigate={setActiveTab}
              onAlertsChanged={checkSystemStatus}
            />
          )}
          {activeTab === 'products' && <ProductsView />}
          {activeTab === 'categories' && <CategoriesView />}
          {activeTab === 'warehouses' && <WarehousesView />}
          {activeTab === 'documents' && (
            <StockDocumentsView onStockChanged={checkSystemStatus} />
          )}
          {activeTab === 'balances' && <StockBalancesView />}
          {activeTab === 'movements' && <StockMovementsView />}
          {activeTab === 'alerts' && (
            <StockAlertsView onAlertsChanged={checkSystemStatus} />
          )}
        </main>
      </div>
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ToastProvider>
      <ErpShell />
    </ToastProvider>
  );
};

export default App;
