import React, { useState } from 'react';
import StatusPill from '../../components/ui/StatusPill';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Activity, LayoutGrid, Truck, FileBarChart, Users, Settings, Download, AlertTriangle, Edit2, UserX, Database, Wifi, Server, RefreshCw, Trash2, CheckCircle } from 'lucide-react';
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

// Truck data for both warehouses
const truckData = [
  // JNPT Panvel trucks (red markers)
  { id: 1, plate: 'MH12 XX 4421', lat: 18.9612, lng: 72.9387, status: 'VERIFIED', vendor: 'Electronics Ltd', cargo: 'Smart TVs x50', weight: '1,200 kg', warehouse: 'WH-001', lastUpdated: '2026-03-12 11:45' },
  { id: 2, plate: 'MH40 AK 7782', lat: 18.9334, lng: 72.9621, status: 'MISMATCH', vendor: 'FMCG Corporation', cargo: 'Consumer Goods x200', weight: '2,800 kg', warehouse: 'WH-001', lastUpdated: '2026-03-12 10:30' },
  { id: 3, plate: 'GJ05 BZ 1190', lat: 18.9743, lng: 73.0012, status: 'PENDING', vendor: 'Auto Parts India', cargo: 'Engine Parts x100', weight: '950 kg', warehouse: 'WH-001', lastUpdated: '2026-03-12 09:15' },
  { id: 4, plate: 'MH04 CX 8834', lat: 18.9089, lng: 72.9234, status: 'VERIFIED', vendor: 'Pharma Distributors', cargo: 'Medical Supplies x75', weight: '450 kg', warehouse: 'WH-001', lastUpdated: '2026-03-12 12:00' },
  // Nagpur MIHAN trucks (amber markers)
  { id: 5, plate: 'KA09 RR 3312', lat: 21.1458, lng: 79.0882, status: 'PENDING', vendor: 'Textile Mills', cargo: 'Cotton Fabrics x150', weight: '1,800 kg', warehouse: 'WH-002', lastUpdated: '2026-03-12 08:45' },
  { id: 6, plate: 'MH43 PQ 5567', lat: 21.1023, lng: 79.0456, status: 'VERIFIED', vendor: 'Steel Industries', cargo: 'Steel Coils x25', weight: '3,200 kg', warehouse: 'WH-002', lastUpdated: '2026-03-12 11:20' }
];

// Warehouse locations
const warehouseLocations = [
  { id: 'WH-001', name: 'JNPT Hub Panvel', lat: 18.9543, lng: 72.9458 },
  { id: 'WH-002', name: 'Nagpur MIHAN', lat: 21.1458, lng: 79.0453 }
];

