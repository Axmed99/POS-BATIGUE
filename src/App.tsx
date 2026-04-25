/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState, useRef } from 'react';
import { 
  Package, ShoppingCart, LayoutDashboard, Plus, 
  Loader2, LogIn, LogOut, History, X, CheckCircle,
  Search, Filter, Printer, TrendingUp, AlertTriangle,
  Upload, Save, Layout as LayoutIcon, Camera, Trash2, ChevronRight, User, Settings,
  Briefcase, Tag, Globe, Sparkles, Minus, Pencil, Menu, Download
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, 
  Tooltip, ResponsiveContainer, BarChart, Bar, Cell,
  AreaChart, Area
} from 'recharts';

interface Product {
  id: number;
  name: string;
  price: number;
  stock: number;
  category_id: number;
  category_name: string;
  sizes: string[];
  color: string;
  image_url?: string;
  sku?: string;
  barcode?: string;
}

interface CartItem extends Product {
  quantity: number;
}

interface Sale {
  id: number;
  total_amount: number;
  timestamp: string;
  cashier_name: string;
  items: { product_name: string, quantity: number, unit_price: number }[];
}

export default function App() {
  const [view, setView] = useState<'dashboard' | 'inventory' | 'sales' | 'pos' | 'customers' | 'categories' | 'reports' | 'settings' | 'users' | 'daily-report'>('dashboard');
  const [inventory, setInventory] = useState<Product[]>([]);
  const [categories, setCategories] = useState<{id: number, name: string}[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [currentCustomer, setCurrentCustomer] = useState<any>(null);
  const [sales, setSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(true);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [user, setUser] = useState<{id: number, username: string, role: string} | null>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [activeReceipt, setActiveReceipt] = useState<Sale | null>(null);

  // System Settings
  const [taxRate, setTaxRate] = useState(15);
  const [businessName, setBusinessName] = useState('Boutique Elite');
  const [lowStockThreshold, setLowStockThreshold] = useState(5);
  
  // Auth State
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');

  // POS State
  const [cart, setCart] = useState<CartItem[]>([]);
  const [processingSale, setProcessingSale] = useState(false);

  useEffect(() => {
    if (user) {
      refreshData();
    }
  }, [user]);

  const refreshData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const headers = { 'x-user-role': user.role };
      const requests: any[] = [
        fetch('/api/inventory', { headers }),
        fetch('/api/sales', { headers }),
        fetch('/api/categories', { headers }),
        fetch('/api/customers', { headers })
      ];

      if (user.role === 'admin') {
        requests.push(fetch('/api/users', { headers }));
      }

      const results = await Promise.all(requests);
      
      const safeJson = async (res: Response) => {
        const ct = res.headers.get('content-type');
        if (res.ok && ct && ct.includes('application/json')) {
          return res.json();
        }
        return null;
      };

      const inventoryData = await safeJson(results[0]);
      const salesData = await safeJson(results[1]);
      const categoriesData = await safeJson(results[2]);
      const customersData = await safeJson(results[3]);

      if (inventoryData) setInventory(inventoryData);
      if (salesData) setSales(salesData);
      if (categoriesData) setCategories(categoriesData);
      if (customersData) setCustomers(customersData);
      
      if (user.role === 'admin' && results[4]) {
        const usersData = await safeJson(results[4]);
        if (usersData) setUsers(usersData);
      }
    } catch (err) {
      console.error('Fetch error', err);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      
      const contentType = res.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        throw new Error('Server returned non-JSON response');
      }

      const data = await res.json();
      if (res.ok) {
        setUser(data);
        if (data.role === 'admin') setView('dashboard');
        else setView('pos');
      } else {
        setAuthError(data.error);
      }
    } catch (err) {
      setAuthError('Server error');
    }
  };

  const addToCart = (product: Product) => {
    setCart(prev => {
      const existing = prev.find(item => item.id === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) return prev;
        return prev.map(item => item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...prev, { ...product, quantity: 1 }];
    });
  };

  const removeFromCart = (id: number) => {
    setCart(prev => prev.filter(item => item.id !== id));
  };

  const handleCartQuantity = (id: number, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.id === id) {
        const newQty = item.quantity + delta;
        if (newQty <= 0) return null;
        if (newQty > item.stock) return item;
        return { ...item, quantity: newQty };
      }
      return item;
    }).filter((item): item is CartItem => item !== null));
  };

  const handleCheckout = async () => {
    if (!user || cart.length === 0) return;
    setProcessingSale(true);
    try {
      const headers = { 
        'Content-Type': 'application/json',
        'x-user-role': user.role 
      };
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          user_id: user.id,
          customer_id: currentCustomer?.id || null,
          items: cart.map(item => ({
            product_id: item.id,
            quantity: item.quantity,
            unit_price: item.price
          }))
        })
      });
      
      const contentType = res.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        throw new Error('Server returned non-JSON response');
      }

      const data = await res.json();
      if (res.ok) {
        setCart([]);
        setCurrentCustomer(null);
        refreshData();
        
        // Construct a temporary recent sale for the receipt based on cart
        const receiptSale: Sale = {
          id: data.saleId,
          total_amount: data.total,
          timestamp: new Date().toISOString(),
          cashier_name: user.username,
          items: cart.map(it => ({
            product_name: it.name,
            quantity: it.quantity,
            unit_price: it.price
          }))
        };
        setActiveReceipt(receiptSale);
      } else {
        alert(`Error: ${data.error}`);
      }
    } catch (err) {
      alert('Checkout failed');
    } finally {
      setProcessingSale(false);
    }
  };

  const cartTotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg-deep p-4 font-sans relative overflow-hidden">
        {/* Glow effects */}
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-brand-purple/20 blur-[120px] rounded-full animate-float"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-brand-pink/10 blur-[120px] rounded-full"></div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-panel p-10 rounded-[48px] w-full max-w-md relative z-10 shadow-2xl"
        >
          <div className="flex items-center gap-4 mb-10 justify-center">
            <div className="w-14 h-14 bg-gradient-to-br from-brand-purple to-brand-pink rounded-2xl flex items-center justify-center text-white shadow-xl shadow-purple-500/20">
              <Package size={28} />
            </div>
            <div>
              <h1 className="font-serif font-bold text-3xl tracking-tight leading-none italic">Boutique POS</h1>
              <p className="text-[10px] uppercase tracking-[0.2em] font-bold text-slate-500 mt-1">Fashion Store Management</p>
            </div>
          </div>
          
          <form onSubmit={handleLogin} className="space-y-6">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2 ml-1">Identity</label>
              <input 
                type="text" value={username} onChange={e => setUsername(e.target.value)} required
                className="w-full px-5 py-4 bg-white/5 border border-white/10 rounded-2xl focus:ring-2 focus:ring-brand-purple outline-none transition-all placeholder:text-slate-600 text-white font-medium"
                placeholder="Username"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2 ml-1">Access Key</label>
              <input 
                type="password" value={password} onChange={e => setPassword(e.target.value)} required
                className="w-full px-5 py-4 bg-white/5 border border-white/10 rounded-2xl focus:ring-2 focus:ring-brand-purple outline-none transition-all placeholder:text-slate-600 text-white font-medium"
                placeholder="••••••••"
              />
            </div>
            {authError && <p className="text-red-400 text-xs font-bold text-center">{authError}</p>}
            <button 
              type="submit" 
              className="w-full gradient-btn font-bold py-5 rounded-2xl text-lg flex items-center justify-center gap-2 mt-4"
            >
              <LogIn size={20} /> Enter Boutique
            </button>
          </form>
          <p className="mt-8 text-center text-slate-500 text-xs font-medium uppercase tracking-widest">
            Demo: <span className="text-brand-purple">admin</span> • <span className="text-brand-purple">admin123</span>
          </p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="h-screen bg-bg-deep font-sans text-slate-200 flex overflow-hidden">
      {/* Background Decorative Elements */}
      <div className="fixed top-[-15%] left-[-5%] w-[40%] h-[40%] bg-brand-purple/5 blur-[150px] rounded-full pointer-events-none z-0 no-print"></div>
      <div className="fixed bottom-[-10%] right-[-10%] w-[30%] h-[30%] bg-brand-pink/5 blur-[150px] rounded-full pointer-events-none z-0 no-print"></div>

      {/* Sidebar navigation */}
      <aside 
        className={`fixed inset-y-0 left-0 w-[280px] glass-panel border-y-0 border-l-0 flex flex-col p-8 z-50 transition-transform duration-300 lg:relative lg:translate-x-0 lg:flex overflow-y-auto custom-scrollbar no-print ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="flex items-center justify-between mb-16 px-1">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-gradient-to-br from-brand-purple to-brand-pink rounded-xl flex items-center justify-center text-white shadow-lg">
              <Package size={24} />
            </div>
            <div>
              <h1 className="font-serif font-bold text-xl tracking-tight leading-none italic">Boutique <span className="gradient-text">POS</span></h1>
              <p className="text-[9px] uppercase tracking-widest font-bold text-slate-600 mt-1">Fashion Management</p>
            </div>
          </div>
          <button 
            onClick={() => setIsMobileMenuOpen(false)}
            className="lg:hidden p-2 text-slate-500 hover:text-white transition-colors"
          >
            <X size={20} />
          </button>
        </div>
        
        <nav className="flex flex-col gap-3">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-600 mb-2 ml-4">Main Navigation</p>
          {user.role === 'admin' && (
            <NavItem icon={<LayoutDashboard size={20} />} label="Dashboard" active={view === 'dashboard'} onClick={() => { setView('dashboard'); setIsMobileMenuOpen(false); }} />
          )}
          <NavItem icon={<ShoppingCart size={20} />} label="Point of Sale" active={view === 'pos'} onClick={() => { setView('pos'); setIsMobileMenuOpen(false); }} />
          {user.role === 'cashier' && (
            <NavItem icon={<History size={20} />} label="Daily Report" active={view === 'daily-report'} onClick={() => { setView('daily-report'); setIsMobileMenuOpen(false); }} />
          )}
          {user.role === 'admin' && (
            <>
              <NavItem icon={<Package size={20} />} label="Inventory" active={view === 'inventory'} onClick={() => { setView('inventory'); setIsMobileMenuOpen(false); }} />
              <NavItem icon={<History size={20} />} label="Sales History" active={view === 'sales'} onClick={() => { setView('sales'); setIsMobileMenuOpen(false); }} />
              <NavItem icon={<Briefcase size={20} />} label="Client Registry" active={view === 'customers'} onClick={() => { setView('customers'); setIsMobileMenuOpen(false); }} />
              <NavItem icon={<User size={20} />} label="Employees" active={view === 'users'} onClick={() => { setView('users'); setIsMobileMenuOpen(false); }} />
              <NavItem icon={<Tag size={20} />} label="Collections" active={view === 'categories'} onClick={() => { setView('categories'); setIsMobileMenuOpen(false); }} />
              <NavItem icon={<TrendingUp size={20} />} label="Reports" active={view === 'reports'} onClick={() => { setView('reports'); setIsMobileMenuOpen(false); }} />
              <NavItem icon={<Settings size={20} />} label="Settings" active={view === 'settings'} onClick={() => { setView('settings'); setIsMobileMenuOpen(false); }} />
            </>
          )}
        </nav>

        <div className="mt-auto pt-8 border-t border-white/5 space-y-6">
          <motion.div 
            whileHover={{ scale: 1.02 }}
            className="p-5 glass-panel rounded-3xl border-white/5 flex items-center gap-4 cursor-pointer"
          >
            <div className="w-10 h-10 rounded-full bg-slate-800 border-2 border-brand-purple/30 overflow-hidden flex-shrink-0">
               <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${user.username}`} alt="Avatar" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-sm truncate text-white">{user.username}</p>
              <p className="text-[10px] font-bold text-brand-purple uppercase tracking-tight">{user.role}</p>
            </div>
            <ChevronRight size={16} className="text-slate-600" />
          </motion.div>

          <button 
            onClick={() => setUser(null)}
            className="flex items-center gap-3 px-5 py-4 rounded-2xl transition-all font-bold text-sm text-slate-400 hover:text-white hover:bg-white/5 w-full group"
          >
            <LogOut size={20} className="group-hover:rotate-12 transition-transform" />
            <span>Logout Account</span>
          </button>
        </div>
      </aside>

      {/* Mobile Overlay */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden"
          />
        )}
      </AnimatePresence>


      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 relative h-screen">
        {/* Mobile Header */}
        <header className="lg:hidden flex items-center justify-between p-6 glass-panel border-x-0 border-t-0 z-30 no-print">
          <button 
            onClick={() => setIsMobileMenuOpen(true)}
            className="p-3 glass-panel border-white/10 rounded-xl text-white"
          >
            <Menu size={20} />
          </button>
          <div className="flex items-center gap-3">
             <div className="w-8 h-8 bg-gradient-to-br from-brand-purple to-brand-pink rounded-lg flex items-center justify-center text-white text-xs">
                <Package size={16} />
             </div>
             <p className="font-serif font-bold italic text-white tracking-tight">Boutique</p>
          </div>
          <div className="w-10 h-10 rounded-full bg-slate-800 border border-white/10 overflow-hidden">
             <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${user.username}`} alt="Avatar" />
          </div>
        </header>

        <main className="flex-1 h-full overflow-y-auto custom-scrollbar relative z-10 scroll-smooth no-print-content">
          <div className="p-6 lg:p-10 max-w-[1600px] mx-auto w-full">
          <AnimatePresence mode="wait">
            {activeReceipt && (
              <ReceiptModal sale={activeReceipt} businessName={businessName} onClose={() => setActiveReceipt(null)} />
            )}
          </AnimatePresence>

          <AnimatePresence mode="wait">
            {view === 'pos' ? (
              <POSView 
                key="pos" 
                user={user}
                inventory={inventory} 
                categories={categories}
                customers={customers}
                currentCustomer={currentCustomer}
                setCurrentCustomer={setCurrentCustomer}
                cart={cart} 
                addToCart={addToCart} 
                removeFromCart={removeFromCart} 
                handleCheckout={handleCheckout}
                processing={processingSale}
                total={cartTotal}
                handleCartQuantity={(id: number, delta: number) => {
                  setCart(prev => {
                    const item = prev.find(it => it.id === id);
                    if (!item) return prev;
                    const newQty = item.quantity + delta;
                    if (newQty <= 0) return prev.filter(it => it.id !== id);
                    return prev.map(it => it.id === id ? { ...it, quantity: newQty } : it);
                  });
                }}
              />
            ) : view === 'inventory' ? (
              <InventoryView key="inv" inventory={inventory} categories={categories} loading={loading} refresh={refreshData} user={user} lowStockThreshold={lowStockThreshold} />
            ) : view === 'sales' ? (
              <SalesView key="sales" sales={sales} loading={loading} user={user} onPrint={(s: Sale) => setActiveReceipt(s)} />
            ) : view === 'customers' ? (
              <CustomersView key="customers" customers={customers} refresh={refreshData} user={user} />
            ) : view === 'categories' ? (
              <CategoriesView key="categories" categories={categories} refresh={refreshData} user={user} />
            ) : view === 'users' ? (
              <UsersView key="users" users={users} refresh={refreshData} user={user} />
            ) : view === 'reports' ? (
              <ReportsView key="reports" sales={sales} inventory={inventory} categories={categories} />
            ) : view === 'daily-report' ? (
              <CashierDailyReportView key="daily-report" sales={sales} user={user} onPrint={(s: Sale) => setActiveReceipt(s)} />
            ) : view === 'settings' ? (
              <SettingsView 
                key="settings" 
                taxRate={taxRate} 
                setTaxRate={setTaxRate} 
                businessName={businessName}
                setBusinessName={setBusinessName}
                lowStockThreshold={lowStockThreshold}
                setLowStockThreshold={setLowStockThreshold}
              />
            ) : (
              <DashboardView key="dash" inventory={inventory} sales={sales} />
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  </div>
);
}

function NavItem({ icon, label, active, onClick }: { icon: any, label: string, active: boolean, onClick: () => void }) {
  return (
    <button onClick={onClick} className={`flex items-center gap-3 px-5 py-4 rounded-2xl transition-all font-bold text-sm w-full text-left group relative ${
      active 
        ? 'glass-panel bg-brand-purple/20 text-white border-white/10' 
        : 'text-slate-500 hover:text-white hover:bg-white/5'
    }`}>
      {active && (
        <motion.div 
          layoutId="nav-pill"
          className="absolute inset-0 bg-gradient-to-r from-brand-purple/20 to-transparent rounded-2xl"
        />
      )}
      <div className={`${active ? 'text-brand-purple' : 'text-slate-500 group-hover:text-white'} transition-colors relative z-10`}>
        {icon}
      </div>
      <span className="relative z-10">{label}</span>
      {active && <div className="ml-auto w-1 h-4 bg-brand-purple rounded-full relative z-10" />}
    </button>
  );
}

function ReceiptModal({ sale, businessName, onClose }: { sale: Sale, businessName: string, onClose: () => void }) {
  const receiptRef = useRef<HTMLDivElement>(null);
  const [isExporting, setIsExporting] = useState(false);

  const downloadPDF = async () => {
    if (!receiptRef.current) return;
    setIsExporting(true);
    try {
      const element = receiptRef.current;
      
      // Use html2canvas with a specific configuration to handle modern CSS
      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#09090b',
        logging: false,
        onclone: (clonedDoc) => {
          // Patch all style tags to replace oklch with a safe fallback
          // html2canvas 1.4.1 crashes when it encounter oklch in any CSS rule
          const styles = clonedDoc.querySelectorAll('style');
          styles.forEach(s => {
            if (s.textContent && s.textContent.includes('oklch')) {
              s.textContent = s.textContent.replace(/oklch\([^)]+\)/g, 'rgba(128,128,128,0.5)');
            }
          });

          // Find all elements in the clone and force standard colors for inline styles too
          const elements = clonedDoc.getElementsByTagName('*');
          for (let i = 0; i < elements.length; i++) {
            const el = elements[i] as HTMLElement;
            if (el.style) {
              if (el.style.color && el.style.color.includes('oklch')) el.style.color = '#ffffff';
              if (el.style.backgroundColor && el.style.backgroundColor.includes('oklch')) el.style.backgroundColor = 'transparent';
              if (el.style.borderColor && el.style.borderColor.includes('oklch')) el.style.borderColor = '#27272a';
            }
          }
        }
      });
      
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'p',
        unit: 'mm',
        format: [canvas.width * 0.13, canvas.height * 0.13] // Adjusted scale for mm
      });
      
      pdf.addImage(imgData, 'PNG', 0, 0, pdf.internal.pageSize.getWidth(), pdf.internal.pageSize.getHeight());
      pdf.save(`receipt-${sale.id}.pdf`);
    } catch (err) {
      console.error('PDF export failed', err);
      alert('PDF generation failed. This standard tool has trouble with some modern CSS features. Please use the Print button instead.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-bg-deep/80 backdrop-blur-md z-[100] flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9 }}
        className="glass-panel rounded-[40px] w-full max-w-md overflow-y-auto max-h-[90vh] custom-scrollbar shadow-2xl relative"
      >
        <div className="p-10 text-center flex flex-col items-center">
          <div className="w-20 h-20 bg-purple-500/20 text-purple-500 rounded-full flex items-center justify-center mb-6 shadow-xl">
            <CheckCircle size={40} strokeWidth={2.5} />
          </div>
          <h3 className="text-3xl font-serif font-bold italic mb-2 text-center w-full" style={{ color: '#ffffff' }}>Sale Finalized</h3>
          <p className="text-sm font-medium mb-8 uppercase tracking-widest text-center w-full" style={{ color: '#71717a' }}>Transaction Successfully Synced</p>
          
          <div ref={receiptRef} style={{ backgroundColor: '#09090b', border: '1px solid #27272a' }} className="w-full px-8 py-10 rounded-[32px] text-left font-mono text-sm relative overflow-hidden">
            <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full px-10">
               <div style={{ borderTop: '2px dashed #27272a' }} className="h-4"></div>
            </div>
            
            <p className="text-center font-serif text-xl font-bold mb-8 italic underline underline-offset-8" style={{ color: '#ffffff', textDecorationColor: 'rgba(168, 85, 247, 0.3)' }}>{businessName}</p>
            
            <div className="space-y-4 mb-8">
              <div style={{ borderBottom: '1px solid #18181b' }} className="flex justify-between pb-2 text-[11px]">
                <span className="uppercase tracking-tighter" style={{ color: '#71717a' }}>Order Hash</span>
                <span className="font-black" style={{ color: '#a855f7' }}>#{sale.id.toString().padStart(6, '0')}</span>
              </div>
              <div style={{ borderBottom: '1px solid #18181b' }} className="flex justify-between pb-2 text-[11px]">
                <span className="uppercase tracking-tighter" style={{ color: '#71717a' }}>Timestamp</span>
                <span className="font-bold" style={{ color: '#ffffff' }}>{new Date(sale.timestamp).toLocaleString()}</span>
              </div>
            </div>
            
            <div className="space-y-3 mb-10">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] mb-4" style={{ color: '#52525b' }}>Itemized Registry</p>
              {sale.items.map((it, idx) => (
                <div key={idx} className="flex justify-between text-xs items-center gap-4">
                  <span className="font-medium truncate flex-1" style={{ color: '#ffffff' }}>{it.product_name}</span>
                  <div className="flex items-center gap-4 text-right">
                    <span style={{ color: '#71717a' }}>×{it.quantity}</span>
                    <span className="font-bold" style={{ color: '#a855f7' }}>${(it.unit_price * it.quantity).toFixed(2)}</span>
                  </div>
                </div>
              ))}
            </div>
            
            <div style={{ borderTop: '1px solid #27272a' }} className="flex justify-between text-xl font-bold pt-6 font-serif">
              <span className="italic" style={{ color: '#ffffff' }}>Grand Total</span>
              <span className="font-black" style={{ color: '#a855f7' }}>${sale.total_amount.toFixed(2)}</span>
            </div>

            {/* Decorative bottom line for PDF */}
            <div className="mt-8 text-center pt-4" style={{ borderTop: '1px solid #18181b' }}>
               <p className="text-[8px] uppercase tracking-[0.3em]" style={{ color: '#52525b' }}>Thank you for shopping at {businessName}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 w-full mt-10">
            <button 
              onClick={() => window.print()}
              className="glass-panel border-white/10 hover:bg-white/5 text-slate-300 px-4 py-4 rounded-2xl transition-all font-black uppercase text-[10px] tracking-widest flex items-center justify-center gap-2"
            >
              <Printer size={16} /> Print
            </button>
            <button 
              onClick={downloadPDF}
              disabled={isExporting}
              className="glass-panel border-white/10 hover:bg-white/5 text-slate-300 px-4 py-4 rounded-2xl transition-all font-black uppercase text-[10px] tracking-widest flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isExporting ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} 
              PDF
            </button>
            <button 
              onClick={onClose}
              className="col-span-2 gradient-btn px-6 py-5 rounded-2xl transition-all font-black uppercase text-[10px] tracking-widest shadow-xl shadow-purple-500/20"
            >
              Continue POS
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}


function POSView({ inventory, categories, cart, addToCart, removeFromCart, handleCheckout, processing, total, handleCartQuantity, customers, currentCustomer, setCurrentCustomer }: any) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState(0);
  const [showCustomerSearch, setShowCustomerSearch] = useState(false);
  const [custQuery, setCustQuery] = useState('');

  const filteredCustomers = customers.filter((c: any) => 
    c.name.toLowerCase().includes(custQuery.toLowerCase()) || 
    (c.phone && c.phone.includes(custQuery))
  );

  const filtered = inventory.filter((item: any) => {
    const matchesSearch = item.name.toLowerCase().includes(search.toLowerCase());
    const matchesCat = category === 0 || item.category_id === category;
    return matchesSearch && matchesCat;
  });

  const getCategoryIcon = (name: string) => {
    const lower = name.toLowerCase();
    if (lower.includes('dress')) return <Tag size={16} />;
    if (lower.includes('outer')) return <Briefcase size={16} />;
    if (lower.includes('shoe')) return <Globe size={16} />;
    if (lower.includes('access')) return <Sparkles size={16} />;
    return <Package size={16} />;
  };

  return (
    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="flex flex-col lg:flex-row gap-10 min-h-0 lg:h-full overflow-hidden">
      <div className="flex-1 flex flex-col min-h-0">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-10 gap-6">
          <div className="flex items-center gap-3">
            <h2 className="text-3xl lg:text-4xl font-serif font-bold text-white italic">Select Products</h2>
            <Sparkles className="text-brand-purple animate-pulse" size={24} />
          </div>
          <div className="flex items-center gap-4 w-full md:w-auto">
            <div className="relative group flex-1 md:flex-initial">
               <Search size={18} className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-brand-purple transition-colors" />
               <input 
                type="text" 
                placeholder="Product name, category, SKU..." 
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="bg-white/5 border border-white/10 rounded-2xl pl-14 pr-8 py-4 text-sm outline-none w-full md:w-[320px] lg:w-[400px] focus:ring-2 focus:ring-brand-purple/50 bg-blur-md transition-all shadow-xl" 
              />
            </div>
            <button className="glass-panel p-4 rounded-2xl hover:bg-white/10 text-slate-400 transition-colors">
              <Filter size={20} />
            </button>
          </div>
        </div>

        <div className="flex gap-3 mb-10 overflow-x-auto pb-4 custom-scrollbar">
          <button 
            onClick={() => setCategory(0)}
            className={`flex items-center gap-2 px-8 py-3.5 rounded-2xl text-xs font-black uppercase tracking-widest transition-all border whitespace-nowrap ${category === 0 ? 'bg-brand-purple text-white border-brand-purple shadow-lg shadow-purple-500/20' : 'glass-panel border-white/10 text-slate-500 hover:text-white hover:border-white/20'}`}
          >
            <LayoutIcon size={16} /> All Items
          </button>
          {categories.map((cat: any) => (
            <button 
              key={cat.id}
              onClick={() => setCategory(cat.id)}
              className={`flex items-center gap-2 px-8 py-3.5 rounded-2xl text-xs font-black uppercase tracking-widest transition-all border whitespace-nowrap ${category === cat.id ? 'bg-brand-purple text-white border-brand-purple shadow-lg shadow-purple-500/20' : 'glass-panel border-white/10 text-slate-500 hover:text-white hover:border-white/20'}`}
            >
              {getCategoryIcon(cat.name)} {cat.name}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto pr-4 custom-scrollbar grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8 pb-10">
          {filtered.length === 0 ? (
            <div className="col-span-full h-80 flex flex-col items-center justify-center text-slate-600 bg-white/5 border border-white/5 rounded-[48px] border-dashed">
               <Package size={64} className="mb-6 opacity-30" />
               <p className="font-serif italic text-xl">The collection is currently empty</p>
            </div>
          ) : filtered.map((item: any) => (
            <motion.div 
               key={item.id}
               whileHover={{ y: -8 }}
               className="group"
            >
              <div 
                className="glass-panel p-5 rounded-[40px] border-white/10 hover:border-brand-purple/30 transition-all flex flex-col h-full overflow-hidden relative shadow-2xl"
              >
                <div className="aspect-[4/5] rounded-[32px] overflow-hidden mb-6 bg-slate-900 shadow-inner relative group-hover:shadow-[0_20px_50px_rgba(139,92,246,0.2)] transition-all">
                  <img 
                    src={item.image_url || `https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&q=80&w=800`} 
                    alt={item.name} 
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" 
                  />
                  <div className="absolute top-4 left-4">
                    <span className="text-[9px] font-black uppercase tracking-widest text-white bg-brand-purple px-3 py-1.5 rounded-full shadow-lg backdrop-blur-md">
                      {item.category_name}
                    </span>
                  </div>
                  {item.stock < 5 && item.stock > 0 && (
                    <div className="absolute top-4 right-4 bg-brand-pink/20 backdrop-blur-md text-brand-pink p-2 rounded-full border border-brand-pink/30">
                      <AlertTriangle size={14} />
                    </div>
                  )}
                </div>
                
                <h3 className="font-bold text-lg text-white mb-2 leading-tight px-1 group-hover:text-brand-purple transition-colors truncate">{item.name}</h3>
                
                <div className="flex items-end justify-between px-1 mt-auto gap-4">
                  <div className="space-y-1">
                    <p className="text-xl font-black text-white italic">${item.price.toFixed(2)}</p>
                    <p className={`text-[10px] font-black uppercase tracking-widest ${item.stock > 10 ? 'text-slate-600' : 'text-brand-pink'}`}>
                      {item.stock > 0 ? `${item.stock} in Stock` : 'Out of Stock'}
                    </p>
                  </div>
                  
                  <button 
                    disabled={item.stock <= 0}
                    onClick={() => addToCart(item)}
                    className="w-12 h-12 rounded-2xl bg-brand-purple hover:bg-brand-purple/80 disabled:opacity-30 flex items-center justify-center text-white shadow-lg shadow-purple-500/20 transition-all active:scale-90"
                  >
                    <Plus size={24} />
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      <div className="w-full lg:w-[420px] h-auto lg:h-[calc(100vh-80px)] glass-panel rounded-[48px] border-white/10 flex flex-col overflow-hidden relative shadow-2xl lg:sticky lg:top-0">
        <div className="p-10 border-b border-white/5 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-brand-purple/20 rounded-2xl text-brand-purple">
              <ShoppingCart size={24} />
            </div>
            <h3 className="font-serif font-bold text-2xl text-white italic">Current Sale</h3>
          </div>
          <span className="bg-white/5 text-slate-400 text-[10px] font-black uppercase tracking-[0.2em] px-4 py-2 rounded-full border border-white/5">{cart.length} Items</span>
        </div>

        {/* Customer Selection */}
        <div className="px-10 py-6 border-b border-white/5 bg-white/5 relative">
          {!currentCustomer ? (
            <button 
              onClick={() => setShowCustomerSearch(!showCustomerSearch)}
              className="w-full flex items-center justify-between group"
            >
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-full border border-dashed border-white/20 flex items-center justify-center text-slate-600">
                  <User size={18} />
                </div>
                <div className="text-left">
                  <p className="text-white font-bold text-sm">Anonymous Guest</p>
                  <p className="text-[9px] font-black uppercase tracking-widest text-slate-500">Walk-in Client</p>
                </div>
              </div>
              <ChevronRight size={16} className={`text-slate-600 transition-transform ${showCustomerSearch ? 'rotate-90' : ''}`} />
            </button>
          ) : (
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-brand-purple/20 text-brand-purple flex items-center justify-center font-bold">
                  {currentCustomer.name.charAt(0)}
                </div>
                <div>
                  <p className="text-white font-bold text-sm">{currentCustomer.name}</p>
                  <p className="text-[9px] font-black uppercase tracking-widest text-brand-purple">{currentCustomer.tier} Member</p>
                </div>
              </div>
              <button 
                onClick={() => setCurrentCustomer(null)}
                className="p-2 hover:bg-white/5 rounded-lg text-slate-500 hover:text-brand-pink transition-all"
              >
                <X size={16} />
              </button>
            </div>
          )}

          <AnimatePresence>
            {showCustomerSearch && (
              <motion.div 
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="absolute left-0 top-full w-full bg-slate-900 border-x border-b border-white/10 z-50 shadow-2xl p-6"
              >
                <div className="relative mb-4">
                   <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                   <input 
                    type="text" 
                    placeholder="Search clients..." 
                    autoFocus
                    value={custQuery}
                    onChange={e => setCustQuery(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-xl pl-10 pr-4 py-2 text-xs outline-none focus:border-brand-purple transition-all"
                  />
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1 custom-scrollbar">
                  {filteredCustomers.length === 0 ? (
                    <p className="text-center py-4 text-slate-600 text-[10px] uppercase font-bold italic">No matches found</p>
                  ) : filteredCustomers.map((c: any) => (
                    <button 
                      key={c.id}
                      onClick={() => {
                        setCurrentCustomer(c);
                        setShowCustomerSearch(false);
                        setCustQuery('');
                      }}
                      className="w-full text-left p-3 hover:bg-white/5 rounded-xl transition-all flex justify-between items-center group"
                    >
                      <div>
                        <p className="text-xs font-bold text-white group-hover:text-brand-purple">{c.name}</p>
                        <p className="text-[9px] text-slate-500">{c.phone || c.email || 'No contact info'}</p>
                      </div>
                      <span className="text-[8px] font-black uppercase tracking-tighter text-slate-700 bg-white/5 px-2 py-1 rounded-md">{c.tier}</span>
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        
        <div className="flex-1 overflow-y-auto p-10 custom-scrollbar space-y-8">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-600 opacity-40">
              <div className="w-24 h-24 rounded-full border-4 border-dashed border-white/5 flex items-center justify-center mb-6">
                <ShoppingCart size={40} />
              </div>
              <p className="font-serif italic text-lg text-center">Your shopping bag is currently empty</p>
            </div>
          ) : (
            cart.map((item: any) => (
              <motion.div 
                layout 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                key={item.id} 
                className="flex gap-5 group items-center"
              >
                <div className="w-16 h-20 rounded-2xl overflow-hidden bg-slate-900 flex-shrink-0 border border-white/5">
                   <img src={item.image_url || 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&q=80&w=800'} alt="" className="w-full h-full object-cover" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-white truncate text-base mb-1">{item.name}</p>
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{item.color} / Default</p>
                  <p className="text-brand-purple font-black mt-1">${item.price.toFixed(2)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center glass-panel rounded-xl overflow-hidden shadow-inner border-white/5">
                    <button 
                      onClick={() => handleCartQuantity(item.id, -1)}
                      className="p-2 hover:bg-white/5 text-slate-400 transition-colors"
                    >
                      <Minus size={14} />
                    </button>
                    <span className="w-8 text-center text-sm font-black text-white">{item.quantity}</span>
                    <button 
                      onClick={() => handleCartQuantity(item.id, 1)}
                      className="p-2 hover:bg-white/5 text-slate-400 transition-colors"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                  <button 
                    onClick={() => removeFromCart(item.id)} 
                    className="p-2 text-slate-700 hover:text-brand-pink transition-colors"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </motion.div>
            ))
          )}
        </div>

        <div className="p-10 bg-white/[0.02] border-t border-white/5 space-y-6">
          <div className="space-y-4">
            <div className="flex justify-between items-center text-sm">
              <span className="text-slate-500 font-bold uppercase tracking-widest">Subtotal</span>
              <span className="font-bold text-white">${total.toFixed(2)}</span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-slate-500 font-bold uppercase tracking-widest">Discount</span>
              <span className="font-bold text-brand-pink">-$0.00</span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-slate-500 font-bold uppercase tracking-widest">Tax (0%)</span>
              <span className="font-bold text-white">$0.00</span>
            </div>
          </div>
          
          <div className="pt-6 border-t border-white/5 flex justify-between items-end mb-4">
            <span className="text-slate-400 font-serif italic text-lg leading-none">Total</span>
            <span className="text-4xl font-black gradient-text leading-none">${total.toFixed(2)}</span>
          </div>

          <button 
            onClick={handleCheckout}
            disabled={processing || cart.length === 0}
            className="w-full gradient-btn font-black py-6 rounded-[32px] shadow-2xl flex items-center justify-center gap-4 text-lg overflow-hidden group relative"
          >
            {processing ? (
              <Loader2 className="animate-spin" />
            ) : (
              <>
                <Briefcase size={22} className="group-hover:rotate-12 transition-transform" /> 
                <span className="relative z-10">Process Purchase</span>
                <div className="absolute inset-0 bg-white/20 translate-y-full group-hover:translate-y-0 transition-transform duration-500" />
              </>
            )}
          </button>
        </div>
      </div>
    </motion.div>
  );
}


function InventoryView({ inventory, categories, loading, refresh, user, lowStockThreshold }: any) {
  const isAdmin = user?.role === 'admin';
  const [isAdding, setIsAdding] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState(0);
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const SIZE_OPTIONS = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'OS'];
  
  const [newProduct, setNewProduct] = useState({
    name: '', price: 0.00, stock: 0, category_id: 1, color: 'Black', 
    sizeFrom: 'S', sizeTo: 'XL', sizes: [] as string[], sku: '', barcode: '', image_url: ''
  });
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setImageFile(file);
      const reader = new FileReader();
      reader.onloadend = () => setImagePreview(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const uploadImage = async (): Promise<string | null> => {
    if (!imageFile) return null;
    setIsUploading(true);
    const formData = new FormData();
    formData.append('image', imageFile);

    try {
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'x-user-role': user.role },
        body: formData
      });
      
      if (!res.ok) {
        let errorMsg = 'Upload failed';
        try {
          const errorData = await res.json();
          errorMsg = errorData.error || errorMsg;
        } catch (e) {
          const text = await res.text();
          errorMsg = `Server error (${res.status}): ${text.slice(0, 50)}...`;
        }
        throw new Error(errorMsg);
      }

      const data = await res.json();
      return data.url;
    } catch (err: any) {
      console.error('Upload failed', err);
      alert(err.message || 'Upload failed');
      return null;
    } finally {
      setIsUploading(false);
    }
  };

  const getSizesInRange = (from: string, to: string) => {
    if (from === 'OS' || to === 'OS') return ['OS'];
    const fromIdx = SIZE_OPTIONS.indexOf(from);
    const toIdx = SIZE_OPTIONS.indexOf(to);
    if (fromIdx === -1 || toIdx === -1) return [from];
    const start = Math.min(fromIdx, toIdx);
    const end = Math.max(fromIdx, toIdx);
    return SIZE_OPTIONS.slice(start, end + 1);
  };

  const filtered = inventory.filter((item: any) => {
    const matchesSearch = (item.name || '').toLowerCase().includes(search.toLowerCase()) || (item.sku || '').toLowerCase().includes(search.toLowerCase());
    const matchesCat = category === 0 || item.category_id === category;
    const matchesStock = !lowStockOnly || item.stock < lowStockThreshold;
    return matchesSearch && matchesCat && matchesStock;
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Final verification of numeric values
    const priceVal = isNaN(newProduct.price) ? 0 : newProduct.price;
    const stockVal = isNaN(newProduct.stock) ? 0 : newProduct.stock;
    
    setIsSaving(true);
    try {
      const uploadedUrl = await uploadImage();
      const sizes = getSizesInRange(newProduct.sizeFrom, newProduct.sizeTo);
      
      const method = editingItem ? 'PUT' : 'POST';
      const url = editingItem ? `/api/inventory/${editingItem.id}` : '/api/inventory';

      const res = await fetch(url, {
        method,
        headers: { 
          'Content-Type': 'application/json',
          'x-user-role': user.role
        },
        body: JSON.stringify({ 
          ...newProduct, 
          price: priceVal,
          stock: stockVal,
          sizes,
          image_url: uploadedUrl || newProduct.image_url 
        })
      });
      
      if (res.ok) {
        setIsAdding(false);
        setEditingItem(null);
        setNewProduct({ name: '', price: 0.00, stock: 0, category_id: 1, color: 'Black', sizeFrom: 'S', sizeTo: 'XL', sizes: [], sku: '', barcode: '', image_url: '' });
        setImageFile(null);
        setImagePreview(null);
        await refresh();
      } else {
        let errData: any = { error: 'Server error' };
        try {
          errData = await res.json();
        } catch (e) {
          const text = await res.text();
          errData.error = `Error (${res.status}): ${text.slice(0, 50)}...`;
        }
        alert(`Failed: ${errData.error}`);
      }
    } catch (err) {
      alert(`Failed to ${editingItem ? 'update' : 'add'} product. Please check connection.`);
      console.error(err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleEditClick = (item: any) => {
    setEditingItem(item);
    setNewProduct({
      name: item.name,
      price: item.price,
      stock: item.stock,
      category_id: item.category_id,
      color: item.color || 'Black',
      sizeFrom: item.sizes && item.sizes.length > 0 ? item.sizes[0] : 'S',
      sizeTo: item.sizes && item.sizes.length > 0 ? item.sizes[item.sizes.length - 1] : 'XL',
      sizes: item.sizes || [],
      sku: item.sku || '',
      barcode: item.barcode || '',
      image_url: item.image_url || ''
    });
    setImagePreview(item.image_url || null);
    setIsAdding(true);
  };

  const handleDelete = async (id: number) => {
    if (!isAdmin) return alert('Unauthorized: Admin access required');
    if (!confirm('Are you sure you want to delete this product?')) return;
    try {
      const res = await fetch(`/api/inventory/${id}`, { 
        method: 'DELETE',
        headers: { 'x-user-role': user.role }
      });
      if (res.ok) refresh();
      else {
        let data: any = { error: 'Unknown error' };
        try {
          data = await res.json();
        } catch (e) {
          const text = await res.text();
          data.error = `Error (${res.status}): ${text.slice(0, 50)}...`;
        }
        alert(`Delete failed: ${data.error}`);
      }
    } catch (err) {
      alert('Delete failed: Connection error');
    }
  };

  return (
    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-end mb-16 gap-10">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <h2 className="text-4xl lg:text-5xl font-bold font-serif italic tracking-tight text-white">Stock Inventory</h2>
              <Sparkles className="text-brand-purple" size={28} />
            </div>
            <p className="text-slate-500 text-sm font-medium uppercase tracking-[0.3em]">Master Catalog Management</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-6 w-full lg:w-auto">
             <div className="relative group flex-1">
              <Search size={18} className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-brand-purple" />
              <input 
                type="text" 
                placeholder="Product, SKU, or Barcode..." 
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="bg-white/5 border border-white/10 rounded-2xl pl-14 pr-8 py-4 text-sm outline-none w-full sm:w-[300px] lg:w-[350px] focus:ring-2 focus:ring-brand-purple/50 bg-blur-md transition-all shadow-xl text-white" 
              />
            </div>
            {isAdmin && (
              <button 
                onClick={() => {
                  setEditingItem(null);
                  setNewProduct({ name: '', price: 0.00, stock: 0, category_id: 1, color: 'Black', sizeFrom: 'S', sizeTo: 'XL', sizes: [], sku: '', barcode: '', image_url: '' });
                  setImagePreview(null);
                  setImageFile(null);
                  setIsAdding(true);
                }}
                className="gradient-btn px-8 py-4 rounded-2xl font-black uppercase text-xs tracking-widest flex items-center gap-3 justify-center"
              >
                <Plus size={20} /> Register Product
              </button>
            )}
          </div>
        </header>

        <div className="flex items-center gap-4 mb-10 overflow-x-auto pb-4 custom-scrollbar lg:flex-wrap">
          <Filter size={18} className="text-slate-600 mr-2 flex-shrink-0" />
          <button 
            onClick={() => setCategory(0)}
            className={`px-8 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all border whitespace-nowrap ${category === 0 ? 'bg-white text-bg-deep border-white shadow-xl' : 'glass-panel border-white/10 text-slate-500 hover:text-white hover:border-white/20'}`}
          >
            All Items
          </button>
          {categories.map((cat: any) => (
            <button 
              key={cat.id}
              onClick={() => setCategory(cat.id)}
              className={`px-8 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all border whitespace-nowrap ${category === cat.id ? 'bg-white text-bg-deep border-white shadow-xl' : 'glass-panel border-white/10 text-slate-500 hover:text-white hover:border-white/20'}`}
            >
              {cat.name}
            </button>
          ))}
          <div className="hidden lg:block h-6 w-px bg-white/10 mx-4"></div>
          <button 
            onClick={() => setLowStockOnly(!lowStockOnly)}
            className={`flex items-center gap-3 px-8 py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all border whitespace-nowrap ${lowStockOnly ? 'bg-brand-pink/20 border-brand-pink text-brand-pink shadow-lg shadow-pink-500/20' : 'glass-panel border-white/10 text-slate-500 hover:text-brand-pink hover:border-brand-pink/30'}`}
          >
            <AlertTriangle size={16} /> Relish Alerts
          </button>
        </div>

        <div className="glass-panel rounded-[48px] border-white/10 overflow-x-auto shadow-2xl relative custom-scrollbar">
          <table className="w-full text-left border-collapse min-w-[1000px]">
            <thead>
              <tr className="border-b border-white/10 bg-white/[0.02]">
                <th className="px-8 py-8 text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">Product Line</th>
                <th className="px-8 py-8 text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">Category</th>
                <th className="px-8 py-8 text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 text-center">In-Stock</th>
                <th className="px-8 py-8 text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">Valuation</th>
                <th className="px-8 py-8 text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filtered.map((item: any) => (
                <tr 
                  key={item.id} 
                  className="hover:bg-white/[0.03] transition-colors group cursor-pointer"
                  onClick={() => setSelectedItem(item)}
                >
                  <td className="px-8 py-6">
                    <div className="flex items-center gap-6">
                      <div className="w-16 h-20 rounded-2xl overflow-hidden bg-slate-900 border border-white/10 shadow-lg flex-shrink-0 relative">
                        <img 
                          src={item.image_url || 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&q=80&w=800'} 
                          alt="" 
                          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" 
                        />
                        {item.stock < lowStockThreshold && (
                          <div className="absolute top-2 right-2 w-4 h-4 bg-brand-pink rounded-full border-2 border-slate-900 shadow-lg animate-pulse" title="Low stock warning" />
                        )}
                      </div>
                      <div>
                        <p className="font-bold text-white text-lg group-hover:text-brand-purple transition-colors">{item.name}</p>
                        <p className="text-[10px] font-mono text-slate-600 mt-1 uppercase tracking-widest">{item.sku || 'No SKU'}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-8 py-6">
                    <span className="px-4 py-1.5 glass-panel rounded-full border-white/10 text-[9px] font-black uppercase tracking-widest text-slate-400">
                      {item.category_name}
                    </span>
                  </td>
                  <td className="px-8 py-6">
                    <div className="flex flex-col items-center gap-2">
                      <div className="w-24 bg-white/5 h-2 rounded-full overflow-hidden border border-white/5">
                         <div 
                           className={`h-full rounded-full ${item.stock < lowStockThreshold ? 'bg-brand-pink' : 'bg-brand-purple'}`} 
                           style={{ width: `${Math.min(100, (item.stock / (lowStockThreshold * 2)) * 100)}%` }}
                         />
                      </div>
                      <span className={`text-xs font-black italic ${item.stock < lowStockThreshold ? 'text-brand-pink' : 'text-slate-400'}`}>
                        {item.stock} Pieces
                      </span>
                    </div>
                  </td>
                  <td className="px-8 py-6 text-xl font-serif font-black text-white italic">
                    ${item.price.toFixed(2)}
                  </td>
                  <td className="px-8 py-6 text-right" onClick={(e) => e.stopPropagation()}>
                    {isAdmin && (
                      <div className="flex justify-end gap-3">
                        <button 
                          onClick={() => handleEditClick(item)}
                          className="p-4 glass-panel border-white/10 rounded-2xl text-slate-600 hover:text-brand-purple hover:border-brand-purple/30 transition-all active:scale-90"
                        >
                          <Pencil size={20} />
                        </button>
                        <button 
                          onClick={() => handleDelete(item.id)}
                          className="p-4 glass-panel border-white/10 rounded-2xl text-slate-600 hover:text-brand-pink hover:border-brand-pink/30 transition-all active:scale-90"
                        >
                          <Trash2 size={20} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <div className="p-32 text-center flex flex-col items-center">
               <Package size={64} className="text-slate-800 mb-6" />
               <p className="font-serif italic text-2xl text-slate-600">The vault is currently empty</p>
            </div>
          )}
        </div>

        {/* Product Details Modal */}
        <AnimatePresence>
          {selectedItem && (
            <div className="fixed inset-0 bg-bg-deep/80 backdrop-blur-md z-[60] flex items-center justify-center p-4">
              <motion.div 
                initial={{ scale: 0.9, opacity: 0 }} 
                animate={{ scale: 1, opacity: 1 }} 
                exit={{ scale: 0.9, opacity: 0 }}
                className="glass-panel p-8 md:p-12 rounded-[56px] border-white/10 shadow-2xl w-full max-w-4xl relative overflow-y-auto max-h-[90vh] custom-scrollbar"
              >
                <button 
                  onClick={() => setSelectedItem(null)} 
                  className="absolute top-8 right-8 p-3 glass-panel border-white/10 hover:text-brand-pink transition-colors rounded-2xl"
                >
                  <X size={20} />
                </button>

                <div className="flex flex-col md:flex-row gap-12">
                   {/* Product Visual */}
                   <div className="w-full md:w-1/2 aspect-[4/5] rounded-[40px] overflow-hidden bg-slate-900 border border-white/10 shadow-2xl relative group">
                      <img 
                        src={selectedItem.image_url || 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&q=80&w=800'} 
                        className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" 
                        alt="" 
                      />
                      <div className="absolute top-6 left-6 flex flex-col gap-3">
                         <div className="px-6 py-2 bg-black/40 backdrop-blur-xl border border-white/20 rounded-full text-[10px] font-black uppercase tracking-widest text-white">
                            {selectedItem.category_name}
                         </div>
                         {selectedItem.stock < lowStockThreshold && (
                            <div className="px-6 py-2 bg-brand-pink/20 backdrop-blur-xl border border-brand-pink/30 rounded-full text-[10px] font-black uppercase tracking-widest text-brand-pink flex items-center gap-2">
                               <AlertTriangle size={12} /> Low Stock Alert
                            </div>
                         )}
                      </div>
                   </div>

                   {/* Information Grid */}
                   <div className="flex-1 flex flex-col justify-center">
                      <div className="mb-10">
                        <p className="text-[10px] text-brand-purple font-black uppercase tracking-[0.4em] mb-4">Original Designer Piece</p>
                        <h3 className="text-4xl md:text-5xl font-serif font-black italic text-white leading-tight mb-4">{selectedItem.name}</h3>
                        <div className="flex items-center gap-4">
                           <span className="text-3xl font-serif font-black italic text-white">${selectedItem.price.toFixed(2)}</span>
                           <div className="h-6 w-px bg-white/10 mx-2"></div>
                           <span className="text-slate-500 font-mono text-sm tracking-widest">{selectedItem.sku || 'SERIAL: UNASSIGNED'}</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-8 mb-12">
                         <div className="space-y-1">
                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-600">Available Stock</p>
                            <p className="text-2xl font-serif font-bold italic text-white">{selectedItem.stock} <span className="text-sm font-sans not-italic text-slate-500 uppercase tracking-widest ml-1">Units</span></p>
                         </div>
                         <div className="space-y-1">
                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-600">Inventory Status</p>
                            <p className={`text-sm font-black uppercase tracking-widest ${selectedItem.stock > 0 ? 'text-green-400' : 'text-red-400'}`}>
                               {selectedItem.stock > 0 ? 'In-Vault' : 'Sold Out'}
                            </p>
                         </div>
                         <div className="space-y-1">
                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-600">Signature Color</p>
                            <div className="flex items-center gap-2">
                               <div className="w-4 h-4 rounded-full border border-white/20 shadow-inner" style={{ backgroundColor: selectedItem.color || 'white' }}></div>
                               <p className="text-sm font-black uppercase tracking-widest text-white">{selectedItem.color || 'Standard'}</p>
                            </div>
                         </div>
                         <div className="space-y-1">
                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-600">Barcode ID</p>
                            <p className="text-sm font-mono text-slate-400 tracking-widest">{selectedItem.barcode || 'N/A'}</p>
                         </div>
                      </div>

                      {isAdmin && (
                        <div className="flex gap-4">
                           <button 
                             onClick={() => {
                               setSelectedItem(null);
                               handleEditClick(selectedItem);
                             }}
                             className="flex-1 py-5 bg-brand-purple text-white rounded-3xl font-black uppercase text-[10px] tracking-widest shadow-xl shadow-purple-500/30 hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-3"
                           >
                             <Pencil size={18} /> Modify Entry
                           </button>
                           <button 
                             onClick={() => {
                               if (confirm('Permanently remove this collection item?')) {
                                  handleDelete(selectedItem.id);
                                  setSelectedItem(null);
                               }
                             }}
                             className="w-20 py-5 bg-red-500/10 text-red-500 rounded-3xl font-black flex items-center justify-center hover:bg-red-500/20 active:scale-95 transition-all border border-red-500/20"
                           >
                             <Trash2 size={22} />
                           </button>
                        </div>
                      )}
                   </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {isAdding && (
          <div className="fixed inset-0 bg-bg-deep/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="glass-panel p-6 md:p-12 rounded-[48px] md:rounded-[64px] border-white/10 shadow-2xl w-full max-w-5xl relative overflow-y-auto max-h-[90vh] custom-scrollbar">
               {/* Close Button */}
              <button 
                onClick={() => {
                  setIsAdding(false);
                  setEditingItem(null);
                }} 
                className="absolute top-10 right-10 p-4 glass-panel border-white/10 hover:text-brand-pink transition-colors rounded-3xl"
              >
                <X size={24} />
              </button>

              <div className="flex items-center gap-6 mb-16">
                <div className="w-16 h-16 bg-gradient-to-br from-brand-purple to-brand-pink rounded-[24px] flex items-center justify-center text-white shadow-xl">
                  <Package size={32} />
                </div>
                <div>
                  <h3 className="text-4xl font-bold font-serif tracking-tight italic text-white leading-none">
                    {editingItem ? 'Edit Collection' : 'Add New Collection'}
                  </h3>
                  <p className="text-[10px] text-slate-500 font-bold uppercase tracking-[0.2em] mt-3">
                    {editingItem ? 'Updating Luxury Asset' : 'Curating Luxury Inventory'}
                  </p>
                </div>
              </div>
              
              <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-2 gap-16">
                <div className="space-y-12">
                  <div>
                    <label className="text-[10px] font-black text-slate-600 uppercase tracking-[0.2em] block mb-6 ml-2">Display Registry</label>
                    <div className="relative group">
                      <input 
                        type="file" 
                        accept="image/*" 
                        onChange={handleImageChange}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                      />
                      <div className={`aspect-square rounded-[48px] border-2 border-dashed ${imagePreview ? 'border-transparent' : 'border-white/10'} bg-white/[0.02] flex flex-col items-center justify-center transition-all group-hover:bg-white/[0.04] relative overflow-hidden group-hover:border-brand-purple/30`}>
                        {imagePreview ? (
                          <img src={imagePreview} alt="Preview" className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" />
                        ) : (
                          <>
                            <div className="w-16 h-16 glass-panel border-white/10 rounded-3xl flex items-center justify-center text-brand-purple mb-6 group-hover:scale-110 transition-transform duration-300 shadow-xl">
                              <Camera size={32} />
                            </div>
                            <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-1">Upload Product Media</p>
                            <p className="text-[10px] text-slate-600">Hi-Res Recommended</p>
                          </>
                        )}
                        {imagePreview && (
                          <div className="absolute inset-0 bg-brand-purple/40 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center transition-all duration-300 backdrop-blur-sm">
                             <Upload size={40} className="text-white mb-4" />
                             <p className="text-white text-[11px] font-black uppercase tracking-[0.2em]">Replace Visual</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-10">
                    <div>
                      <label className="text-[10px] font-black text-slate-600 uppercase tracking-[0.2em] block mb-4 ml-2">Valuation ($)</label>
                      <input type="number" step="0.01" className="w-full bg-white/5 border border-white/10 p-5 rounded-3xl outline-none focus:ring-2 focus:ring-brand-purple transition-all font-serif italic font-black text-3xl text-white" value={isNaN(newProduct.price) ? '' : newProduct.price} onChange={e => setNewProduct({...newProduct, price: e.target.value === '' ? NaN : parseFloat(e.target.value)})} required />
                    </div>
                    <div>
                      <label className="text-[10px] font-black text-slate-600 uppercase tracking-[0.2em] block mb-4 ml-2">Stock Inventory</label>
                      <input type="number" className="w-full bg-white/5 border border-white/10 p-5 rounded-3xl outline-none focus:ring-2 focus:ring-brand-purple transition-all font-black text-3xl text-white" value={isNaN(newProduct.stock) ? '' : newProduct.stock} onChange={e => setNewProduct({...newProduct, stock: e.target.value === '' ? NaN : parseInt(e.target.value)})} required />
                    </div>
                  </div>
                </div>

                <div className="space-y-12 flex flex-col">
                  <div>
                    <label className="text-[10px] font-black text-slate-600 uppercase tracking-[0.2em] block mb-4 ml-2">Collection Title</label>
                    <input type="text" className="w-full bg-white/5 border border-white/10 p-6 rounded-3xl outline-none focus:ring-2 focus:ring-brand-purple transition-all font-serif font-bold text-3xl italic text-white placeholder:text-slate-800" placeholder="e.g. Silk Noir Gown" value={newProduct.name} onChange={e => setNewProduct({...newProduct, name: e.target.value})} required />
                  </div>

                  <div className="grid grid-cols-2 gap-10">
                    <div>
                      <label className="text-[10px] font-black text-slate-600 uppercase tracking-[0.2em] block mb-4 ml-2">Category Segment</label>
                      <select className="w-full bg-white/5 border border-white/10 p-5 rounded-3xl outline-none focus:ring-2 focus:ring-brand-purple transition-all font-bold text-white uppercase tracking-widest text-xs appearance-none" value={newProduct.category_id} onChange={e => setNewProduct({...newProduct, category_id: parseInt(e.target.value)})}>
                        {categories.map((c: any) => <option key={c.id} value={c.id} className="bg-bg-deep text-white">{c.name}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] font-black text-slate-600 uppercase tracking-[0.2em] block mb-4 ml-2">Primary Palette</label>
                      <input type="text" className="w-full bg-white/5 border border-white/10 p-5 rounded-3xl outline-none focus:ring-2 focus:ring-brand-purple transition-all font-bold text-white" placeholder="Midnight Black" value={newProduct.color} onChange={e => setNewProduct({...newProduct, color: e.target.value})} required />
                    </div>
                  </div>
                  
                  <div className="glass-panel p-10 rounded-[48px] border-white/10 relative overflow-hidden group">
                    <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:opacity-20 transition-opacity">
                       <LayoutIcon size={80} className="text-white" />
                    </div>
                    <p className="text-[10px] font-black text-brand-purple uppercase tracking-[0.3em] mb-8 flex items-center gap-3">
                       <Sparkles size={16} /> Global Size Matrix
                    </p>
                    <div className="flex items-center gap-8 relative z-10">
                      <div className="flex-1">
                        <label className="text-[9px] font-black text-slate-600 uppercase tracking-[0.2em] block mb-3 ml-2">Start Scale</label>
                        <select className="w-full bg-white/5 border border-white/10 p-4 rounded-2xl text-xs font-black text-white" value={newProduct.sizeFrom} onChange={e => setNewProduct({...newProduct, sizeFrom: e.target.value})}>
                          {SIZE_OPTIONS.map(s => <option key={s} value={s} className="bg-bg-deep text-white">{s}</option>)}
                        </select>
                      </div>
                      <div className="text-brand-purple font-serif italic font-black text-2xl pt-6">to</div>
                      <div className="flex-1">
                        <label className="text-[9px] font-black text-slate-600 uppercase tracking-[0.2em] block mb-3 ml-2">End Scale</label>
                        <select className="w-full bg-white/5 border border-white/10 p-4 rounded-2xl text-xs font-black text-white" value={newProduct.sizeTo} onChange={e => setNewProduct({...newProduct, sizeTo: e.target.value})}>
                          {SIZE_OPTIONS.map(s => <option key={s} value={s} className="bg-bg-deep text-white">{s}</option>)}
                        </select>
                      </div>
                    </div>
                    <div className="mt-8 flex flex-wrap gap-3 justify-center relative z-10">
                      {getSizesInRange(newProduct.sizeFrom, newProduct.sizeTo).map(s => (
                        <span key={s} className="px-5 py-2 glass-panel border-white/10 rounded-xl text-[10px] font-black text-white tracking-widest shadow-xl">{s}</span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-auto grid grid-cols-1 gap-10">
                    <button 
                      type="submit" 
                      disabled={isSaving}
                      className="w-full gradient-btn font-black py-7 rounded-[40px] text-xl flex items-center justify-center gap-4 group relative overflow-hidden"
                    >
                      {isSaving ? <Loader2 className="animate-spin" /> : (
                        <>
                          <Sparkles size={24} className="group-hover:rotate-12 transition-transform" />
                          <span>{editingItem ? 'Update Registry' : 'Finalize Registry'}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </form>
            </motion.div>
          </div>
        )}
    </motion.div>
  );
}


function SalesView({ sales, loading, onPrint }: any) {
  return (
    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
      <header className="mb-16 flex flex-col md:flex-row justify-between items-start md:items-end gap-6">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <h2 className="text-4xl lg:text-5xl font-bold font-serif italic text-white tracking-tight">Sales Records</h2>
            <Sparkles className="text-brand-purple" size={28} />
          </div>
          <p className="text-slate-500 text-sm font-medium uppercase tracking-[0.3em]">Historical Transaction Ledger</p>
        </div>
        <button className="glass-panel px-6 py-4 rounded-2xl text-slate-400 hover:text-white transition-colors flex items-center gap-3 border-white/10 uppercase text-[10px] font-black tracking-widest leading-none w-full md:w-auto justify-center">
          <Filter size={18} /> Filter Registry
        </button>
      </header>

      {loading ? (
        <div className="flex h-96 items-center justify-center">
          <Loader2 className="animate-spin text-brand-purple" size={48} />
        </div>
      ) : (
        <div className="space-y-8">
          {sales.map((sale: any) => (
            <motion.div 
               layout
               initial={{ opacity: 0, y: 20 }}
               animate={{ opacity: 1, y: 0 }}
               key={sale.id} 
               className="glass-panel p-6 lg:p-10 rounded-[48px] border-white/10 hover:border-brand-purple/20 transition-all flex flex-col lg:flex-row items-center lg:justify-between group relative overflow-hidden gap-8"
            >
              <div className="absolute top-0 right-0 p-12 opacity-5 pointer-events-none hidden lg:block">
                 <Briefcase size={120} className="text-white" />
              </div>
              
              <div className="flex flex-col sm:flex-row gap-6 lg:gap-10 items-center relative z-10 flex-1 w-full lg:w-auto">
                <div className="w-20 h-20 bg-white/5 border border-white/5 rounded-[32px] flex flex-col items-center justify-center text-slate-500 shadow-xl group-hover:scale-110 group-hover:text-brand-purple transition-all duration-500 flex-shrink-0">
                  <span className="text-[10px] font-black uppercase tracking-widest mb-1 opacity-50 text-center px-2 leading-none">Reg</span>
                  <span className="text-xl font-serif font-black italic text-white group-hover:text-brand-purple leading-none">#{sale.id.toString().padStart(4, '0')}</span>
                </div>
                
                <div className="space-y-4 flex-1 w-full lg:w-auto text-center sm:text-left">
                  <div>
                    <p className="text-[10px] text-brand-purple font-black uppercase tracking-[0.2em] mb-1">Authenticated Cashier</p>
                    <p className="text-xl font-bold text-white tracking-tight">{sale.cashier_name || 'System Operator'}</p>
                  </div>
                  
                  <div className="flex gap-3 flex-wrap justify-center sm:justify-start">
                    {sale.items.map((item: any, i: number) => (
                      <span key={i} className="text-[10px] font-black bg-white/[0.03] border border-white/5 px-4 py-2 rounded-xl text-slate-400 uppercase tracking-widest shadow-inner">
                        {item.product_name} <span className="text-brand-purple ml-1">×{item.quantity}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="text-center lg:text-right relative z-10 lg:pl-10 lg:border-l border-white/5 w-full lg:w-auto mt-4 lg:mt-0">
                <p className="text-[10px] uppercase font-black tracking-[0.2em] text-slate-600 mb-2">Total Settled</p>
                <p className="text-4xl lg:text-5xl font-black gradient-text italic leading-none">${sale.total_amount.toFixed(2)}</p>
                <div className="mt-4 flex items-center gap-4 justify-center lg:justify-end">
                   <div className="flex items-center gap-2 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                      <History size={14} />
                      <span>{new Date(sale.timestamp).toLocaleDateString()} at {new Date(sale.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                   </div>
                   <button 
                     onClick={() => onPrint(sale)}
                     className="p-3 glass-panel border-white/10 rounded-xl text-slate-400 hover:text-brand-purple transition-colors shadow-lg"
                     title="Print Receipt"
                   >
                     <Printer size={16} />
                   </button>
                </div>
              </div>
            </motion.div>
          ))}
          
          {sales.length === 0 && (
            <div className="h-96 glass-panel rounded-[64px] border-white/5 flex flex-col items-center justify-center opacity-40 italic font-serif text-2xl text-slate-600">
               No transaction history recorded
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}

function DashboardView({ inventory, sales }: any) {
  const totalRev = sales.reduce((s: number, sa: any) => s + sa.total_amount, 0);
  const totalSalesCount = sales.length;
  const lowStockCount = inventory.filter((i: any) => i.stock < 5).length;

  const salesByDate = sales.reduce((acc: any, sale: any) => {
    const date = new Date(sale.timestamp).toLocaleDateString();
    acc[date] = (acc[date] || 0) + sale.total_amount;
    return acc;
  }, {});

  const revenueData = Object.entries(salesByDate).map(([date, amount]) => ({
    date,
    amount
  })).reverse().slice(-7);

  const categoryStats = inventory.reduce((acc: any, item: any) => {
    acc[item.category_name] = (acc[item.category_name] || 0) + 1;
    return acc;
  }, {});

  const barData = Object.entries(categoryStats).map(([name, count]) => ({
    name,
    count
  }));

  const COLORS = ['#8b5cf6', '#ec4899', '#f43f5e', '#a855f7', '#6366f1'];

  return (
    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-12">
      <header className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-16">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <h2 className="text-4xl lg:text-5xl font-bold font-serif italic text-white tracking-tight">Executive Summary</h2>
            <Sparkles className="text-brand-purple" size={28} />
          </div>
          <p className="text-slate-500 text-sm font-medium uppercase tracking-[0.3em]">Business Intelligence Overview</p>
        </div>
        <div className="flex gap-4">
          <button className="glass-panel p-4 rounded-2xl text-slate-400 hover:text-white transition-colors border-white/10 shadow-xl">
            <Filter size={20} />
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
        <StatCard label="Net Valuation" value={`$${totalRev.toLocaleString()}`} icon={<TrendingUp size={24} />} color="purple" trend="+14.2%" />
        <StatCard label="Total Acquisitions" value={totalSalesCount.toString()} icon={<ShoppingCart size={24} />} color="pink" trend="+8%" />
        <StatCard label="Supply Risk" value={lowStockCount.toString()} icon={<AlertTriangle size={24} />} color="rose" trend="Warning" />
        <StatCard label="Active Portfolio" value={inventory.length.toString()} icon={<Package size={24} />} color="dark" trend="Registry" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-10">
        <div className="xl:col-span-2 glass-panel p-12 rounded-[64px] border-white/10 shadow-2xl flex flex-col min-h-[500px] relative overflow-hidden">
          <div className="absolute top-0 right-0 p-16 opacity-[0.02] pointer-events-none">
             <TrendingUp size={200} className="text-white" />
          </div>
          <div className="flex justify-between items-center mb-12 relative z-10">
            <div>
              <h3 className="font-serif italic font-bold text-2xl text-white flex items-center gap-4">
                <TrendingUp size={24} className="text-brand-purple" />
                Revenue Performance
              </h3>
              <p className="text-[10px] text-slate-600 font-bold uppercase tracking-[0.2em] mt-2">7-Day Trajectory Analysis</p>
            </div>
            <div className="flex items-center gap-2 bg-white/5 border border-white/10 px-6 py-2.5 rounded-2xl text-[10px] font-black text-slate-400 uppercase tracking-widest shadow-xl backdrop-blur-md">
               Real-Time Data
            </div>
          </div>
          <div className="flex-1 w-full scale-105 -ml-4 relative z-10">
            <ResponsiveContainer width="100%" height={320}>
              <AreaChart data={revenueData}>
                <defs>
                   <linearGradient id="lineGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.1}/>
                      <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0}/>
                   </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.03)" />
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{fill: '#475569', fontSize: 10, fontWeight: 'bold'}} dy={15} />
                <YAxis axisLine={false} tickLine={false} tick={{fill: '#475569', fontSize: 10, fontWeight: 'bold'}} dx={-15} />
                <Tooltip 
                  contentStyle={{ backgroundColor: 'rgba(15,15,20,0.95)', borderRadius: '24px', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 20px 50px rgba(0,0,0,0.5)', padding: '20px', backdropFilter: 'blur(20px)' }}
                  itemStyle={{ fontWeight: 'black', color: '#fff' }}
                  labelStyle={{ color: '#6366f1', fontWeight: 'black', marginBottom: '8px', fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.1em' }}
                />
                <Area type="monotone" dataKey="amount" fill="url(#lineGrad)" stroke="#8b5cf6" strokeWidth={5} dot={{ r: 8, fill: '#8b5cf6', strokeWidth: 3, stroke: '#111' }} activeDot={{ r: 12, strokeWidth: 0, fill: '#ec4899' }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-panel p-12 rounded-[64px] border-white/10 shadow-2xl flex flex-col relative overflow-hidden">
          <div className="absolute top-[-5%] right-[-5%] w-[40%] h-[40%] bg-brand-pink/10 blur-[80px] rounded-full pointer-events-none"></div>
          <h3 className="font-serif italic font-bold text-2xl text-white mb-10 relative z-10 flex items-center gap-4">
            <LayoutIcon size={24} className="text-brand-pink" />
            Category Mix
          </h3>
          <div className="flex-1 flex items-center justify-center -mt-6 relative z-10">
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={barData} layout="vertical" barSize={32}>
                <XAxis type="number" hide />
                <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontWeight: 'bold', fontSize: 12}} width={120} />
                <Tooltip cursor={{fill: 'rgba(255,255,255,0.02)'}} contentStyle={{ backgroundColor: 'rgba(15,15,20,0.9)', borderRadius: '20px', border: '1px solid rgba(255,255,255,0.1)', padding: '15px' }} />
                <Bar dataKey="count" radius={[0, 20, 20, 0]}>
                  {barData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="p-8 bg-white/5 border border-white/5 rounded-[40px] mt-6 relative z-10 backdrop-blur-md">
             <div className="flex items-center gap-4 mb-4">
                <div className="w-10 h-10 bg-brand-purple/20 rounded-2xl flex items-center justify-center text-brand-purple shadow-lg">
                   <Sparkles size={20} />
                </div>
                <p className="text-[11px] font-black italic text-white uppercase tracking-widest">Inventory Insight</p>
             </div>
             <p className="text-[13px] text-slate-500 leading-relaxed font-serif italic">The collection reflects a strong curated emphasis on high-performance boutique categories.</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-10 pb-12">
        <div className="glass-panel p-12 rounded-[64px] border-white/10 shadow-2xl overflow-hidden relative group">
          <div className="flex justify-between items-center mb-12">
            <h3 className="font-serif italic font-bold text-2xl text-white">Recent Registry Activity</h3>
            <button className="text-[10px] font-black text-brand-purple uppercase tracking-[0.2em] hover:brightness-125 transition-all">View All</button>
          </div>
          <div className="space-y-6">
             {sales.slice(0, 4).map((sale: any) => (
               <div key={sale.id} className="flex justify-between items-center p-7 bg-white/[0.02] border border-white/5 hover:border-brand-purple/20 transition-all rounded-[32px] group relative overflow-hidden backdrop-blur-sm">
                  <div className="flex gap-6 items-center flex-1 min-w-0">
                    <div className="w-16 h-16 glass-panel border-white/10 flex flex-col items-center justify-center rounded-[24px] text-brand-purple shadow-xl group-hover:scale-110 group-hover:bg-brand-purple/20 transition-all duration-500 flex-shrink-0">
                       <span className="text-[8px] font-black opacity-50 uppercase tracking-tighter">Sale</span>
                       <span className="text-lg font-serif font-black italic leading-none">#{sale.id}</span>
                    </div>
                    <div className="flex-1 min-w-0 pr-4">
                      <p className="font-bold text-lg text-white capitalize truncate">{sale.cashier_name || 'System User'}</p>
                      <div className="flex items-center gap-2 mt-2">
                        <History size={12} className="text-slate-600" />
                        <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest leading-none">{new Date(sale.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {sale.items.length} Units</p>
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-black gradient-text text-2xl leading-none italic">${sale.total_amount.toFixed(2)}</p>
                  </div>
               </div>
             ))}
          </div>
        </div>

        <div className="glass-panel p-12 rounded-[64px] border-white/10 shadow-2xl overflow-hidden relative">
          <div className="flex justify-between items-center mb-12">
            <h3 className="font-serif italic font-bold text-2xl text-white">Inventory Anomalies</h3>
            <p className="text-[10px] font-black text-brand-pink bg-brand-pink/10 border border-brand-pink/20 px-4 py-2 rounded-full uppercase tracking-[0.2em] shadow-lg shadow-pink-500/10">Priority Restock</p>
          </div>
          <div className="space-y-6">
            {inventory.filter((i: any) => i.stock < 5).slice(0, 4).map((item: any) => (
              <div key={item.id} className="flex gap-6 p-7 bg-brand-pink/5 hover:bg-brand-pink/10 transition-all rounded-[32px] border border-brand-pink/10 relative overflow-hidden group backdrop-blur-sm">
                <div className="w-16 h-20 bg-slate-900 rounded-2xl flex-shrink-0 border border-white/5 shadow-2xl relative overflow-hidden">
                   <img src={item.image_url || 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&q=80&w=800'} alt="" className="w-full h-full object-cover group-hover:scale-125 transition-transform duration-700" />
                   <div className="absolute inset-0 bg-brand-pink/20 mix-blend-overlay"></div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between mb-3 items-end">
                    <p className="font-serif font-black italic text-xl text-white truncate pr-6 leading-none">{item.name}</p>
                    <p className="font-black text-brand-pink text-base leading-none whitespace-nowrap">{item.stock} LEFT</p>
                  </div>
                  <div className="w-full bg-slate-900/50 h-3 rounded-full overflow-hidden border border-white/5 relative">
                    <motion.div 
                       initial={{ width: 0 }}
                       animate={{ width: `${(item.stock / 5) * 100}%` }}
                       className="bg-gradient-to-r from-brand-pink to-brand-purple h-full rounded-full shadow-[0_0_15px_rgba(236,72,153,0.5)]" 
                    />
                  </div>
                  <div className="flex justify-between mt-4">
                     <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-700">Category: {item.category_name}</p>
                     <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 italic">Critical restocking recommended</p>
                  </div>
                </div>
              </div>
            ))}
            {inventory.filter((i: any) => i.stock < 5).length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-slate-700 py-24 italic font-serif text-2xl opacity-20">
                 All inventory channels operating at optimal capacity
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function StatCard({ label, value, color, icon, trend }: any) {
  const themes: any = {
    purple: 'border-brand-purple/20 bg-brand-purple/5 text-white',
    pink: 'border-brand-pink/20 bg-brand-pink/5 text-white',
    rose: 'border-rose-500/20 bg-rose-500/5 text-white',
    dark: 'border-white/10 bg-white/5 text-white'
  };

  const accentColors: any = {
    purple: 'text-brand-purple',
    pink: 'text-brand-pink',
    rose: 'text-rose-500',
    dark: 'text-slate-400'
  };

  return (
    <motion.div 
      whileHover={{ y: -5, scale: 1.02 }}
      className={`glass-panel p-10 rounded-[48px] border border-white/10 shadow-2xl relative overflow-hidden group ${themes[color] || themes.dark}`}
    >
      <div className="absolute top-0 right-0 p-10 opacity-[0.03] group-hover:opacity-[0.08] group-hover:scale-150 transition-all duration-700 pointer-events-none">
        {icon}
      </div>
      <div className="relative z-10">
        <div className="flex justify-between items-center mb-8">
          <div className={`p-4 glass-panel border-white/10 rounded-2xl ${accentColors[color]} shadow-xl`}>
             {icon}
          </div>
          <span className={`text-[9px] font-black uppercase tracking-[0.2em] px-4 py-2 rounded-full border border-white/5 bg-white/5 ${color === 'rose' ? 'text-brand-pink' : 'text-slate-500'}`}>
            {trend}
          </span>
        </div>
        <p className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-600 mb-2 ml-1">{label}</p>
        <p className="text-4xl font-serif italic font-black tracking-tight">{value}</p>
        <div className="w-12 h-1 bg-gradient-to-r from-transparent via-brand-purple to-transparent mt-6 opacity-30"></div>
      </div>
    </motion.div>
  );
}

function CustomersView({ customers, refresh, user }: any) {
  const [isAdding, setIsAdding] = useState(false);
  const [newCustomer, setNewCustomer] = useState({ name: '', email: '', phone: '', tier: 'Standard' });
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await fetch('/api/customers', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-user-role': user.role
        },
        body: JSON.stringify(newCustomer)
      });
      if (res.ok) {
        setIsAdding(false);
        setNewCustomer({ name: '', email: '', phone: '', tier: 'Standard' });
        refresh();
      }
    } catch (err) {
      alert('Failed to register client');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="space-y-10">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-8">
        <div>
          <h2 className="text-4xl lg:text-5xl font-serif font-bold text-white italic tracking-tight">Client Registry</h2>
          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-[0.3em] mt-3">The Luxury VIP List</p>
        </div>
        <button 
          onClick={() => setIsAdding(true)}
          className="gradient-btn px-8 py-4 rounded-2xl font-black uppercase text-xs tracking-widest flex items-center justify-center gap-3 shadow-xl shadow-purple-500/20 w-full md:w-auto"
        >
          <Plus size={20} /> Register New Client
        </button>
      </div>

      <div className="glass-panel border-white/10 rounded-[48px] overflow-x-auto shadow-2xl custom-scrollbar">
        <table className="w-full text-left min-w-[800px]">
          <thead>
            <tr className="bg-white/5 border-b border-white/10">
              <th className="px-10 py-6 text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">Member</th>
              <th className="px-10 py-6 text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">Identity</th>
              <th className="px-10 py-6 text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">Tier</th>
              <th className="px-10 py-6 text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 text-right">Joined</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {customers.map((c: any) => (
              <tr key={c.id} className="hover:bg-white/5 transition-all group">
                <td className="px-10 py-8">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-white/5 border border-white/10 rounded-full flex items-center justify-center text-brand-purple font-bold text-lg group-hover:scale-110 group-hover:bg-brand-purple/20 transition-all duration-500 flex-shrink-0">
                      {c.name.charAt(0)}
                    </div>
                    <p className="font-bold text-white text-lg">{c.name}</p>
                  </div>
                </td>
                <td className="px-10 py-8">
                  <p className="text-slate-300 font-medium">{c.email || '—'}</p>
                  <p className="text-slate-500 text-xs mt-1">{c.phone || '—'}</p>
                </td>
                <td className="px-10 py-8">
                  <span className={`px-4 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest border transition-all ${
                    c.tier === 'VIP' 
                      ? 'bg-brand-purple/20 text-brand-purple border-brand-purple/30 shadow-lg shadow-purple-500/10' 
                      : 'bg-white/5 text-slate-500 border-white/10'
                  }`}>
                    {c.tier} Member
                  </span>
                </td>
                <td className="px-10 py-8 text-right font-mono text-xs text-slate-600">
                  {new Date(c.created_at).toLocaleDateString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <AnimatePresence>
        {isAdding && (
          <div className="fixed inset-0 bg-bg-deep/90 backdrop-blur-xl z-[200] flex items-center justify-center p-4">
             <motion.div 
               initial={{ scale: 0.9, opacity: 0 }} 
               animate={{ scale: 1, opacity: 1 }} 
               exit={{ scale: 0.9, opacity: 0 }}
               className="glass-panel p-8 md:p-12 rounded-[40px] md:rounded-[56px] border-white/10 shadow-2xl w-full max-w-xl relative overflow-y-auto max-h-[90vh] custom-scrollbar"
             >
                <div className="absolute top-0 right-0 p-12 opacity-10 pointer-events-none">
                  <User size={120} />
                </div>
                <button 
                  onClick={() => setIsAdding(false)} 
                  className="absolute top-8 right-8 p-3 glass-panel border-white/10 hover:text-brand-pink transition-colors rounded-2xl"
                >
                  <X size={20} />
                </button>
                
                <h3 className="text-4xl font-serif font-bold text-white italic mb-10">Client Registration</h3>

                <form onSubmit={handleSave} className="space-y-8 relative z-10">
                   <div className="space-y-6">
                      <div className="grid grid-cols-1 gap-6">
                        <div>
                          <label className="block text-[10px] font-black text-slate-600 uppercase tracking-widest mb-3 ml-1">Full Name</label>
                          <input 
                            type="text" required value={newCustomer.name} onChange={e => setNewCustomer({...newCustomer, name: e.target.value})}
                            className="w-full bg-white/5 border border-white/10 rounded-2xl px-6 py-4 outline-none focus:ring-2 focus:ring-brand-purple/50 transition-all text-white font-medium shadow-inner"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-6">
                          <div>
                            <label className="block text-[10px] font-black text-slate-600 uppercase tracking-widest mb-3 ml-1">Email Address</label>
                            <input 
                              type="email" value={newCustomer.email} onChange={e => setNewCustomer({...newCustomer, email: e.target.value})}
                              className="w-full bg-white/5 border border-white/10 rounded-2xl px-6 py-4 outline-none focus:ring-2 focus:ring-brand-purple/50 transition-all text-white font-medium shadow-inner"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-black text-slate-600 uppercase tracking-widest mb-3 ml-1">Phone Number</label>
                            <input 
                              type="text" value={newCustomer.phone} onChange={e => setNewCustomer({...newCustomer, phone: e.target.value})}
                              className="w-full bg-white/5 border border-white/10 rounded-2xl px-6 py-4 outline-none focus:ring-2 focus:ring-brand-purple/50 transition-all text-white font-medium shadow-inner"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[10px] font-black text-slate-600 uppercase tracking-widest mb-3 ml-1">Selection Tier</label>
                          <div className="flex gap-4">
                            {['Standard', 'VIP'].map(t => (
                              <button 
                                key={t} type="button" onClick={() => setNewCustomer({...newCustomer, tier: t})}
                                className={`flex-1 py-4 rounded-2xl border font-black uppercase text-[10px] tracking-widest transition-all ${newCustomer.tier === t ? 'bg-brand-purple text-white border-brand-purple shadow-lg shadow-purple-500/20' : 'bg-white/5 text-slate-500 border-white/10 hover:border-white/20'}`}
                              >
                                {t} Member
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                   </div>

                   <button 
                    disabled={isSaving}
                    type="submit" 
                    className="w-full gradient-btn py-5 rounded-2xl font-black uppercase text-xs tracking-widest flex items-center justify-center gap-3 shadow-2xl shadow-purple-500/30 active:scale-95 transition-all"
                  >
                    {isSaving ? <Loader2 className="animate-spin" /> : <><CheckCircle size={20} /> Finalize Membership</>}
                  </button>
                </form>
             </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function ReportsView({ sales, inventory, categories }: any) {
  const [reportType, setReportType] = useState<'revenue' | 'inventory' | 'categories'>('revenue');

  // Revenue Analysis
  const salesByDate = sales.reduce((acc: any, sale: any) => {
    const date = new Date(sale.timestamp).toLocaleDateString();
    acc[date] = (acc[date] || 0) + sale.total_amount;
    return acc;
  }, {});

  const revenueData = Object.entries(salesByDate).map(([date, amount]) => ({
    date,
    amount
  })).reverse().slice(-14);

  // Category Distribution
  const categoryStats = categories.map((cat: any) => {
    const count = inventory.filter((item: any) => item.category_id === cat.id).length;
    const value = inventory
      .filter((item: any) => item.category_id === cat.id)
      .reduce((sum: number, item: any) => sum + (item.price * item.stock), 0);
    return { name: cat.name, count, value };
  });

  // Top Products (by inventory value)
  const topProducts = [...inventory]
    .sort((a, b) => (b.price * b.stock) - (a.price * a.stock))
    .slice(0, 5)
    .map(p => ({
      name: p.name,
      value: (p.price * p.stock)
    }));

  const COLORS = ['#8b5cf6', '#ec4899', '#f43f5e', '#a855f7', '#6366f1', '#4f46e5'];

  return (
    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="space-y-10">
      <header className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-10 px-4">
        <div>
          <h2 className="text-4xl lg:text-5xl font-serif font-bold text-white italic tracking-tight">Intelligence Reports</h2>
          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-[0.3em] mt-3">Strategic Business Analytics</p>
        </div>
        <div className="flex gap-2 glass-panel p-1.5 rounded-2xl border-white/10 scale-90 md:scale-100">
          {(['revenue', 'inventory', 'categories'] as const).map((type) => (
            <button
              key={type}
              onClick={() => setReportType(type)}
              className={`px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                reportType === type ? 'bg-brand-purple text-white shadow-lg shadow-purple-500/20' : 'text-slate-500 hover:text-white'
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </header>

      {reportType === 'revenue' && (
        <div className="grid grid-cols-1 gap-10">
          <div className="glass-panel p-10 rounded-[48px] border-white/10 shadow-2xl h-[500px]">
             <h3 className="text-xl font-serif font-bold text-white italic mb-10 flex items-center gap-3">
               <TrendingUp size={20} className="text-brand-purple" />
               Revenue Trajectory (14 Days)
             </h3>
             <div className="h-full w-full -ml-4">
               <ResponsiveContainer width="100%" height={350}>
                 <AreaChart data={revenueData}>
                   <defs>
                     <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                       <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.3}/>
                       <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0}/>
                     </linearGradient>
                   </defs>
                   <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                   <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{fill: '#475569', fontSize: 10}} dy={15} />
                   <YAxis axisLine={false} tickLine={false} tick={{fill: '#475569', fontSize: 10}} />
                   <Tooltip 
                     contentStyle={{ backgroundColor: '#0f172a', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.1)' }}
                     labelStyle={{ color: '#8b5cf6', fontWeight: 'bold' }}
                   />
                   <Area type="monotone" dataKey="amount" stroke="#8b5cf6" strokeWidth={3} fillOpacity={1} fill="url(#colorRev)" />
                 </AreaChart>
               </ResponsiveContainer>
             </div>
          </div>
        </div>
      )}

      {reportType === 'inventory' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div className="glass-panel p-10 rounded-[48px] border-white/10 shadow-2xl h-[450px]">
            <h3 className="text-xl font-serif font-bold text-white italic mb-10 flex items-center gap-3">
              <Package size={20} className="text-brand-pink" />
              High Value Collections
            </h3>
            <div className="h-full w-full">
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={topProducts}>
                  <XAxis dataKey="name" hide />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#0f172a', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.1)' }}
                   />
                  <Bar dataKey="value" fill="#ec4899" radius={[10, 10, 0, 0]}>
                    {topProducts.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div className="mt-6 flex flex-wrap gap-4 justify-center">
                {topProducts.map((p, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                    <span className="text-[10px] text-slate-500 uppercase font-bold tracking-widest">{p.name}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="glass-panel p-10 rounded-[48px] border-white/10 shadow-2xl overflow-hidden relative">
             <div className="absolute top-0 right-0 p-10 opacity-5 pointer-events-none">
                <AlertTriangle size={150} />
             </div>
             <h3 className="text-xl font-serif font-bold text-white italic mb-8">Stock Health Analysis</h3>
             <div className="space-y-6">
                <div className="flex justify-between items-center p-6 bg-white/5 rounded-3xl border border-white/5">
                   <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-brand-purple/20 text-brand-purple rounded-2xl flex items-center justify-center">
                         <Package size={24} />
                      </div>
                      <div>
                         <p className="text-white font-bold">Total SKUs</p>
                         <p className="text-[10px] text-slate-500 uppercase font-black">Active Inventory</p>
                      </div>
                   </div>
                   <p className="text-3xl font-serif italic font-black text-white">{inventory.length}</p>
                </div>
                <div className="flex justify-between items-center p-6 bg-brand-pink/5 rounded-3xl border border-brand-pink/10">
                   <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-brand-pink/20 text-brand-pink rounded-2xl flex items-center justify-center">
                         <AlertTriangle size={24} />
                      </div>
                      <div>
                         <p className="text-white font-bold">Low Stock Warning</p>
                         <p className="text-[10px] text-slate-500 uppercase font-black">Risk Management</p>
                      </div>
                   </div>
                   <p className="text-3xl font-serif italic font-black text-brand-pink">{inventory.filter((i: any) => i.stock < 5).length}</p>
                </div>
             </div>
          </div>
        </div>
      )}

      {reportType === 'categories' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
          <div className="lg:col-span-2 glass-panel p-10 rounded-[48px] border-white/10 shadow-2xl">
             <h3 className="text-xl font-serif font-bold text-white italic mb-10">Segment Portfolio Value</h3>
             <div className="h-[350px] w-full">
               <ResponsiveContainer width="100%" height="100%">
                 <BarChart data={categoryStats}>
                   <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 10}} />
                   <YAxis axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 10}} />
                   <Tooltip 
                     contentStyle={{ backgroundColor: '#0f172a', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.1)' }}
                   />
                   <Bar dataKey="value" fill="#8b5cf6" radius={[15, 15, 0, 0]} />
                 </BarChart>
               </ResponsiveContainer>
             </div>
          </div>
          <div className="glass-panel p-10 rounded-[48px] border-white/10 shadow-2xl flex flex-col items-center justify-center text-center">
             <div className="w-24 h-24 bg-brand-purple/20 text-brand-purple rounded-full flex items-center justify-center mb-6 shadow-2xl shadow-purple-500/20">
                <Tag size={40} />
             </div>
             <h4 className="text-lg font-bold text-white mb-2">Boutique Breadth</h4>
             <p className="text-[10px] text-slate-500 font-bold uppercase tracking-[0.2em] mb-8">Segment Diversity Index</p>
             <p className="text-5xl font-serif font-black italic text-brand-purple">{categories.length}</p>
             <p className="mt-4 text-xs text-slate-600 font-medium">Distinct product lines currently managed within the intelligence registry.</p>
          </div>
        </div>
      )}
    </motion.div>
  );
}
function UsersView({ users, refresh, user }: any) {
  const [isAdding, setIsAdding] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'admin' | 'cashier'>('cashier');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-user-role': user.role
        },
        body: JSON.stringify({ username, password, role })
      });
      const data = await res.json();
      if (res.ok) {
        setIsAdding(false);
        setUsername('');
        setPassword('');
        setRole('cashier');
        refresh();
      } else {
        setError(data.error);
      }
    } catch (err) {
      setError('Connection error');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Are you sure you want to remove this employee?')) return;
    try {
      const res = await fetch(`/api/users/${id}`, { 
        method: 'DELETE',
        headers: { 'x-user-role': user.role }
      });
      if (res.ok) refresh();
    } catch (err) {
      alert('Delete failed');
    }
  };

  return (
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
        <div className="flex justify-between items-center px-4">
          <div>
            <h2 className="text-4xl lg:text-5xl font-serif font-bold text-white italic tracking-tight">Team Management</h2>
            <p className="text-[10px] text-slate-500 font-bold uppercase tracking-[0.3em] mt-3">Employee Access Control</p>
          </div>
          <button 
            onClick={() => setIsAdding(true)}
            className="flex items-center gap-3 bg-brand-purple hover:bg-brand-purple/80 text-white px-8 py-5 rounded-3xl font-black uppercase text-[10px] tracking-widest shadow-xl shadow-purple-500/20 transition-all active:scale-95"
          >
            <Plus size={18} /> New Employee
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 px-4 pb-12">
          {users.map((u: any) => (
            <motion.div 
              key={u.id}
              whileHover={{ scale: 1.02 }}
              className="glass-panel p-8 rounded-[40px] border-white/10 relative overflow-hidden group"
            >
              <div className="absolute top-0 right-0 p-8 opacity-[0.03] group-hover:scale-110 transition-transform pointer-events-none">
                <User size={120} />
              </div>
              
              <div className="flex items-center gap-4 mb-6">
                 <div className="w-14 h-14 rounded-2xl bg-white/5 border border-white/10 overflow-hidden flex-shrink-0">
                    <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${u.username}`} alt="Avatar" />
                 </div>
                 <div className="min-w-0">
                    <h4 className="text-lg font-bold text-white truncate">{u.username}</h4>
                    <p className={`text-[10px] font-black uppercase tracking-widest ${u.role === 'admin' ? 'text-brand-purple' : 'text-brand-pink'}`}>
                      {u.role} Access
                    </p>
                 </div>
              </div>

              <div className="space-y-4">
                 <div className="flex justify-between text-xs font-medium">
                    <span className="text-slate-500">Joined Date</span>
                    <span className="text-slate-300 font-serif italic">{new Date(u.created_at).toLocaleDateString()}</span>
                 </div>
                 
                 <div className="pt-4 border-t border-white/5 flex gap-3">
                   <button 
                     onClick={() => handleDelete(u.id)}
                     className="flex-1 py-3 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-2xl text-[9px] font-black uppercase tracking-widest transition-colors flex items-center justify-center gap-2"
                   >
                     <Trash2 size={14} /> Remove Access
                   </button>
                 </div>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Modal for adding user */}
        <AnimatePresence>
          {isAdding && (
            <div className="fixed inset-0 bg-bg-deep/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
              <motion.div 
                initial={{ scale: 0.9, opacity: 0 }} 
                animate={{ scale: 1, opacity: 1 }} 
                exit={{ scale: 0.9, opacity: 0 }}
                className="glass-panel p-10 md:p-12 rounded-[56px] border-white/10 shadow-2xl w-full max-w-xl relative overflow-y-auto max-h-[90vh] custom-scrollbar"
              >
                 <div className="absolute top-8 right-8">
                   <button onClick={() => setIsAdding(false)} className="p-3 hover:text-brand-pink transition-colors"><X size={24} /></button>
                 </div>
                 <h3 className="text-3xl font-serif font-black italic text-white mb-10 text-center">Onboard Employee</h3>
                 <form onSubmit={handleAdd} className="space-y-8">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                       <div className="space-y-2">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">Username</label>
                          <input 
                            type="text" value={username} onChange={e => setUsername(e.target.value)} required
                            className="w-full bg-white/5 border border-white/10 rounded-2xl px-6 py-4 text-white outline-none focus:ring-2 focus:ring-brand-purple/50 transition-all font-bold"
                            placeholder="Unique Identity"
                          />
                       </div>
                       <div className="space-y-2">
                          <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">Access Role</label>
                          <select 
                            value={role} onChange={e => setRole(e.target.value as any)}
                            className="w-full bg-white/5 border border-white/10 rounded-2xl px-6 py-4 text-white outline-none focus:ring-2 focus:ring-brand-purple/50 transition-all font-bold"
                          >
                             <option value="cashier" className="bg-bg-deep text-white">Cashier (Standard Access)</option>
                             <option value="admin" className="bg-bg-deep text-white">Admin (Full Control)</option>
                          </select>
                       </div>
                    </div>
                    
                    <div className="space-y-2">
                       <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">Password Key</label>
                       <input 
                         type="password" value={password} onChange={e => setPassword(e.target.value)} required
                         className="w-full bg-white/5 border border-white/10 rounded-2xl px-6 py-4 text-white outline-none focus:ring-2 focus:ring-brand-purple/50 transition-all font-bold"
                         placeholder="••••••••"
                       />
                    </div>

                    {error && <p className="text-red-400 text-xs font-bold text-center">{error}</p>}

                    <div className="flex gap-4 pt-4">
                       <button 
                         type="button" 
                         onClick={() => setIsAdding(false)}
                         className="flex-1 py-5 glass-panel border-white/10 rounded-3xl font-black uppercase text-[10px] tracking-widest text-slate-400 hover:text-white transition-colors"
                       >
                         Cancel
                       </button>
                       <button 
                         type="submit" 
                         disabled={loading}
                         className="flex-1 py-5 bg-brand-purple text-white rounded-3xl font-black uppercase text-[10px] tracking-widest shadow-xl shadow-purple-500/20 hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-3"
                       >
                         {loading ? <Loader2 size={18} className="animate-spin" /> : <><CheckCircle size={18} /> Provision Access</>}
                       </button>
                    </div>
                 </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </motion.div>
  );
}

function CashierDailyReportView({ sales, user, onPrint }: any) {
  const today = new Date().toLocaleDateString();
  const mySalesToday = sales.filter(s => {
    const saleDate = new Date(s.timestamp).toLocaleDateString();
    return s.cashier_name === user.username && saleDate === today;
  });

  const totalRevenue = mySalesToday.reduce((sum, s) => sum + s.total_amount, 0);
  const totalTransactions = mySalesToday.length;
  const itemsSold = mySalesToday.reduce((sum, s) => sum + s.items.reduce((iSum, item) => iSum + item.quantity, 0), 0);

  return (
    <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="space-y-10">
      <header className="mb-12">
        <h2 className="text-4xl lg:text-5xl font-serif font-bold text-white italic tracking-tight mb-2">Daily Revenue Report</h2>
        <p className="text-[10px] text-slate-500 font-bold uppercase tracking-[0.3em]">Signature Performance: {today}</p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="glass-panel p-8 rounded-[40px] border-white/10 relative overflow-hidden group">
           <div className="absolute top-0 right-0 p-8 opacity-[0.03] group-hover:scale-110 transition-transform">
              <TrendingUp size={80} />
           </div>
           <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 mb-4">Daily Settlement</p>
           <p className="text-4xl font-serif font-black italic text-white">${totalRevenue.toFixed(2)}</p>
           <div className="mt-4 w-10 h-1 bg-brand-purple rounded-full opacity-30"></div>
        </div>
        <div className="glass-panel p-8 rounded-[40px] border-white/10 relative overflow-hidden group">
           <div className="absolute top-0 right-0 p-8 opacity-[0.03] group-hover:scale-110 transition-transform">
              <ShoppingCart size={80} />
           </div>
           <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 mb-4">Transaction Count</p>
           <p className="text-4xl font-serif font-black italic text-white">{totalTransactions}</p>
           <div className="mt-4 w-10 h-1 bg-brand-pink rounded-full opacity-30"></div>
        </div>
        <div className="glass-panel p-8 rounded-[40px] border-white/10 relative overflow-hidden group">
           <div className="absolute top-0 right-0 p-8 opacity-[0.03] group-hover:scale-110 transition-transform">
              <Package size={80} />
           </div>
           <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 mb-4">Volume Shifted</p>
           <p className="text-4xl font-serif font-black italic text-white">{itemsSold} Units</p>
           <div className="mt-4 w-10 h-1 bg-slate-500 rounded-full opacity-30"></div>
        </div>
      </div>

      <div className="glass-panel rounded-[48px] border-white/10 overflow-hidden shadow-2xl">
         <div className="p-10 border-b border-white/5 flex justify-between items-center bg-white/[0.02]">
            <h3 className="font-serif font-bold italic text-white text-2xl">Today's Registry Ledger</h3>
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 bg-white/5 px-4 py-2 rounded-full border border-white/5">{mySalesToday.length} Records</span>
         </div>
         <div className="divide-y divide-white/5 max-h-[500px] overflow-y-auto custom-scrollbar">
            {mySalesToday.map((sale) => (
              <div key={sale.id} className="p-8 flex items-center justify-between hover:bg-white/[0.03] transition-all group">
                <div className="flex items-center gap-6">
                  <div className="w-12 h-12 glass-panel border-white/10 rounded-2xl flex items-center justify-center text-brand-purple font-serif italic font-black shadow-lg">
                    #{sale.id}
                  </div>
                  <div>
                    <p className="text-white font-bold text-lg leading-none mb-2">
                       {sale.items.map(it => it.product_name).join(', ')}
                    </p>
                    <div className="flex items-center gap-3">
                       <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                          {new Date(sale.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                       </p>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-8">
                  <p className="text-2xl font-serif font-black italic text-white">${sale.total_amount.toFixed(2)}</p>
                  <button 
                    onClick={() => onPrint(sale)}
                    className="p-3 glass-panel border-white/10 rounded-xl text-slate-500 hover:text-brand-purple transition-all"
                  >
                    <Printer size={16} />
                  </button>
                </div>
              </div>
            ))}
            {mySalesToday.length === 0 && (
              <div className="p-32 text-center flex flex-col items-center opacity-30">
                 <History size={64} className="mb-6" />
                 <p className="font-serif italic text-2xl">No sales activity documented for today</p>
              </div>
            )}
         </div>
      </div>
    </motion.div>
  );
}

function SettingsView({ taxRate, setTaxRate, businessName, setBusinessName, lowStockThreshold, setLowStockThreshold }: any) {
  return (
    <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-12">
      <header className="px-4">
        <div className="flex items-center gap-3 mb-2">
          <h2 className="text-4xl lg:text-5xl font-bold font-serif italic text-white tracking-tight">System Preferences</h2>
          <Settings className="text-brand-purple" size={32} />
        </div>
        <p className="text-slate-500 text-sm font-medium uppercase tracking-[0.3em]">Configure Boutique Operations</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
        {/* Business Profile */}
        <section className="glass-panel p-10 rounded-[48px] border-white/10 shadow-2xl relative overflow-hidden group">
          <div className="absolute top-0 right-0 p-12 opacity-[0.03] group-hover:scale-110 transition-transform pointer-events-none">
             <Briefcase size={120} />
          </div>
          <h3 className="text-2xl font-serif font-black italic text-white mb-10 border-l-4 border-brand-purple pl-6">Business Identity</h3>
          
          <div className="space-y-8">
            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">Establishment Name</label>
              <input 
                type="text" 
                value={businessName}
                onChange={e => setBusinessName(e.target.value)}
                className="w-full bg-white/5 border border-white/10 rounded-2xl px-6 py-4 text-white outline-none focus:ring-2 focus:ring-brand-purple/50 transition-all font-bold"
              />
            </div>
            
            <div className="grid grid-cols-2 gap-6">
               <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">Primary Currency</label>
                  <select className="w-full bg-white/5 border border-white/10 rounded-2xl px-6 py-4 text-white outline-none focus:ring-2 focus:ring-brand-purple/50 transition-all font-bold">
                    <option className="bg-bg-deep">USD ($)</option>
                    <option className="bg-bg-deep">EUR (€)</option>
                    <option className="bg-bg-deep">GBP (£)</option>
                  </select>
               </div>
               <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">Default Locale</label>
                  <select className="w-full bg-white/5 border border-white/10 rounded-2xl px-6 py-4 text-white outline-none focus:ring-2 focus:ring-brand-purple/50 transition-all font-bold">
                    <option className="bg-bg-deep">English (US)</option>
                    <option className="bg-bg-deep">French (FR)</option>
                    <option className="bg-bg-deep">Arabic (SA)</option>
                  </select>
               </div>
            </div>

            <div className="pt-4 border-t border-white/5">
               <div className="space-y-4">
                  <div className="flex justify-between items-center px-1">
                     <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">Low Stock Warning Threshold</label>
                     <span className="text-brand-purple font-bold">{lowStockThreshold} Units</span>
                  </div>
                  <input 
                    type="range" 
                    min="1" 
                    max="50" 
                    value={lowStockThreshold}
                    onChange={e => setLowStockThreshold(parseInt(e.target.value))}
                    className="w-full h-1.5 bg-white/5 rounded-lg appearance-none cursor-pointer accent-brand-purple"
                  />
                  <p className="text-[9px] text-slate-600 font-medium">Alerts will trigger when product stock falls below this value.</p>
               </div>
            </div>
          </div>
        </section>

        {/* Financial Configuration */}
        <section className="glass-panel p-10 rounded-[48px] border-white/10 shadow-2xl relative overflow-hidden group">
          <div className="absolute top-0 right-0 p-12 opacity-[0.03] group-hover:scale-110 transition-transform pointer-events-none">
             <TrendingUp size={120} />
          </div>
          <h3 className="text-2xl font-serif font-black italic text-white mb-10 border-l-4 border-brand-pink pl-6">Financial Matrix</h3>
          
          <div className="space-y-10">
             <div className="space-y-4">
                <div className="flex justify-between items-center px-1">
                   <label className="text-[10px] font-black uppercase tracking-widest text-slate-500">Sales Tax (VAT) Calculation</label>
                   <span className="text-brand-pink font-bold">{taxRate}%</span>
                </div>
                <input 
                  type="range" 
                  min="0" 
                  max="30" 
                  value={taxRate}
                  onChange={e => setTaxRate(parseInt(e.target.value))}
                  className="w-full h-1.5 bg-white/5 rounded-lg appearance-none cursor-pointer accent-brand-pink"
                />
             </div>

             <div className="p-6 bg-white/5 border border-white/5 rounded-[32px] space-y-4">
                <div className="flex items-center gap-4">
                   <div className="w-10 h-10 bg-brand-pink/20 text-brand-pink rounded-xl flex items-center justify-center">
                      <AlertTriangle size={20} />
                   </div>
                   <div>
                      <p className="text-sm font-bold text-white">Automated Tax Accrual</p>
                      <p className="text-[10px] text-slate-500 uppercase font-black">Enable precision auditing</p>
                   </div>
                   <div className="ml-auto">
                      <div className="w-12 h-6 bg-brand-pink rounded-full relative shadow-lg shadow-pink-500/20">
                         <div className="absolute right-1 top-1 w-4 h-4 bg-white rounded-full"></div>
                      </div>
                   </div>
                </div>
             </div>
          </div>
        </section>

        {/* System & Security */}
        <section className="lg:col-span-2 glass-panel p-10 rounded-[48px] border-white/10 shadow-2xl">
          <div className="flex flex-col md:flex-row gap-10 items-center">
             <div className="flex-1 space-y-6">
                <h3 className="text-xl font-bold text-white flex items-center gap-3">
                   <Globe size={20} className="text-brand-purple" />
                   Interface Synchronization
                </h3>
                <p className="text-slate-500 text-sm leading-relaxed">
                  Controls how the boutique interface interacts with the underlying cloud database. Changes here affect real-time inventory updates and transaction processing speed.
                </p>
                <div className="flex gap-4">
                   <button className="px-6 py-3 bg-white/5 border border-white/10 rounded-2xl text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-white transition-colors">Audit Logs</button>
                   <button className="px-6 py-3 bg-white/5 border border-white/10 rounded-2xl text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-white transition-colors">Clear Cache</button>
                </div>
             </div>
             <div className="w-full md:w-[320px] p-8 glass-panel border-white/5 rounded-[40px] flex flex-col items-center text-center shadow-xl">
                <div className="w-20 h-20 bg-gradient-to-br from-brand-purple/20 to-brand-pink/20 text-white rounded-full flex items-center justify-center mb-6 border border-white/10">
                   <Package size={40} />
                </div>
                <p className="text-xs font-black uppercase tracking-[0.2em] text-slate-500 mb-2">Build Identifier</p>
                <p className="text-lg font-serif font-black italic text-white">v2.4.0-PRO</p>
                <div className="mt-6 flex items-center gap-2 text-[8px] font-bold text-brand-purple uppercase tracking-widest">
                   <div className="w-1.5 h-1.5 bg-brand-purple rounded-full animate-pulse"></div>
                   <span>All Systems Nominal</span>
                </div>
             </div>
          </div>
        </section>
      </div>

      <div className="flex justify-end gap-6 px-4">
         <button className="px-10 py-5 glass-panel border-white/10 rounded-[32px] font-black uppercase text-[10px] tracking-widest text-slate-400 hover:text-white transition-all">Cancel Edits</button>
         <button className="px-12 py-5 bg-white text-bg-deep rounded-[32px] font-black uppercase text-[10px] tracking-widest shadow-2xl shadow-white/10 hover:scale-105 active:scale-95 transition-all">Commit Configuration</button>
      </div>
    </motion.div>
  );
}

function CategoriesView({ categories, refresh, user }: any) {
  const isAdmin = user?.role === 'admin';
  const [isAdding, setIsAdding] = useState(false);
  const [name, setName] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const handleDelete = async (id: number) => {
    if (!isAdmin) return alert('Admin access required');
    if (!confirm('Are you sure you want to delete this collection? It might affect items assigned to it.')) return;
    try {
      const res = await fetch(`/api/categories/${id}`, { 
        method: 'DELETE',
        headers: { 'x-user-role': user.role }
      });
      if (res.ok) refresh();
      else {
        let data: any = { error: 'Server error' };
        try {
          data = await res.json();
        } catch (e) {
          const text = await res.text();
          data.error = `Error (${res.status}): ${text.slice(0, 50)}...`;
        }
        alert(`Delete failed: ${data.error}`);
      }
    } catch (err) { alert('Failed to delete category'); }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return alert('Admin access required');
    setIsSaving(true);
    try {
      const res = await fetch('/api/categories', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'x-user-role': user.role
        },
        body: JSON.stringify({ name })
      });
      if (res.ok) {
        setName('');
        setIsAdding(false);
        await refresh();
      } else {
        let data: any = { error: 'Server error' };
        try {
          data = await res.json();
        } catch (e) {
          const text = await res.text();
          data.error = `Error (${res.status}): ${text.slice(0, 50)}...`;
        }
        alert(`Failed: ${data.error}`);
      }
    } catch (err) { 
      alert('Failed to create category'); 
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="space-y-10">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center px-4 gap-6">
        <div>
          <h2 className="text-4xl lg:text-5xl font-serif font-bold text-white italic tracking-tight">Boutique Collections</h2>
          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-[0.3em] mt-3">Organizing Luxury Departments</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
        {isAdmin && (
          <button 
            onClick={() => setIsAdding(true)}
            className="h-[240px] lg:h-[280px] glass-panel border-white/10 border-dashed border-2 rounded-[48px] flex flex-col items-center justify-center gap-6 group hover:border-brand-purple/40 hover:bg-white/5 transition-all"
          >
            <div className="w-16 h-16 lg:w-20 lg:h-20 rounded-full bg-slate-900 border border-white/10 flex items-center justify-center text-slate-600 group-hover:text-brand-purple group-hover:scale-110 transition-all duration-500 shadow-2xl">
              <Plus size={40} />
            </div>
            <p className="text-xs font-black uppercase tracking-[0.3em] text-slate-500 group-hover:text-white transition-colors">Create Brand Line</p>
          </button>
        )}

        {categories.map((cat: any) => (
          <div key={cat.id} className="h-[240px] lg:h-[280px] glass-panel p-8 lg:p-10 rounded-[48px] border-white/10 flex flex-col relative overflow-hidden group shadow-2xl">
             <div className="absolute top-0 right-0 p-10 opacity-[0.03] group-hover:opacity-[0.08] transition-all transform group-hover:scale-150 duration-700 pointer-events-none">
                <Tag size={120} />
             </div>
             
             <div className="w-12 h-12 lg:w-16 lg:h-16 bg-brand-purple/20 text-brand-purple rounded-2xl flex items-center justify-center mb-6 lg:mb-10 shadow-xl shadow-purple-500/10">
                <Tag size={28} className="lg:hidden" />
                <Tag size={32} className="hidden lg:block" />
             </div>
             
             <h3 className="font-serif font-black italic text-2xl lg:text-3xl text-white mb-2">{cat.name}</h3>
             <p className="text-[10px] font-black uppercase tracking-widest text-slate-600 mb-auto ml-1">Department Registry</p>
             
             <div className="flex justify-between items-center mt-6">
                <span className="text-[10px] font-black uppercase text-slate-500 bg-white/5 px-4 py-2 rounded-full border border-white/5">Active Collection</span>
                {isAdmin && (
                  <button 
                    onClick={() => handleDelete(cat.id)}
                    className="w-10 h-10 lg:w-12 lg:h-12 rounded-2xl border border-white/10 flex items-center justify-center text-slate-600 hover:text-brand-pink hover:border-brand-pink/30 hover:bg-brand-pink/10 transition-all shadow-xl"
                  >
                    <Trash2 size={20} />
                  </button>
                )}
             </div>
          </div>
        ))}
      </div>

      <AnimatePresence>
        {isAdding && (
          <div className="fixed inset-0 bg-bg-deep/90 backdrop-blur-xl z-[200] flex items-center justify-center p-4">
             <motion.div 
               initial={{ scale: 0.9, opacity: 0 }} 
               animate={{ scale: 1, opacity: 1 }} 
               exit={{ scale: 0.9, opacity: 0 }}
               className="glass-panel p-8 md:p-12 rounded-[40px] md:rounded-[56px] border-white/10 shadow-2xl w-full max-w-md relative overflow-y-auto max-h-[90vh] custom-scrollbar"
             >
                <div className="absolute top-5 right-5">
                   <button onClick={() => setIsAdding(false)} className="p-3 hover:text-brand-pink transition-colors"><X size={24} /></button>
                </div>
                <h3 className="text-3xl font-serif font-bold text-white italic mb-10 text-center pr-8">New Category</h3>
                <form onSubmit={handleCreate} className="space-y-8">
                   <div>
                     <label className="block text-[10px] font-black text-slate-600 uppercase tracking-widest mb-4 text-center">Collection Label</label>
                     <input 
                      type="text" required autoFocus
                      value={name} onChange={e => setName(e.target.value)}
                      placeholder="e.g. Vintage Silk"
                      className="w-full bg-white/5 border border-white/10 rounded-2xl px-8 py-5 outline-none focus:ring-2 focus:ring-brand-purple/50 transition-all text-white font-medium text-center text-xl shadow-inner"
                    />
                   </div>
                   <button 
                     type="submit" 
                     disabled={isSaving}
                     className="w-full gradient-btn py-5 rounded-2xl font-black uppercase text-xs tracking-widest shadow-2xl shadow-purple-500/30 flex items-center justify-center gap-3"
                   >
                      {isSaving ? <Loader2 size={18} className="animate-spin" /> : 'Sync Collection'}
                   </button>
                </form>
             </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

