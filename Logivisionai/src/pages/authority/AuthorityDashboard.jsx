import React, { useState, useEffect } from 'react';
import DashboardLayout from '../../components/layout/DashboardLayout';
import StatusPill from '../../components/ui/StatusPill';
import { useSocket } from '../../services/SocketProvider';
import { useToast } from '../../context/ToastContext';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Activity, LayoutGrid, Truck, FileBarChart, AlertTriangle, Download, CheckCircle, RefreshCw } from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';

const chartData = [
  { time: '08:00', trucks: 32 },
  { time: '09:00', trucks: 45 },
  { time: '10:00', trucks: 82 },
  { time: '11:00', trucks: 104 },
  { time: '12:00', trucks: 76 },
  { time: '13:00', trucks: 95 },
  { time: '14:00', trucks: 112 },
];

const fixedFeed = [
  { id: 'CH-9921', plate: 'MH43 KL 9982', vendor: 'Tata Steel Ltd', cargo: 'HR Coils 4T', weight: '4,000 kg', eta: '14:30', dock: 'D-4', status: 'IN TRANSIT' },
  { id: 'CH-9922', plate: 'GJ05 AB 1234', vendor: 'Reliance Industries', cargo: 'HDPE Granules', weight: '2,800 kg', eta: '15:00', dock: 'D-1', status: 'VERIFIED' },
  { id: 'CH-9923', plate: 'MH04 EZ 4455', vendor: 'Bajaj Electricals', cargo: 'Lighting Fixtures', weight: '1,200 kg', eta: '15:30', dock: 'D-7', status: 'PENDING' },
  { id: 'CH-9924', plate: 'DL10 YA 8821', vendor: 'Hindustan Unilever', cargo: 'FMCG Pallets x20', weight: '3,500 kg', eta: '16:00', dock: 'D-2', status: 'MISMATCH' },
  { id: 'CH-9925', plate: 'MH12 PQ 6677', vendor: 'ACC Cement Ltd', cargo: 'Cement Bags 50kg', weight: '8,200 kg', eta: '16:15', dock: 'D-9', status: 'IN TRANSIT' },
  { id: 'CH-9926', plate: 'RJ14 WX 3310', vendor: 'Godrej Industries', cargo: 'Consumer Goods', weight: '2,100 kg', eta: '16:45', dock: 'D-3', status: 'VERIFIED' },
];

const fixedMismatches = [
  { id: 'MM-001', challanId: 'CH-9924', plate: 'DL10 YA 8821', issue: 'Weight mismatch: declared 2,800kg, actual 3,500kg', severity: 'HIGH' },
  { id: 'MM-002', challanId: 'CH-9931', plate: 'TN22 AB 1122', issue: 'Cargo type mismatch: Electronics listed, Machinery loaded', severity: 'CRITICAL' },
  { id: 'MM-003', challanId: 'CH-9935', plate: 'KA09 RT 7788', issue: 'Vendor name mismatch: different GST holder', severity: 'MEDIUM' },
];

const sidebarItems = [
  { id: 'feed', label: 'Live Feed', icon: Activity },
  { id: 'heatmap', label: 'Dock Heatmap', icon: LayoutGrid },
  { id: 'tracker', label: 'Truck Tracker', icon: Truck },
  { id: 'reports', label: 'Reports', icon: FileBarChart },
];

const dockData = [
  { id: 'D-1', status: 'ACTIVE', truck: 'GJ05 AB 1234', util: 95 },
  { id: 'D-2', status: 'PENDING', truck: 'DL10 YA 8821', util: 70 },
  { id: 'D-3', status: 'ACTIVE', truck: 'RJ14 WX 3310', util: 88 },
  { id: 'D-4', status: 'IN TRANSIT', truck: 'MH43 KL 9982', util: 60 },
  { id: 'D-5', status: 'IDLE', truck: '—', util: 0 },
  { id: 'D-6', status: 'ACTIVE', truck: 'MH19 ZN 2211', util: 100 },
  { id: 'D-7', status: 'PENDING', truck: 'MH04 EZ 4455', util: 45 },
  { id: 'D-8', status: 'IDLE', truck: '—', util: 0 },
  { id: 'D-9', status: 'IN TRANSIT', truck: 'MH12 PQ 6677', util: 75 },
];