const fixedFeed = [
  { id: 'CH-9921', plate: 'MH43 KL 9982', vendor: 'Tata Steel Ltd', cargo: 'HR Coils 4T', weight: '4,000 kg', eta: '14:30', dock: 'D-4', status: 'IN TRANSIT' },
  { id: 'CH-9922', plate: 'GJ05 AB 1234', vendor: 'Reliance Industries', cargo: 'HDPE Granules', weight: '2,800 kg', eta: '15:00', dock: 'D-1', status: 'VERIFIED' },
  { id: 'CH-9923', plate: 'MH04 EZ 4455', vendor: 'Bajaj Electricals', cargo: 'Lighting Fixtures', weight: '1,200 kg', eta: '15:30', dock: 'D-7', status: 'PENDING' },
  { id: 'CH-9924', plate: 'DL10 YA 8821', vendor: 'Hindustan Unilever', cargo: 'FMCG Pallets x20', weight: '3,500 kg', eta: '16:00', dock: 'D-2', status: 'MISMATCH' },
  { id: 'CH-9925', plate: 'MH12 PQ 6677', vendor: 'ACC Cement Ltd', cargo: 'Cement Bags 50kg', weight: '8,200 kg', eta: '16:15', dock: 'D-9', status: 'IN TRANSIT' },
  { id: 'CH-9926', plate: 'RJ14 WX 3310', vendor: 'Godrej Industries', cargo: 'Consumer Goods', weight: '2,100 kg', eta: '16:45', dock: 'D-3', status: 'VERIFIED' },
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

const allUsers = [
  { id: 1, name: 'Priya Menon', email: 'priya.menon@logivision.in', role: 'AUTHORITY', warehouse: 'JNPT Hub', status: 'ACTIVE' },
  { id: 2, name: 'Rohit Sharma', email: 'rohit.sharma@logivision.in', role: 'WAREHOUSE_MANAGER', warehouse: 'JNPT Hub', status: 'ACTIVE' },
  { id: 3, name: 'Suresh Gupta', email: 'suresh.gupta@logivision.in', role: 'WAREHOUSE_MANAGER', warehouse: 'Nagpur MIHAN', status: 'ACTIVE' },
  { id: 4, name: 'Kavita Rao', email: 'kavita.rao@logivision.in', role: 'GUARD', warehouse: 'JNPT Hub', status: 'ACTIVE' },
  { id: 5, name: 'Mohammed Ali', email: 'mohammed.ali@logivision.in', role: 'GUARD', warehouse: 'Nagpur MIHAN', status: 'INACTIVE' },
  { id: 6, name: 'Anjali Singh', email: 'anjali.singh@logivision.in', role: 'DRIVER', warehouse: 'JNPT Hub', status: 'ACTIVE' },
  { id: 7, name: 'Vikram Desai', email: 'vikram.desai@logivision.in', role: 'DRIVER', warehouse: 'Pune Distribution', status: 'ACTIVE' },
  { id: 8, name: 'Neeraj Kumar', email: 'neeraj.kumar@logivision.in', role: 'ADMIN', warehouse: 'ALL SITES', status: 'ACTIVE' },
];

const sidebarItems = [
  { id: 'feed', label: 'Live Feed', icon: Activity },
  { id: 'heatmap', label: 'Dock Heatmap', icon: LayoutGrid },
  { id: 'tracker', label: 'Truck Tracker', icon: Truck },
  { id: 'reports', label: 'Reports', icon: FileBarChart },
  { id: 'users', label: 'User Management', icon: Users },
  { id: 'settings', label: 'System Settings', icon: Settings },
];

const roleColors = {
  AUTHORITY: 'text-[#F59E0B] bg-[#F59E0B]/10 border-[#F59E0B]/30',
  WAREHOUSE_MANAGER: 'text-[#38BDF8] bg-[#38BDF8]/10 border-[#38BDF8]/30',
  GUARD: 'text-[#0DD9B0] bg-[#0DD9B0]/10 border-[#0DD9B0]/30',
  DRIVER: 'text-purple-400 bg-purple-400/10 border-purple-400/30',
  ADMIN: 'text-[#F43F5E] bg-[#F43F5E]/10 border-[#F43F5E]/30',
};

const AdminDashboard = () => {
  const [activeView, setActiveView] = useState('feed');
  const [showEditToast, setShowEditToast] = useState('');
  const [deactivatedUsers, setDeactivatedUsers] = useState([]);

  const showToast = (msg) => {
    setShowEditToast(msg);
    setTimeout(() => setShowEditToast(''), 3000);
  };

  const handleExport = () => showToast('Report exported successfully.');
  const handleEdit = (name) => showToast(`Opening editor for ${name}...`);
  const handleDeactivate = (id, name) => {
    setDeactivatedUsers(prev => prev.includes(id) ? prev.filter(u => u !== id) : [...prev, id]);
    showToast(`${name} ${deactivatedUsers.includes(id) ? 'reactivated' : 'deactivated'}.`);
  };

  return (
    <div className="min-h-screen bg-[#080C14] text-[#E8F0FE] flex flex-col">
      {/* Navbar with RED ADMIN badge */}
      <nav className="h-16 w-full border-b border-[#1E2D45] flex items-center justify-between px-6 border-t-2 border-t-[#F43F5E] sticky top-0 z-50 bg-[#080C14]">
        <div className="text-xl font-bold tracking-tight">
          <span className="text-[#E8F0FE]">Logi</span>
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#F59E0B] to-[#0DD9B0]">Vision</span>
        </div>
        <div className="hidden md:flex items-center gap-2 text-[#6B7FA8] text-sm">
          <span className="w-2 h-2 rounded-full bg-[#F43F5E] animate-pulse"></span>
          ALL SITES — ADMIN ACCESS
        </div>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center px-3 py-1 rounded-sm text-[11px] font-mono-data bg-[#F43F5E]/20 text-[#F43F5E] border border-[#F43F5E]/50 font-bold tracking-wider">
            ADMIN
          </span>
          <button onClick={() => { localStorage.clear(); sessionStorage.clear(); window.location.href = '/login'; }} className="text-[#6B7FA8] hover:text-[#F43F5E] transition-colors text-sm">
            Logout
          </button>
        </div>
      </nav>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className="w-[220px] min-h-full bg-[#0D1421] border-r border-[#1E2D45] flex flex-col hidden md:flex shrink-0">
          <div className="py-6 px-3 flex flex-col gap-1">
            {sidebarItems.map((item) => (
              <button
                key={item.id}
                onClick={() => setActiveView(item.id)}
                className={`flex items-center gap-3 px-4 py-3 rounded-md transition-all text-sm font-medium w-full text-left border-l-[3px] ${
                  activeView === item.id
                    ? 'text-[#F43F5E] bg-[#F43F5E15] border-[#F43F5E]'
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
              <span className="w-1.5 h-1.5 bg-[#F43F5E] rounded-full animate-pulse-slow"></span>
              SYS: ADMIN MODE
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
                <h1 className="text-xl font-bold text-[#E8F0FE]">Live Gate Feed <span className="text-xs text-[#F43F5E] font-mono-data ml-2 border border-[#F43F5E]/30 px-2 py-0.5 rounded">ADMIN VIEW</span></h1>
                <button onClick={handleExport} className="flex items-center gap-2 px-4 py-2 border border-[#1E2D45] text-[#6B7FA8] hover:text-[#F43F5E] hover:border-[#F43F5E] rounded transition-colors text-sm font-bold">
                  <Download size={16} /> EXPORT
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'TRUCKS TODAY', val: '247', color: 'text-[#F59E0B]', border: 'border-t-[#F59E0B]' },
                  { label: 'AVG GATE TIME', val: '18s', color: 'text-[#0DD9B0]', border: 'border-t-[#0DD9B0]' },
                  { label: 'LIVE QUEUE', val: '3', color: 'text-[#38BDF8]', border: 'border-t-[#38BDF8]', live: true },
                  { label: 'DAILY SAVINGS', val: '₹7,900', color: 'text-[#F59E0B]', border: 'border-t-[#F59E0B]' },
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
              <div className="bg-[#111827] border border-[#1E2D45] rounded-md overflow-hidden">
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
              <div className="bg-[#111827] border border-[#1E2D45] rounded-md p-5">
                <div className="flex items-center gap-2 mb-5">
                  <Activity size={18} className="text-[#F43F5E]" />
                  <span className="font-bold tracking-wider text-[#E8F0FE]">GATE THROUGHPUT TODAY</span>
                </div>
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={chartData} barSize={24}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1E2D45" vertical={false} />
                    <XAxis dataKey="time" tick={{ fill: '#6B7FA8', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#6B7FA8', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ background: '#0D1421', border: '1px solid #1E2D45', color: '#E8F0FE', borderRadius: 4 }} cursor={{ fill: '#1A2235' }} />
                    <Bar dataKey="trucks" fill="#F43F5E" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* DOCK HEATMAP */}
          {activeView === 'heatmap' && (
            <div className="space-y-6 animate-fade-in">
              <h1 className="text-xl font-bold text-[#E8F0FE]">Dock Heatmap <span className="text-xs text-[#F43F5E] font-mono-data ml-2 border border-[#F43F5E]/30 px-2 py-0.5 rounded">ADMIN VIEW</span></h1>
              <div className="grid grid-cols-3 md:grid-cols-5 gap-4">
                {dockData.map(dock => (
                  <div key={dock.id} className={`bg-[#111827] border rounded-md p-4 text-center ${
                    dock.status === 'ACTIVE' ? 'border-[#0DD9B0]' :
                    dock.status === 'PENDING' ? 'border-[#F59E0B]' :
                    dock.status === 'IN TRANSIT' ? 'border-[#38BDF8]' :
                    'border-[#1E2D45]'
                  }`}>
                    <div className="text-xl font-mono-data font-bold text-[#E8F0FE] mb-1">{dock.id}</div>
                    <div className="text-xs text-[#6B7FA8] mb-2 font-mono-data truncate">{dock.truck}</div>
                    <div className={`text-xs font-bold mb-2 ${
                      dock.status === 'ACTIVE' ? 'text-[#0DD9B0]' :
                      dock.status === 'IDLE' ? 'text-[#6B7FA8]' :
                      dock.status === 'PENDING' ? 'text-[#F59E0B]' : 'text-[#38BDF8]'
                    }`}>{dock.status}</div>
                    <div className="w-full bg-[#1E2D45] rounded-full h-1.5">
                      <div className={`h-1.5 rounded-full ${dock.util > 80 ? 'bg-[#F43F5E]' : dock.util > 50 ? 'bg-[#F59E0B]' : 'bg-[#0DD9B0]'}`} style={{ width: `${dock.util}%` }}></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TRUCK TRACKER */}
          {activeView === 'tracker' && (
            <div className="space-y-6 animate-fade-in">
              <h1 className="text-xl font-bold text-[#E8F0FE]">Truck Tracker <span className="text-xs text-[#F43F5E] font-mono-data ml-2 border border-[#F43F5E]/30 px-2 py-0.5 rounded">ADMIN VIEW</span></h1>
              
              {/* Map Container */}
              <div className="bg-[#111827] border border-[#1E2D45] rounded-md h-[450px] relative overflow-hidden">
                {/* Top Left Overlay - Admin Stats */}
                <div className="absolute top-4 left-4 z-10 bg-[#111827] border-2 border-[#F43F5E] px-4 py-2 rounded-lg shadow-lg">
                  <div className="text-xs font-bold text-[#F43F5E] mb-1">ADMIN — LIVE TRACKING</div>
                  <div className="text-sm text-[#E8F0FE] font-mono">{truckData.length} trucks en route</div>
                  <div className="flex items-center gap-4 mt-2">
                    <div className="text-sm text-[#0DD9B0]">2 sites active</div>
                    <div className="flex items-center gap-1">
                      <div className="w-2 h-2 rounded-full bg-[#F43F5E] animate-pulse"></div>
                      <div className="text-sm text-[#F43F5E] font-bold">1 MISMATCH flagged</div>
                    </div>
                  </div>
                </div>
                
                {/* Top Right Overlay - Legend */}
                <div className="absolute top-4 right-4 z-10 bg-[#111827] border border-[#1E2D45] px-4 py-2 rounded-lg shadow-lg">
                  <div className="text-xs font-bold text-[#6B7FA8] mb-2 uppercase tracking-wider">Legend</div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-[#F43F5E] border border-white"></div>
                      <div className="text-xs text-[#E8F0FE]">JNPT Panvel ({truckData.filter(t => t.warehouse === 'WH-001').length} trucks)</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-[#F59E0B] border border-white"></div>
                      <div className="text-xs text-[#E8F0FE]">Nagpur MIHAN ({truckData.filter(t => t.warehouse === 'WH-002').length} trucks)</div>
                    </div>
                  </div>
                </div>
                
                {/* Leaflet Map */}
                <MapContainer 
                  center={[19.7515, 75.7139]} 
                  zoom={7} 
                  className="h-full w-full"
                  style={{ height: '450px' }}
                >
                  <TileLayer
                    url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
                  />
                  
                  {/* Warehouse Markers */}
                  {warehouseLocations.map((warehouse) => (
                    <Marker
                      key={warehouse.id}
                      position={[warehouse.lat, warehouse.lng]}
                      icon={L.divIcon({
                        className: 'custom-warehouse-marker',
                        html: `<div class="w-6 h-6 bg-teal-500 border-2 border-white rounded flex items-center justify-center shadow-lg">
                          <span class="text-white text-xs font-bold">${warehouse.id}</span>
                        </div>`,
                        iconSize: [24, 24],
                        iconAnchor: [12, 12]
                      })}
                    >
                      <Popup className="custom-popup">
                        <div className="bg-[#111827] border border-teal-500 rounded p-2 min-w-[150px]">
                          <div className="font-bold text-sm text-[#E8F0FE]">{warehouse.name}</div>
                          <div className="text-xs text-[#6B7FA8] mt-1">{warehouse.lat.toFixed(4)}, {warehouse.lng.toFixed(4)}</div>
                        </div>
                      </Popup>
                    </Marker>
                  ))}
                  
                  {/* Truck Markers */}
                  {truckData.map((truck) => {
                    const isJNPT = truck.warehouse === 'WH-001';
                    const markerColor = isJNPT ? '#F43F5E' : '#F59E0B';
                    
                    return (
                      <Marker
                        key={truck.id}
                        position={[truck.lat, truck.lng]}
                        icon={L.divIcon({
                          className: 'custom-truck-marker',
                          html: `<div class="w-[14px] h-[14px] rounded-full border-2 border-white flex items-center justify-center" style="background-color: ${markerColor}">
                            <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2">
                              <path d="M5 17h14v-6H5v6zm3-4h8v2H8v-2z"/>
                              <path d="M3 11h18l-1-7H4l-1 7z"/>
                              <circle cx="7" cy="19" r="1"/>
                              <circle cx="17" cy="19" r="1"/>
                            </svg>
                          </div>`,
                          iconSize: [14, 14],
                          iconAnchor: [7, 7],
                          popupAnchor: [0, -10]
                        })}
                      >
                        <Popup className="custom-popup">
                          <div className={`bg-[#111827] border rounded p-3 min-w-[200px] border-2`} style={{ borderColor: markerColor }}>
                            <div className="font-bold text-sm mb-2 text-[#E8F0FE] font-mono">{truck.plate}</div>
                            <div className="text-xs text-[#6B7FA8] mb-1">{truck.warehouse} • {truck.vendor}</div>
                            <div className="text-xs text-[#6B7FA8] mb-2">{truck.cargo}</div>
                            <div className="text-xs text-[#6B7FA8] mb-2">{truck.weight}</div>
                            <div className="mb-2">
                              <StatusPill status={truck.status} />
                            </div>
                            <div className="text-xs text-[#6B7FA8] font-mono">Last Updated: {truck.lastUpdated}</div>
                          </div>
                        </Popup>
                      </Marker>
                    );
                  })}
                </MapContainer>
              </div>
              
              {/* Truck Details Table */}
              <div className="bg-[#111827] border border-[#1E2D45] rounded-md overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#0D1421] border-b border-[#1E2D45]">
                      <tr className="text-[#6B7FA8] font-bold tracking-wider uppercase">
                        <th className="px-4 py-3">PLATE</th>
                        <th className="px-4 py-3">WAREHOUSE</th>
                        <th className="px-4 py-3">VENDOR</th>
                        <th className="px-4 py-3">CARGO</th>
                        <th className="px-4 py-3">WEIGHT</th>
                        <th className="px-4 py-3">LOCATION</th>
                        <th className="px-4 py-3">STATUS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E2D45]">
                      {truckData.map((truck) => (
                        <tr key={truck.id} className="hover:bg-[#1A2235] transition-colors">
                          <td className="px-4 py-3 font-mono-data font-bold text-[#E8F0FE]">{truck.plate}</td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-sm text-[10px] font-mono-data font-bold ${
                              truck.warehouse === 'WH-001' ? 'bg-teal-500/20 text-teal-500 border-teal-500/50' : 'bg-amber-500/20 text-amber-500 border-amber-500/50'
                            }`}>
                              {truck.warehouse}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-[#E8F0FE]">{truck.vendor}</td>
                          <td className="px-4 py-3 text-[#6B7FA8]">{truck.cargo}</td>
                          <td className="px-4 py-3 font-mono-data text-[#6B7FA8]">{truck.weight}</td>
                          <td className="px-4 py-3 text-[#6B7FA8]">{truck.lat.toFixed(4)}, {truck.lng.toFixed(4)}</td>
                          <td className="px-4 py-3"><StatusPill status={truck.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* REPORTS */}
          {activeView === 'reports' && (
            <div className="space-y-6 animate-fade-in">
              <div className="flex justify-between items-center">
                <h1 className="text-xl font-bold text-[#E8F0FE]">Reports <span className="text-xs text-[#F43F5E] font-mono-data ml-2 border border-[#F43F5E]/30 px-2 py-0.5 rounded">ADMIN VIEW</span></h1>
                <button onClick={handleExport} className="flex items-center gap-2 px-4 py-2 bg-[#F43F5E] text-white font-bold rounded text-sm">
                  <Download size={16} /> EXPORT ALL
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { title: 'Daily Summary Report', date: 'Mar 11, 2026', size: '2.4 MB' },
                  { title: 'Mismatch Audit Log', date: 'Mar 11, 2026', size: '1.1 MB' },
                  { title: 'Gate Performance Metrics', date: 'Mar 10, 2026', size: '3.8 MB' },
                  { title: 'User Activity Log', date: 'Mar 11, 2026', size: '0.8 MB' },
                  { title: 'System Event Log', date: 'Mar 11, 2026', size: '2.1 MB' },
                  { title: 'Dock Utilization Report', date: 'Mar 10, 2026', size: '1.9 MB' },
                ].map((report, i) => (
                  <div key={i} className="bg-[#111827] border border-[#1E2D45] rounded-md p-4 flex items-center justify-between hover:border-[#F43F5E] transition-colors">
                    <div>
                      <div className="font-bold text-[#E8F0FE] mb-1">{report.title}</div>
                      <div className="text-xs text-[#6B7FA8] font-mono-data">{report.date} • {report.size}</div>
                    </div>
                    <button onClick={handleExport} className="flex items-center gap-1 px-3 py-1.5 border border-[#1E2D45] text-[#6B7FA8] hover:text-[#F43F5E] hover:border-[#F43F5E] rounded text-xs font-bold transition-colors">
                      <Download size={12} /> DL
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* USER MANAGEMENT VIEW */}
          {activeView === 'users' && (
            <div className="space-y-6 animate-fade-in">
              <div className="flex justify-between items-center">
                <h1 className="text-xl font-bold text-[#E8F0FE]">User Management</h1>
                <div className="text-xs font-mono-data text-[#6B7FA8]">{allUsers.length} users across all roles</div>
              </div>
              <div className="bg-[#111827] border border-[#1E2D45] rounded-md overflow-hidden">
                <div className="p-4 border-b border-[#1E2D45] bg-[#0D1421] flex items-center gap-2">
                  <Users size={16} className="text-[#F43F5E]" />
                  <span className="font-bold text-sm tracking-wider">ALL PLATFORM USERS</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#0D1421] border-b border-[#1E2D45]">
                      <tr className="text-[#6B7FA8] font-bold tracking-wider text-xs uppercase">
                        <th className="px-5 py-4">NAME</th>
                        <th className="px-5 py-4">EMAIL</th>
                        <th className="px-5 py-4">ROLE</th>
                        <th className="px-5 py-4">WAREHOUSE</th>
                        <th className="px-5 py-4">STATUS</th>
                        <th className="px-5 py-4">ACTIONS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E2D45]">
                      {allUsers.map(user => {
                        const isDeactivated = deactivatedUsers.includes(user.id);
                        return (
                          <tr key={user.id} className={`hover:bg-[#1A2235] transition-colors ${isDeactivated ? 'opacity-50' : ''}`}>
                            <td className="px-5 py-4 font-bold text-[#E8F0FE]">{user.name}</td>
                            <td className="px-5 py-4 font-mono-data text-xs text-[#6B7FA8]">{user.email}</td>
                            <td className="px-5 py-4">
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-sm text-[10px] font-mono-data font-bold border ${roleColors[user.role] || 'text-[#6B7FA8] bg-[#1A2235] border-[#1E2D45]'}`}>
                                {user.role}
                              </span>
                            </td>
                            <td className="px-5 py-4 text-[#6B7FA8] text-xs">{user.warehouse}</td>
                            <td className="px-5 py-4">
                              <StatusPill status={isDeactivated ? 'OFFLINE' : user.status === 'ACTIVE' ? 'VERIFIED' : 'PENDING'} />
                            </td>
                            <td className="px-5 py-4">
                              <div className="flex gap-2">
                                <button
                                  onClick={() => handleEdit(user.name)}
                                  className="flex items-center gap-1 px-3 py-1.5 bg-[#F59E0B]/20 border border-[#F59E0B]/50 text-[#F59E0B] rounded text-xs font-bold hover:bg-[#F59E0B]/30 transition-colors"
                                >
                                  <Edit2 size={12} /> Edit
                                </button>
                                <button
                                  onClick={() => handleDeactivate(user.id, user.name)}
                                  className="flex items-center gap-1 px-3 py-1.5 border border-[#F43F5E]/50 text-[#F43F5E] rounded text-xs font-bold hover:bg-[#F43F5E]/10 transition-colors"
                                >
                                  <UserX size={12} /> {isDeactivated ? 'Reactivate' : 'Deactivate'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* SYSTEM SETTINGS VIEW */}
          {activeView === 'settings' && (
            <div className="space-y-6 animate-fade-in">
              <h1 className="text-xl font-bold text-[#E8F0FE]">System Settings</h1>

              {/* Service Status Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    name: 'MongoDB',
                    icon: Database,
                    status: 'CONNECTED',
                    detail: 'mongodb+srv://logivision:****@cluster0.jnpt.mongodb.net',
                    color: 'text-[#0DD9B0]',
                    border: 'border-[#0DD9B0]/30',
                  },
                  {
                    name: 'Redis Cache',
                    icon: Server,
                    status: 'CONNECTED',
                    detail: 'redis://cache.internal:6379 — 47 keys active',
                    color: 'text-[#0DD9B0]',
                    border: 'border-[#0DD9B0]/30',
                  },
                  {
                    name: 'Socket.IO',
                    icon: Wifi,
                    status: 'CONNECTED',
                    detail: '14 active connections — 3 rooms subscribed',
                    color: 'text-[#0DD9B0]',
                    border: 'border-[#0DD9B0]/30',
                  },
                ].map((svc, i) => (
                  <div key={i} className={`bg-[#111827] border ${svc.border} border-l-4 rounded-md p-5`}>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <svc.icon size={20} className={svc.color} />
                        <span className="font-bold text-[#E8F0FE]">{svc.name}</span>
                      </div>
                      <span className={`text-xs font-mono-data font-bold px-2 py-0.5 rounded-sm bg-[#0DD9B0]/20 ${svc.color}`}>
                        ● {svc.status}
                      </span>
                    </div>
                    <div className="text-xs font-mono-data text-[#6B7FA8] break-all">{svc.detail}</div>
                  </div>
                ))}
              </div>

              {/* Danger Zone */}
              <div className="bg-[#111827] border-2 border-[#F43F5E]/40 rounded-md overflow-hidden">
                <div className="p-4 bg-[#F43F5E]/10 border-b border-[#F43F5E]/30 flex items-center gap-2">
                  <AlertTriangle size={18} className="text-[#F43F5E]" />
                  <span className="font-bold text-[#F43F5E] tracking-wider text-sm">DANGER ZONE</span>
                </div>
                <div className="p-6 space-y-4">
                  <p className="text-xs text-[#6B7FA8] mb-4">These actions are irreversible in production. Use only in sandbox / staging environments.</p>
                  <div className="flex flex-col sm:flex-row gap-4">
                    <button
                      onClick={() => showToast('Seed data reset initiated. This may take a few seconds.')}
                      className="flex items-center gap-2 px-6 py-3 bg-[#F59E0B] hover:bg-[#D97706] text-black font-bold rounded-md transition-colors text-sm"
                    >
                      <RefreshCw size={18} /> Reset Seed Data
                    </button>
                    <button
                      onClick={() => showToast('All system logs cleared successfully.')}
                      className="flex items-center gap-2 px-6 py-3 border-2 border-[#F43F5E] text-[#F43F5E] font-bold rounded-md hover:bg-[#F43F5E]/10 transition-colors text-sm"
                    >
                      <Trash2 size={18} /> Clear All Logs
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

        </main>
      </div>

      {/* Inline Toast */}
      {showEditToast && (
        <div className="fixed bottom-6 right-6 bg-[#0D1421] border border-[#1E2D45] text-[#E8F0FE] px-5 py-3 rounded-lg shadow-2xl flex items-center gap-3 animate-fade-in z-[200]">
          <CheckCircle size={18} className="text-[#0DD9B0] shrink-0" />
          <span className="text-sm font-medium">{showEditToast}</span>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