const AuthorityDashboard = () => {
  const { mismatches: liveMismatches = [] } = useSocket();
  const showToast = useToast();
  const [activeView, setActiveView] = useState('feed');
  const [resolvedMismatch, setResolvedMismatch] = useState([]);

  // KPI countup
  const [kpi1, setKpi1] = useState(0);
  const [kpi2, setKpi2] = useState(0);
  const [kpi3, setKpi3] = useState(0);
  const [kpi4, setKpi4] = useState(0);

  useEffect(() => {
    const steps = 60;
    let step = 0;
    const interval = setInterval(() => {
      step++;
      setKpi1(Math.floor(247 * (step / steps)));
      setKpi2(Math.floor(18 * (step / steps)));
      setKpi3(Math.floor(3 * (step / steps)));
      setKpi4(Math.floor(7900 * (step / steps)));
      if (step >= steps) clearInterval(interval);
    }, 1500 / steps);
    return () => clearInterval(interval);
  }, []);

  const allMismatches = fixedMismatches.filter(m => !resolvedMismatch.includes(m.id));

  const handleApprove = (id) => {
    setResolvedMismatch(prev => [...prev, id]);
    showToast(`Mismatch ${id} approved — truck cleared for entry.`, 'success');
  };

  const handleReassign = (id) => {
    showToast(`Dock reassignment request sent for ${id}.`, 'info');
  };

  const handleExport = () => {
    showToast('Generating PDF report...', 'info');
    setTimeout(() => showToast('Report exported successfully.', 'success'), 2000);
  };

  return (
    <div className="min-h-screen bg-[#080C14] text-[#E8F0FE] flex flex-col">
      {/* Custom Navbar with AUTHORITY badge */}
      <nav className="h-16 w-full border-b border-[#1E2D45] flex items-center justify-between px-6 border-t-2 border-t-[#0DD9B0] sticky top-0 z-50 bg-[#080C14]">
        <div className="text-xl font-bold tracking-tight">
          <span className="text-[#E8F0FE]">Logi</span>
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#F59E0B] to-[#0DD9B0]">Vision</span>
        </div>
        <div className="hidden md:flex items-center gap-2 text-[#6B7FA8] text-sm">
          <span className="w-2 h-2 rounded-full bg-[#0DD9B0] animate-pulse"></span>
          JNPT Hub — Panvel
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center px-3 py-1 rounded-sm text-[11px] font-mono-data bg-[#F59E0B]/20 text-[#F59E0B] border border-[#F59E0B]/50 font-bold tracking-wider">
            AUTHORITY
          </span>
          <button onClick={() => { localStorage.clear(); sessionStorage.clear(); window.location.href = '/login'; }} className="text-[#6B7FA8] hover:text-[#F43F5E] transition-colors text-sm">
            Logout
          </button>
        </div>
      </nav>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className="w-[220px] min-h-full bg-[#0D1421] border-r border-[#1E2D45] flex flex-col hidden md:flex">
          <div className="py-6 px-3 flex flex-col gap-1">
            {sidebarItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setActiveView(item.id)}
                className={`flex items-center gap-3 px-4 py-3 rounded-md transition-all text-sm font-medium w-full text-left border-l-[3px] ${activeView === item.id
                    ? 'text-[#F59E0B] bg-[#F59E0B10] border-[#F59E0B]'
                    : 'text-[#6B7FA8] hover:bg-[#1A2235] hover:text-[#E8F0FE] border-transparent'
                  }`}
              >
                <item.icon size={18} />
                {item.label}
              </button>
            ))}
          </div>
          <div className="mt-auto p-4 border-t border-[#1E2D45] text-xs text-[#6B7FA8] font-mono-data">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 bg-[#0DD9B0] rounded-full animate-pulse-slow"></span>
              SYS: ONLINE
            </div>
            <div className="mt-1 text-[#0DD9B0] flex items-center gap-2">
              <span className="w-1.5 h-1.5 bg-[#0DD9B0] rounded-full animate-pulse-slow"></span>
              SOCKET.IO CONNECTED
            </div>
            <div className="mt-2 text-[10px] opacity-50">LogiVision v2.4.1</div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto p-6">

          {/* LIVE FEED VIEW */}
          {activeView === 'feed' && (
            <div className="space-y-6 animate-fade-in">
              <div className="flex justify-between items-center">
                <h1 className="text-xl font-bold text-[#E8F0FE]">Live Gate Feed</h1>
                <button onClick={handleExport} className="flex items-center gap-2 px-4 py-2 border border-[#1E2D45] text-[#6B7FA8] hover:text-[#F59E0B] hover:border-[#F59E0B] rounded transition-colors text-sm font-bold">
                  <Download size={16} /> EXPORT REPORT
                </button>
              </div>

              {/* KPI Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'TRUCKS TODAY', val: kpi1, color: 'text-[#F59E0B]', border: 'border-t-[#F59E0B]' },
                  { label: 'AVG GATE TIME', val: `${kpi2}s`, color: 'text-[#0DD9B0]', border: 'border-t-[#0DD9B0]' },
                  { label: 'LIVE QUEUE', val: kpi3, color: 'text-[#38BDF8]', border: 'border-t-[#38BDF8]', live: true },
                  { label: 'DAILY SAVINGS', val: `₹${kpi4.toLocaleString()}`, color: 'text-[#F59E0B]', border: 'border-t-[#F59E0B]' },
                ].map((kpi, i) => (
                  <div key={i} className={`bg-[#111827] border border-[#1E2D45] border-t-[3px] ${kpi.border} rounded-md p-5`}>
                    <div className="text-xs font-bold text-[#6B7FA8] uppercase tracking-wider mb-2 flex items-center gap-2">
                      {kpi.label}
                      {kpi.live && <span className="w-2 h-2 rounded-full bg-[#38BDF8] animate-pulse"></span>}
                    </div>
                    <div className={`text-3xl font-mono-data font-bold ${kpi.color}`}>{kpi.val}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                {/* Live Truck Feed */}
                <div className="xl:col-span-2 bg-[#111827] border border-[#1E2D45] rounded-md overflow-hidden">
                  <div className="p-4 border-b border-[#1E2D45] bg-[#0D1421] flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-[#0DD9B0] animate-pulse"></div>
                    <span className="font-bold text-sm tracking-wider">LIVE TRUCK FEED</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#0D1421] border-b border-[#1E2D45]">
                        <tr className="text-[#6B7FA8] font-bold tracking-wider uppercase">
                          <th className="px-4 py-3">PLATE</th>
                          <th className="px-4 py-3">VENDOR</th>
                          <th className="px-4 py-3">CARGO</th>
                          <th className="px-4 py-3">WEIGHT</th>
                          <th className="px-4 py-3">ETA</th>
                          <th className="px-4 py-3">DOCK</th>
                          <th className="px-4 py-3">STATUS</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1E2D45]">
                        {fixedFeed.map(row => (
                          <tr key={row.id} className="hover:bg-[#1A2235] transition-colors">
                            <td className="px-4 py-3 font-mono-data font-bold text-[#E8F0FE]">{row.plate}</td>
                            <td className="px-4 py-3 text-[#E8F0FE]">{row.vendor}</td>
                            <td className="px-4 py-3 text-[#6B7FA8]">{row.cargo}</td>
                            <td className="px-4 py-3 font-mono-data text-[#6B7FA8]">{row.weight}</td>
                            <td className="px-4 py-3 font-mono-data text-[#0DD9B0] font-bold">{row.eta}</td>
                            <td className="px-4 py-3 font-mono-data font-bold text-[#F59E0B]">{row.dock}</td>
                            <td className="px-4 py-3"><StatusPill status={row.status} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Mismatch Alerts */}
                <div className="bg-[#111827] border border-[#1E2D45] rounded-md overflow-hidden">
                  <div className="p-4 border-b border-[#F43F5E]/40 bg-[#0D1421] flex items-center gap-2">
                    <AlertTriangle size={16} className="text-[#F43F5E]" />
                    <span className="font-bold text-sm tracking-wider text-[#F43F5E]">MISMATCH ALERTS</span>
                    <span className="ml-auto bg-[#F43F5E] text-white text-[10px] font-bold px-2 py-0.5 rounded-sm font-mono-data">{allMismatches.length}</span>
                  </div>
                  <div className="p-4 space-y-3">
                    {allMismatches.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-8 text-[#6B7FA8]">
                        <CheckCircle size={32} className="mb-2 text-[#0DD9B0]" />
                        <p className="text-sm font-bold">All cleared</p>
                      </div>
                    ) : (
                      allMismatches.map(m => (
                        <div key={m.id} className="bg-[#0D1421] border border-[#F43F5E]/30 rounded-md p-3">
                          <div className="flex items-start justify-between mb-1">
                            <span className="font-mono-data text-xs font-bold text-[#F43F5E]">{m.id}</span>
                            <span className={`text-[10px] font-mono-data font-bold px-1.5 py-0.5 rounded ${m.severity === 'CRITICAL' ? 'bg-[#F43F5E] text-white' : m.severity === 'HIGH' ? 'bg-[#F59E0B] text-black' : 'bg-[#1E2D45] text-[#6B7FA8]'
                              }`}>{m.severity}</span>
                          </div>
                          <div className="text-xs text-[#6B7FA8] mb-1">{m.challanId} • {m.plate}</div>
                          <div className="text-xs text-[#E8F0FE] mb-3 leading-relaxed">{m.issue}</div>
                          <div className="flex gap-2">
                            <button
                              onClick={() => handleApprove(m.id)}
                              className="flex-1 py-1.5 bg-[#0DD9B0]/20 border border-[#0DD9B0]/50 text-[#0DD9B0] text-xs font-bold rounded hover:bg-[#0DD9B0]/30 transition-colors"
                            >
                              APPROVE
                            </button>
                            <button
                              onClick={() => handleReassign(m.id)}
                              className="flex-1 py-1.5 bg-[#F59E0B]/20 border border-[#F59E0B]/50 text-[#F59E0B] text-xs font-bold rounded hover:bg-[#F59E0B]/30 transition-colors"
                            >
                              REASSIGN DOCK
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Throughput Chart */}
              <div className="bg-[#111827] border border-[#1E2D45] rounded-md p-5">
                <div className="flex items-center gap-2 mb-5">
                  <Activity size={18} className="text-[#F59E0B]" />
                  <span className="font-bold tracking-wider text-[#E8F0FE]">GATE THROUGHPUT TODAY</span>
                </div>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={chartData} barSize={28}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E2D45" vertical={false} />
                    <XAxis dataKey="time" tick={{ fill: '#6B7FA8', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#6B7FA8', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ background: '#0D1421', border: '1px solid #1E2D45', color: '#E8F0FE', borderRadius: 4 }} cursor={{ fill: '#1A2235' }} />
                    <Bar dataKey="trucks" fill="#F59E0B" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* DOCK HEATMAP VIEW */}
          {activeView === 'heatmap' && (
            <div className="space-y-6 animate-fade-in">
              <h1 className="text-xl font-bold text-[#E8F0FE]">Dock Heatmap</h1>
              <div className="grid grid-cols-3 md:grid-cols-5 gap-4">
                {dockData.map(dock => (
                  <div key={dock.id} className={`bg-[#111827] border rounded-md p-4 text-center ${dock.status === 'ACTIVE' ? 'border-[#0DD9B0]' :
                      dock.status === 'PENDING' ? 'border-[#F59E0B]' :
                        dock.status === 'IN TRANSIT' ? 'border-[#38BDF8]' :
                          'border-[#1E2D45]'
                    }`}>
                    <div className="text-xl font-mono-data font-bold text-[#E8F0FE] mb-1">{dock.id}</div>
                    <div className="text-xs text-[#6B7FA8] mb-2 font-mono-data truncate">{dock.truck}</div>
                    <div className={`text-xs font-bold mb-2 ${dock.status === 'ACTIVE' ? 'text-[#0DD9B0]' :
                        dock.status === 'IDLE' ? 'text-[#6B7FA8]' :
                          dock.status === 'PENDING' ? 'text-[#F59E0B]' : 'text-[#38BDF8]'
                      }`}>{dock.status}</div>
                    <div className="w-full bg-[#1E2D45] rounded-full h-1.5">
                      <div className={`h-1.5 rounded-full ${dock.util > 80 ? 'bg-[#F43F5E]' : dock.util > 50 ? 'bg-[#F59E0B]' : 'bg-[#0DD9B0]'
                        }`} style={{ width: `${dock.util}%` }}></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TRUCK TRACKER VIEW */}
          {activeView === 'tracker' && (
            <div className="space-y-6 animate-fade-in">
              <h1 className="text-xl font-bold text-[#E8F0FE]">Truck Tracker</h1>

              {/* Leaflet Map */}
              <div className="relative rounded-md overflow-hidden border border-[#1E2D45]" style={{ height: '450px' }}>
                <MapContainer
                  center={[18.9543, 72.9458]}
                  zoom={11}
                  style={{ height: '100%', width: '100%', background: '#080C14' }}
                  zoomControl={false}
                  attributionControl={false}
                >
                  <TileLayer url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" />
                  {[
                    { plate: 'MH12 XX 4421', lat: 18.9612, lng: 72.9387, status: 'VERIFIED', cargo: 'Electronics', vendor: 'Sai Logistics', weight: '14.2T', eta: '14:30' },
                    { plate: 'MH40 AK 7782', lat: 18.9334, lng: 72.9621, status: 'MISMATCH', cargo: 'FMCG', vendor: 'Reliance Industries', weight: '8.5T', eta: '15:00' },
                    { plate: 'GJ05 BZ 1190', lat: 18.9743, lng: 73.0012, status: 'PENDING', cargo: 'Auto Parts', vendor: 'Maruti Udyog Ltd', weight: '12.0T', eta: '15:30' },
                    { plate: 'MH04 CX 8834', lat: 18.9089, lng: 72.9234, status: 'VERIFIED', cargo: 'Pharma', vendor: 'Cipla Logistics', weight: '6.8T', eta: '16:00' },
                    { plate: 'KA09 RR 3312', lat: 19.0123, lng: 72.9876, status: 'PENDING', cargo: 'Textiles', vendor: 'Raymond Transport', weight: '9.2T', eta: '16:30' },
                    { plate: 'MH43 PQ 5567', lat: 18.9456, lng: 73.0234, status: 'VERIFIED', cargo: 'Steel Coils', vendor: 'JSW Steel', weight: '18.5T', eta: '17:00' },
                  ].map((t, i) => (
                    <Marker
                      key={i}
                      position={[t.lat, t.lng]}
                      icon={L.divIcon({
                        className: '',
                        html: `<div style="width:20px;height:20px;background:#F59E0B;border-radius:50%;border:2px solid #D97706;box-shadow:0 0 12px rgba(245,158,11,0.5);display:flex;align-items:center;justify-content:center"><svg width='10' height='10' viewBox='0 0 24 24' fill='none' stroke='#000' stroke-width='3' stroke-linecap='round'><rect x='1' y='3' width='15' height='13' rx='2'/><path d='M16 8h4l3 5v4h-7V8z'/><circle cx='5.5' cy='18.5' r='2.5'/><circle cx='18.5' cy='18.5' r='2.5'/></svg></div>`,
                        iconSize: [20, 20],
                        iconAnchor: [10, 10],
                      })}
                    >
                      <Popup>
                        <div style={{ background: '#111827', border: '1px solid #F59E0B', borderRadius: '6px', padding: '12px', minWidth: '200px', color: '#E8F0FE', fontFamily: 'JetBrains Mono, monospace' }}>
                          <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '8px', color: '#E8F0FE' }}>{t.plate}</div>
                          <div style={{ fontSize: '11px', color: '#6B7FA8', marginBottom: '4px' }}>{t.vendor}</div>
                          <div style={{ fontSize: '11px', color: '#6B7FA8', marginBottom: '4px' }}>Cargo: <span style={{ color: '#E8F0FE' }}>{t.cargo}</span></div>
                          <div style={{ fontSize: '11px', color: '#6B7FA8', marginBottom: '4px' }}>Weight: <span style={{ color: '#E8F0FE' }}>{t.weight}</span></div>
                          <div style={{ fontSize: '11px', color: '#6B7FA8', marginBottom: '8px' }}>ETA: <span style={{ color: '#0DD9B0', fontWeight: 700 }}>{t.eta}</span></div>
                          <div style={{
                            display: 'inline-block', padding: '2px 8px', borderRadius: '3px', fontSize: '10px', fontWeight: 700, letterSpacing: '0.05em',
                            background: t.status === 'VERIFIED' ? 'rgba(13,217,176,0.15)' : t.status === 'MISMATCH' ? 'rgba(244,63,94,0.15)' : 'rgba(245,158,11,0.15)',
                            color: t.status === 'VERIFIED' ? '#0DD9B0' : t.status === 'MISMATCH' ? '#F43F5E' : '#F59E0B',
                            border: `1px solid ${t.status === 'VERIFIED' ? '#0DD9B0' : t.status === 'MISMATCH' ? '#F43F5E' : '#F59E0B'}`
                          }}>{t.status}</div>
                        </div>
                      </Popup>
                    </Marker>
                  ))}
                </MapContainer>

                {/* Live Stats Overlay */}
                <div className="absolute top-4 right-4 bg-[#111827] border border-[#F59E0B] rounded-md p-3 z-[1000] shadow-lg" style={{ minWidth: '180px' }}>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="w-2 h-2 rounded-full bg-[#0DD9B0] animate-pulse"></span>
                    <span className="text-xs font-bold text-[#6B7FA8] uppercase tracking-wider">Live Tracking</span>
                  </div>
                  <div className="text-sm text-[#E8F0FE] font-mono-data mb-1">6 trucks en route</div>
                  <div className="text-xs text-[#F59E0B] font-mono-data mb-1">2 arriving within 30 min</div>
                  <div className="text-xs text-[#F43F5E] font-mono-data">1 MISMATCH flagged</div>
                </div>
              </div>

              {/* Inbound Trucks Table */}
              <div className="bg-[#111827] border border-[#1E2D45] rounded-md overflow-hidden">
                <div className="p-4 border-b border-[#1E2D45] bg-[#0D1421] flex items-center gap-2">
                  <Truck size={16} className="text-[#F59E0B]" />
                  <span className="font-bold text-sm tracking-wider text-[#E8F0FE]">INBOUND TRUCKS</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#0D1421] border-b border-[#1E2D45]">
                      <tr className="text-[#6B7FA8] font-bold tracking-wider uppercase">
                        <th className="px-4 py-3">PLATE</th>
                        <th className="px-4 py-3">VENDOR</th>
                        <th className="px-4 py-3">CARGO</th>
                        <th className="px-4 py-3">WEIGHT</th>
                        <th className="px-4 py-3">CURRENT LOCATION</th>
                        <th className="px-4 py-3">ETA</th>
                        <th className="px-4 py-3">STATUS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E2D45]">
                      {[
                        { plate: 'MH12 XX 4421', vendor: 'Sai Logistics', cargo: 'Electronics', weight: '14.2T', loc: 'JNPT Gate 2', eta: '14:30', status: 'VERIFIED' },
                        { plate: 'MH40 AK 7782', vendor: 'Reliance Industries', cargo: 'FMCG', weight: '8.5T', loc: 'Panvel Bypass', eta: '15:00', status: 'MISMATCH' },
                        { plate: 'GJ05 BZ 1190', vendor: 'Maruti Udyog Ltd', cargo: 'Auto Parts', weight: '12.0T', loc: 'NH-48 near Khopoli', eta: '15:30', status: 'PENDING' },
                        { plate: 'MH04 CX 8834', vendor: 'Cipla Logistics', cargo: 'Pharma', weight: '6.8T', loc: 'Nhava Sheva Rd', eta: '16:00', status: 'VERIFIED' },
                        { plate: 'KA09 RR 3312', vendor: 'Raymond Transport', cargo: 'Textiles', weight: '9.2T', loc: 'Vashi Toll Bridge', eta: '16:30', status: 'PENDING' },
                        { plate: 'MH43 PQ 5567', vendor: 'JSW Steel', cargo: 'Steel Coils', weight: '18.5T', loc: 'Uran Connector Rd', eta: '17:00', status: 'VERIFIED' },
                      ].map((row, i) => (
                        <tr key={i} className="hover:bg-[#1A2235] transition-colors">
                          <td className="px-4 py-3 font-mono-data font-bold text-[#E8F0FE]">{row.plate}</td>
                          <td className="px-4 py-3 text-[#E8F0FE]">{row.vendor}</td>
                          <td className="px-4 py-3 text-[#6B7FA8]">{row.cargo}</td>
                          <td className="px-4 py-3 font-mono-data text-[#E8F0FE]">{row.weight}</td>
                          <td className="px-4 py-3 text-[#0DD9B0] font-mono-data">{row.loc}</td>
                          <td className="px-4 py-3 font-mono-data text-[#F59E0B] font-bold">{row.eta}</td>
                          <td className="px-4 py-3"><StatusPill status={row.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* REPORTS VIEW */}
          {activeView === 'reports' && (
            <div className="space-y-6 animate-fade-in">
              <div className="flex justify-between items-center">
                <h1 className="text-xl font-bold text-[#E8F0FE]">Reports</h1>
                <button onClick={handleExport} className="flex items-center gap-2 px-4 py-2 bg-[#F59E0B] text-black font-bold rounded text-sm">
                  <Download size={16} /> EXPORT PDF
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {[
                  { title: 'Daily Summary Report', date: 'Mar 11, 2026', size: '2.4 MB', status: 'READY' },
                  { title: 'Mismatch Audit Log', date: 'Mar 11, 2026', size: '1.1 MB', status: 'READY' },
                  { title: 'Gate Performance Metrics', date: 'Mar 10, 2026', size: '3.8 MB', status: 'READY' },
                  { title: 'Dock Utilization Report', date: 'Mar 10, 2026', size: '1.9 MB', status: 'READY' },
                ].map((report, i) => (
                  <div key={i} className="bg-[#111827] border border-[#1E2D45] rounded-md p-5 flex items-center justify-between hover:border-[#F59E0B] transition-colors">
                    <div>
                      <div className="font-bold text-[#E8F0FE] mb-1">{report.title}</div>
                      <div className="text-xs text-[#6B7FA8] font-mono-data">{report.date} • {report.size}</div>
                    </div>
                    <button onClick={handleExport} className="flex items-center gap-2 px-3 py-2 border border-[#1E2D45] text-[#6B7FA8] hover:text-[#F59E0B] hover:border-[#F59E0B] rounded text-xs font-bold transition-colors">
                      <Download size={14} /> DOWNLOAD
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

        </main>
      </div>
    </div>
  );
};

export default AuthorityDashboard;
