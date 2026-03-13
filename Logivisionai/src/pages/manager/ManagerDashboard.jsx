import React, { useState, useRef, useEffect } from 'react';
import Navbar from '../../components/layout/Navbar';
import StatusPill from '../../components/ui/StatusPill';
import { useToast } from '../../context/ToastContext';
import { useSocket } from '../../services/SocketProvider';
import { useAuth } from '../../context/AuthContext';
import { Search, Plus, MapPin, Truck, Package, QrCode, AlertTriangle, Users } from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup, useMap, Polyline } from 'react-leaflet';
import L from 'leaflet';

const ChangeView = ({ center, zoom }) => {
  const map = useMap();
  useEffect(() => {
    if (center && center[0] && center[1]) {
      map.setView(center, zoom || map.getZoom());
    }
  }, [center, zoom, map]);
  return null;
};

const createTruckIcon = (capacity) => {
  return L.divIcon({
    className: 'custom-truck-icon',
    html: `<div style="width:30px;height:30px;background:#111827;border-radius:50%;border:2px solid #F59E0B;box-shadow:0 0 15px rgba(245,158,11,0.4);display:flex;align-items:center;justify-content:center">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#F59E0B" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <rect x="1" y="3" width="15" height="13" rx="2"/><path d="M16 8h4l3 5v4h-7V8z"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/>
      </svg>
      <div style="position:absolute;top:-4px;right:-4px;width:12px;height:12px;background:${capacity > 50 ? '#0DD9B0' : '#F43F5E'};border-radius:50%;border:2px solid #111827"></div>
    </div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });
};

const CITY_COORDINATES = {
  'Pune': { lat: 18.5204, lng: 73.8567 },
  'Mumbai': { lat: 19.0760, lng: 72.8777 },
  'Navi Mumbai': { lat: 19.0330, lng: 73.0297 },
  'Thane': { lat: 19.2183, lng: 72.9781 },
  'Nashik': { lat: 19.9975, lng: 73.7898 },
  'Aurangabad': { lat: 19.8762, lng: 75.3433 }
};

const ManagerDashboard = () => {
  const showToast = useToast();
  const { user } = useAuth();
  const { socket, feed, mismatches } = useSocket();
  const [activeTab, setActiveTab] = useState('INVENTORY');
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddItemModal, setShowAddItemModal] = useState(false);
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [selectedTruck, setSelectedTruck] = useState(null);
  const [bookingForm, setBookingForm] = useState({
    cargoDescription: '',
    weightKg: '',
    pickupAddress: {
      street: '',
      city: '',
      state: '',
      pincode: ''
    },
    deliveryAddress: {
      street: '',
      city: '',
      state: '',
      pincode: ''
    }
  });
  const [radius, setRadius] = useState('10 km');
  const mapRef = useRef();

  // Dynamic status states
  const [inboundShipments, setInboundShipments] = useState([]);
  const [outboundOrders, setOutboundOrders] = useState([]);
  const [truckLocations, setTruckLocations] = useState([]);
  const [availableTrucks, setAvailableTrucks] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [workerStats, setWorkerStats] = useState({ total: 0, active: 0, overtime: 0 });
  const [docks, setDocks] = useState([]);
  const [dockStats, setDockStats] = useState({ totalDocks: 0, availableDocks: 0, occupiedDocks: 0 });

  // Fetch initial data
  useEffect(() => {
    const fetchData = async () => {
      try {
        const token = localStorage.getItem('logivision_token');
        const headers = { 'Authorization': `Bearer ${token}` };

        // Fetch Inbound (Challans)
        const challanRes = await fetch(`http://localhost:5000/api/challans?warehouseId=${user?.warehouseId}`, { headers });
        const challanData = await challanRes.json();
        if (challanData.success) {
          setInboundShipments(challanData.data.challans);
        }

        // Fetch Inventory
        const invRes = await fetch(`http://localhost:5000/api/inventory?warehouseId=${user?.warehouseId}`, { headers });
        const invData = await invRes.json();
        if (invData.success && invData.data.inventoryItems.length > 0) {
          setInventory(invData.data.inventoryItems);
        } else {
          setInventory([]);
        }

        // Fetch Outbound (Freight Bookings)
        const bookingRes = await fetch(`http://localhost:5000/api/freight/bookings?warehouseId=${user?.warehouseId}`, { headers });
        const bookingData = await bookingRes.json();
        if (bookingData.success) {
          setOutboundOrders(bookingData.data.bookings);
        }

        // Fetch Nearby Trucks (Dynamic - no hardcoded coords)
        const truckRes = await fetch(`http://localhost:5000/api/freight/available?warehouseId=${user?.warehouseId}`, { headers });
        const truckData = await truckRes.json();
        if (truckData.success) {
          setAvailableTrucks(truckData.data.trucks);
          setTruckLocations(truckData.data.trucks.map(t => ({
            id: t._id,
            driverId: t.driverId?._id,
            driver: t.driverId?.name || 'Unknown Driver',
            regNumber: t.regNo,
            lat: t.locationLat,
            lng: t.locationLng,
            capacity: t.availableCapacityPercent || 100,
            totalCapacityKg: t.totalCapacityKg || 20000,
            currentLoadKg: t.currentLoadKg || 0,
            availableKg: (t.totalCapacityKg - t.currentLoadKg) || 20000,
            pricePerKm: 45,
            type: t.truckType || t.model,
            distance: t.distance ? `${t.distance.toFixed(1)} km` : 'Distance Unknown'
          })));
        }
        // Fetch Workers
        const workerRes = await fetch(`http://localhost:5000/api/workers?warehouseId=${user?.warehouseId}`, { headers });
        const workerData = await workerRes.json();
        if (workerData.success) {
          setWorkers(workerData.data.workers);
        }

        // Fetch Worker Stats
        const workerStatsRes = await fetch(`http://localhost:5000/api/workers/stats?warehouseId=${user?.warehouseId}`, { headers });
        const workerStatsData = await workerStatsRes.json();
        if (workerStatsData.success) {
          setWorkerStats(workerStatsData.data);
        }

        // Fetch Docks
        const dockRes = await fetch(`http://localhost:5000/api/docks?warehouseId=${user?.warehouseId}`, { headers });
        const dockData = await dockRes.json();
        if (dockData.success) {
          setDocks(dockData.data.docks);
        }

        // Fetch Dock Stats
        const dockStatsRes = await fetch(`http://localhost:5000/api/docks/stats/warehouse?warehouseId=${user?.warehouseId}`, { headers });
        const dockStatsData = await dockStatsRes.json();
        if (dockStatsData.success) {
          setDockStats(dockStatsData.data);
        }
      } catch (err) {
        console.error('Error fetching dashboard data:', err);
      }
    };

    if (user?.warehouseId) fetchData();
  }, [user]);

  const fetchDockStats = async () => {
    try {
      const token = localStorage.getItem('logivision_token');
      const headers = { 'Authorization': `Bearer ${token}` };
      const dockStatsRes = await fetch(`http://localhost:5000/api/docks/stats/warehouse?warehouseId=${user?.warehouseId}`, { headers });
      const dockStatsData = await dockStatsRes.json();
      if (dockStatsData.success) {
        setDockStats(dockStatsData.data);
      }
    } catch (err) {
      console.error('Error fetching dock stats:', err);
    }
  };

  // Socket listeners for real-time updates
  useEffect(() => {
    if (!socket) return;

    socket.on('challan:scanned', (data) => {
      setInboundShipments(prev => [data.challan, ...prev]);
    });

    socket.on('booking:accepted', (data) => {
      setOutboundOrders(prev => prev.map(o => o._id === data.booking._id ? data.booking : o));
    });

    socket.on('booking:location:updated', (data) => {
      setOutboundOrders(prev => prev.map(o => {
        if (o._id === data.bookingId) {
          return {
            ...o,
            tracking: {
              ...o.tracking,
              currentLocation: data.location,
              lastUpdate: data.timestamp
            }
          };
        }
        return o;
      }));
      // Also update map locations
      setTruckLocations(prev => prev.map(t => {
        if (t.id === data.bookingId || t.driverId === data.driverId) {
          return { ...t, lat: data.location.lat, lng: data.location.lng };
        }
        return t;
      }));
    });

    socket.on('worker:checkin', (data) => {
      setWorkers(prev => [...prev, data.worker]);
      setWorkerStats(prev => ({ ...prev, active: prev.active + 1 }));
      showToast(`${data.worker.name} checked in`, 'info');
    });

    socket.on('worker:checkout', (data) => {
      setWorkers(prev => prev.filter(w => w._id !== data.workerId));
      setWorkerStats(prev => ({ ...prev, active: Math.max(0, prev.active - 1) }));
    });

    socket.on('dock:updated', (data) => {
      setDocks(prev => prev.map(d => d._id === data.dock._id ? data.dock : d));
      // Refresh stats
      fetchDockStats();
    });

    socket.on('dock:released', (data) => {
      setDocks(prev => prev.map(d => d._id === data.dock._id ? data.dock : d));
      // Refresh stats
      fetchDockStats();
    });

    socket.on('booking:completed', (data) => {
      setOutboundOrders(prev => prev.map(o => o._id === data.booking._id ? data.booking : o));
    });

    socket.on('challan:location:updated', (data) => {
      setInboundShipments(prev => prev.map(c => {
        if (c.challanId === data.challanId) {
          return { ...c, currentLocation: data.location, eta: data.eta };
        }
        return c;
      }));
      // Also update map
      setTruckLocations(prev => prev.map(t => {
        if (t.id === data.challanId) {
          return { ...t, lat: data.location.lat, lng: data.location.lng };
        }
        return t;
      }));
    });

    socket.on('challan:accepted', (data) => {
      showToast(`Inbound Challan ${data.challanId} accepted by driver`, 'info');
    });

    socket.on('challan:verified', (data) => {
      showToast(`[Entry Cleared] Truck ${data.vehicleNo} verified by ${data.sender}`, 'success');
      setInboundShipments(prev => prev.map(c =>
        c.vehicleNo === data.vehicleNo ? { ...c, status: 'VERIFIED', verifiedAt: data.timestamp } : c
      ));
    });

    socket.on('challan:mismatch', (data) => {
      showToast(`[Mismatch] Data conflict for Truck ${data.vehicleNo}`, 'warning');
      setInboundShipments(prev => prev.map(c =>
        c.vehicleNo === data.vehicleNo ? { ...c, status: 'MISMATCH', mismatchAt: data.timestamp } : c
      ));
    });

    socket.on('mismatch:flagged', (data) => {
      showToast(`🚨 ATTENTION: Mismatch flagged for Truck ${data.plate} by ${data.sender}`, 'error');
      // Add to a special flagged list or highlight
    });

    return () => {
      socket.off('challan:scanned');
      socket.off('booking:accepted');
      socket.off('booking:location:updated');
      socket.off('booking:completed');
      socket.off('worker:checkin');
      socket.off('worker:checkout');
      socket.off('dock:updated');
      socket.off('dock:released');
    };
  }, [socket, user]);

  // Razorpay payment states
  const [paymentStep, setPaymentStep] = useState('booking'); // booking, payment, processing, success
  const [upiId, setUpiId] = useState('');
  const [cardDetails, setCardDetails] = useState({ number: '', expiry: '', cvv: '', name: '' });
  const [paymentTab, setPaymentTab] = useState('upi');
  const [transactionId, setTransactionId] = useState('');

  const handleBookingRequest = (truck) => {
    setSelectedTruck(truck);
    setPaymentStep('booking');
    setShowBookingModal(true);
  };

  const calculateCost = () => {
    const pCoords = CITY_COORDINATES[bookingForm.pickupAddress.city] || CITY_COORDINATES['Navi Mumbai'];
    const dCoords = CITY_COORDINATES[bookingForm.deliveryAddress.city] || CITY_COORDINATES['Pune'];

    // Haversine formula for dynamic distance
    const R = 6371;
    const dLat = (dCoords.lat - pCoords.lat) * Math.PI / 180;
    const dLon = (dCoords.lng - pCoords.lng) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(pCoords.lat * Math.PI / 180) * Math.cos(dCoords.lat * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const dynamicDistance = R * c;

    const pricePerKm = parseFloat(selectedTruck?.pricePerKm) || 45;
    const weight = parseFloat(bookingForm.weightKg) || 0;

    if (dynamicDistance === 0 || weight === 0) return 0;

    const baseCost = dynamicDistance * pricePerKm;
    const weightMultiplier = weight / 1000;
    const totalCost = baseCost * (1 + weightMultiplier * 0.1);
    return { cost: Math.round(totalCost), distance: dynamicDistance.toFixed(1) };
  };

  const handleProceedToPayment = () => {
    setPaymentStep('payment');
  };

  const handlePayment = async (method) => {
    setPaymentStep('processing');
    setTimeout(() => setPaymentStep('verifying'), 800);
    setTimeout(() => setPaymentStep('confirming'), 1600);

    // Performance actual booking after simulated verification
    setTimeout(async () => {
      try {
        const token = localStorage.getItem('logivision_token');

        const deliveryCity = bookingForm.deliveryAddress.city || 'Pune';
        const coords = CITY_COORDINATES[deliveryCity] || CITY_COORDINATES['Pune'];

        const { cost, distance } = calculateCost();

        const res = await fetch('http://localhost:5000/api/freight/bookings', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            truckId: selectedTruck.id,
            driverId: selectedTruck.driverId,
            warehouseId: user.warehouseId,
            cargoDescription: bookingForm.cargoDescription || 'Standard Freight Cargo',
            weightKg: parseFloat(bookingForm.weightKg) || 1000,
            distanceKm: parseFloat(distance),
            pricePerKm: selectedTruck.pricePerKm,
            pickupAddress: {
              street: bookingForm.pickupAddress.street || 'JNPT Panvel Hub',
              city: bookingForm.pickupAddress.city || 'Navi Mumbai',
              state: bookingForm.pickupAddress.state || 'Maharashtra',
              pincode: bookingForm.pickupAddress.pincode || '410206',
              coordinates: CITY_COORDINATES[bookingForm.pickupAddress.city] || CITY_COORDINATES['Navi Mumbai']
            },
            deliveryAddress: {
              street: bookingForm.deliveryAddress.street || 'Market Yard',
              city: deliveryCity,
              state: bookingForm.deliveryAddress.state || 'Maharashtra',
              pincode: bookingForm.deliveryAddress.pincode || '411037',
              coordinates: coords
            }
          })
        });

        const data = await res.json();
        if (data.success) {
          setTransactionId('TXN-' + Date.now());
          setPaymentStep('success');
          showToast('Booking confirmed & driver notified!', 'success');
          // Refresh outbound orders
          setOutboundOrders(prev => [data.data.booking, ...prev]);
        } else {
          throw new Error(data.message);
        }
      } catch (err) {
        setPaymentStep('payment');
        showToast(err.message || 'Booking failed', 'error');
      }
    }, 2400);
  };

  const handleTrackBooking = () => {
    setShowBookingModal(false);
    setPaymentStep('booking');
  };

  const handleDone = () => {
    setShowBookingModal(false);
    setPaymentStep('booking');
    setSelectedTruck(null);
    setBookingForm({ cargoDescription: '', weightKg: '', pickupLocation: 'JNPT Hub Panvel' });
    setUpiId('');
    setCardDetails({ number: '', expiry: '', cvv: '', name: '' });
    setPaymentTab('upi');
    setTransactionId('');
  };

  const handleSaveItem = () => {
    setShowAddItemModal(false);
    showToast('SKU added to inventory!', 'success');
  };

  const totalSKUs = inventory.length;
  const lowStockCount = inventory.filter(i => i.status === 'LOW_STOCK').length;
  const inboundToday = inboundShipments.length;
  const outboundActive = outboundOrders.filter(o => o.status === 'ACCEPTED' || o.status === 'IN_TRANSIT' || o.status === 'LOADING').length;

  return (
    <div className="min-h-screen bg-[#080C14] text-[#E8F0FE] flex flex-col">
      <Navbar />

      {/* DARK TAB BAR */}
      <div className="bg-[#0D1421] border-b border-[#1E2D45] sticky top-16 z-40">
        <div className="flex overflow-x-auto hide-scrollbar">
          {['INVENTORY', 'INBOUND', 'OUTBOUND', 'FREIGHT MARKETPLACE', 'DOCKS', 'WORKFORCE', 'OCR VERIFICATION'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={"px-8 py-4 text-sm font-bold tracking-wide transition-all whitespace-nowrap relative " + (activeTab === tab ? 'text-[#F59E0B]' : 'text-[#6B7FA8] hover:text-[#E8F0FE]')}
            >
              {tab}
              {activeTab === tab && (
                <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#F59E0B]"></div>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* TAB CONTENT */}
      <div className="flex-1 p-6 max-w-[1600px] mx-auto w-full">

        {/* INVENTORY TAB */}
        {activeTab === 'INVENTORY' && (
          <div className="space-y-6 animate-fade-in">
            <div className="flex flex-col sm:flex-row justify-between gap-4">
              <div className="relative w-full sm:w-96">
                <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6B7FA8]" />
                <input
                  type="text"
                  placeholder="Search SKU, Item Name, or Category..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 border border-[#1E2D45] rounded-md focus:outline-none focus:ring-2 focus:ring-[#F59E0B] focus:border-transparent bg-[#111827] text-[#E8F0FE] text-sm placeholder-[#6B7FA8]"
                />
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => showToast('Scanning barcode via device camera...', 'info')}
                  className="flex items-center gap-2 px-5 py-2.5 border-2 border-[#0DD9B0] text-[#0DD9B0] font-bold rounded-md hover:bg-[#0DD9B015] transition-colors text-sm"
                >
                  <QrCode size={16} />
                  SCAN BARCODE
                </button>
                <button
                  onClick={() => setShowAddItemModal(true)}
                  className="flex items-center gap-2 px-5 py-2.5 bg-[#F59E0B] text-black font-bold rounded-md hover:bg-[#D97706] transition-colors text-sm"
                >
                  <Plus size={16} />
                  ADD ITEM
                </button>
              </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'Total SKUs', val: totalSKUs, color: 'text-[#E8F0FE]' },
                { label: 'Low Stock Alerts', val: lowStockCount, color: 'text-[#F43F5E]', badge: true },
                { label: 'Inbound Today', val: inboundToday, color: 'text-[#0DD9B0]' },
                { label: 'Outbound Active', val: outboundActive, color: 'text-[#F59E0B]' }
              ].map((m, i) => (
                <div key={i} className="bg-[#111827] border border-[#1E2D45] rounded-md p-5">
                  <div className="text-xs font-bold text-[#6B7FA8] uppercase tracking-wider mb-2 flex items-center justify-between">
                    {m.label}
                    {m.badge && <span className="w-2 h-2 rounded-full bg-[#F43F5E] animate-pulse"></span>}
                  </div>
                  <div className={"text-3xl font-mono-data font-bold " + m.color}>{m.val}</div>
                </div>
              ))}
            </div>

            {/* Inventory Table */}
            <div className="bg-[#111827] border border-[#1E2D45] rounded-md overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#0D1421] border-b border-[#1E2D45]">
                  <tr className="text-[#6B7FA8] font-bold tracking-wider text-xs uppercase">
                    <th className="px-6 py-4">SKU</th>
                    <th className="px-6 py-4">ITEM NAME</th>
                    <th className="px-6 py-4">CATEGORY</th>
                    <th className="px-6 py-4">QTY</th>
                    <th className="px-6 py-4">RESERVED</th>
                    <th className="px-6 py-4">BIN</th>
                    <th className="px-6 py-4">STATUS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2D45]">
                  {inventory.filter(item =>
                    item.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    item.name.toLowerCase().includes(searchTerm.toLowerCase())
                  ).map((item, i) => (
                    <tr key={i} className="hover:bg-[#1A2235] transition-colors group">
                      <td className="px-6 py-4">
                        <div className="font-mono-data text-[#0DD9B0] text-xs font-bold">{item.sku}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-bold text-[#E8F0FE] group-hover:text-[#F59E0B] transition-colors">{item.name}</div>
                        <div className="text-[10px] text-[#6B7FA8] uppercase tracking-tighter">{item.category}</div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-data font-bold text-[#E8F0FE]">{item.currentQty || item.qty}</span>
                          <span className="text-[10px] text-[#6B7FA8]">{item.unit || 'pcs'}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 font-mono-data text-[#6B7FA8]">{item.reservedQty || item.reserved}</td>
                      <td className="px-6 py-4">
                        <div className="flex justify-between items-center bg-[#080C14] px-2 py-1 rounded border border-[#1E2D45] w-20">
                          <span className="text-xs font-mono-data text-[#E8F0FE]">{item.binLocation || item.bin}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <StatusPill status={item.status.replace('_', ' ')} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* INBOUND TAB */}
        {activeTab === 'INBOUND' && (
          <div className="bg-[#111827] border border-[#1E2D45] rounded-md overflow-hidden animate-fade-in">
            <div className="p-5 border-b border-[#1E2D45] bg-[#0D1421]">
              <h3 className="font-bold flex items-center gap-2 text-[#E8F0FE]">
                <Package size={20} className="text-[#F59E0B]" />
                EXPECTED INBOUND SHIPMENTS
              </h3>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="bg-[#0D1421] border-b border-[#1E2D45]">
                <tr className="text-[#6B7FA8] font-bold tracking-wider text-xs uppercase">
                  <th className="px-6 py-4">CHALLAN ID</th>
                  <th className="px-6 py-4">VENDOR</th>
                  <th className="px-6 py-4">CARGO</th>
                  <th className="px-6 py-4">WEIGHT</th>
                  <th className="px-6 py-4">LIVE LOCATION</th>
                  <th className="px-6 py-4">EST. ARRIVAL</th>
                  <th className="px-6 py-4">STATUS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2D45]">
                {inboundShipments.map(item => (
                  <tr key={item.challanId} className="hover:bg-[#1A2235] transition-colors">
                    <td className="px-6 py-4 font-mono-data text-[#F59E0B] font-bold">{item.challanId}</td>
                    <td className="px-6 py-4 font-medium text-[#E8F0FE]">{item.vendorName}</td>
                    <td className="px-6 py-4 text-[#6B7FA8] max-w-[200px] truncate">{item.cargoDescription || 'General Cargo'}</td>
                    <td className="px-6 py-4 font-mono-data text-[#E8F0FE]">{item.totalWeight} kg</td>
                    <td className="px-6 py-4 font-mono-data">
                      {item.currentLocation ? (
                        <div className="flex items-center gap-1 text-[#0DD9B0]">
                          <MapPin size={12} />
                          {item.currentLocation.lat.toFixed(4)}, {item.currentLocation.lng.toFixed(4)}
                        </div>
                      ) : (
                        <span className="text-[#6B7FA8]">Waiting...</span>
                      )}
                    </td>
                    <td className="px-6 py-4 font-mono-data text-[#0DD9B0] font-bold">
                      {item.eta ? new Date(item.eta).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : (
                        new Date(item.scannedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      )}
                    </td>
                    <td className="px-6 py-4"><StatusPill status={item.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* OUTBOUND TAB */}
        {activeTab === 'OUTBOUND' && (
          <div className="bg-[#111827] border border-[#1E2D45] rounded-md overflow-hidden animate-fade-in">
            <div className="p-5 border-b border-[#1E2D45] bg-[#0D1421]">
              <h3 className="font-bold flex items-center gap-2 text-[#E8F0FE]">
                <Truck size={20} className="text-[#F59E0B]" />
                ACTIVE OUTBOUND ORDERS
              </h3>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="bg-[#0D1421] border-b border-[#1E2D45]">
                <tr className="text-[#6B7FA8] font-bold tracking-wider text-xs uppercase">
                  <th className="px-6 py-4">ORDER ID</th>
                  <th className="px-6 py-4">ITEMS</th>
                  <th className="px-6 py-4">WEIGHT</th>
                  <th className="px-6 py-4">TRUCK/DRIVER</th>
                  <th className="px-6 py-4">LOCATION</th>
                  <th className="px-6 py-4">EST. ARRIVAL</th>
                  <th className="px-6 py-4">STATUS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2D45]">
                {outboundOrders.map(item => (
                  <tr key={item._id} className="hover:bg-[#1A2235] transition-colors">
                    <td className="px-6 py-4 font-mono-data text-[#F59E0B] font-bold">{item.bookingId}</td>
                    <td className="px-6 py-4 text-[#E8F0FE] max-w-[200px] truncate">{item.cargoDescription}</td>
                    <td className="px-6 py-4 font-mono-data text-[#E8F0FE]">{item.weightKg} kg</td>
                    <td className="px-6 py-4">
                      <div className="text-[#E8F0FE] font-bold">{item.truckId?.regNo || 'N/A'}</div>
                      <div className="text-[10px] text-[#6B7FA8]">{item.driverId?.name}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 text-[#0DD9B0] font-mono-data text-xs">
                        <MapPin size={12} />
                        {item.tracking?.currentLocation ? `${item.tracking.currentLocation.lat.toFixed(4)}, ${item.tracking.currentLocation.lng.toFixed(4)}` : 'Signal Lost'}
                      </div>
                    </td>
                    <td className="px-6 py-4 font-mono-data text-[#E8F0FE]">
                      {item.estimatedArrivalTime ? new Date(item.estimatedArrivalTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) :
                        (item.estimatedDuration ? `${item.estimatedDuration.toFixed(1)}h` : '--')}
                    </td>
                    <td className="px-6 py-4"><StatusPill status={item.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* FREIGHT MARKETPLACE TAB */}
        {activeTab === 'FREIGHT MARKETPLACE' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-[700px] animate-fade-in">
            {/* Left: Map */}
            <div className="bg-[#1A2235] rounded-md border border-[#1E2D45] overflow-hidden relative">
              <div className="absolute top-4 left-4 z-10 bg-[#080C14] border border-[#1E2D45] px-4 py-2 rounded-lg">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-2 h-2 rounded-full bg-[#0DD9B0] animate-pulse"></div>
                  <div className="text-xs text-[#6B7FA8] font-bold">Available ({truckLocations.length})</div>
                </div>
                <select
                  value={radius}
                  onChange={(e) => setRadius(e.target.value)}
                  className="bg-[#111827] border border-[#1E2D45] text-[#E8F0FE] text-xs px-2 py-1 rounded focus:outline-none focus:ring-1 focus:ring-[#F59E0B]"
                >
                  <option>Within 5 km</option>
                  <option>Within 10 km</option>
                  <option>Within 25 km</option>
                  <option>Within 50 km</option>
                </select>
              </div>

              <div className="h-full min-h-[500px]">
                <MapContainer
                  center={[18.9543, 72.9458]}
                  zoom={11}
                  className="h-full w-full"
                  ref={mapRef}
                >
                  <TileLayer
                    url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
                  />

                  <ChangeView
                    center={truckLocations.length > 0 ? [truckLocations[0].lat, truckLocations[0].lng] : [18.9543, 72.9458]}
                    zoom={truckLocations.length > 0 ? 12 : 11}
                  />

                  {truckLocations.map((truck) => (
                    <Marker
                      key={truck.id}
                      position={[truck.lat, truck.lng]}
                      icon={createTruckIcon(truck.capacity)}
                    >
                      <Popup className="custom-popup">
                        <div className="bg-[#111827] border border-[#F59E0B] rounded-lg p-3 min-w-[200px]">
                          <div className="font-bold text-sm mb-2 text-[#E8F0FE] font-mono">{truck.driver}</div>
                          <div className="text-xs text-[#6B7FA8] mb-1 font-mono">{truck.regNumber}</div>
                          <div className="text-xs text-[#6B7FA8] mb-2">{truck.type}</div>

                          {truck.cargoPreferences && truck.cargoPreferences.length > 0 && (
                            <div className="flex flex-wrap gap-1 mb-2">
                              {truck.cargoPreferences.map(pref => (
                                <span key={pref} className="text-[9px] px-1.5 py-0.5 rounded bg-[#F59E0B]/10 text-[#F59E0B] border border-[#F59E0B]/30 font-bold uppercase">{pref}</span>
                              ))}
                            </div>
                          )}

                          <div className="mb-3">
                            <div className="flex justify-between text-xs mb-1">
                              <span className="text-[#6B7FA8]">Available Capacity</span>
                              <span className="font-mono font-bold text-[#0DD9B0]">{truck.capacity}%</span>
                            </div>
                            <div className="w-full bg-[#1E2D45] rounded-full h-1.5">
                              <div className="bg-[#0DD9B0] h-1.5 rounded-full" style={{ width: truck.capacity + '%' }}></div>
                            </div>
                          </div>

                          <div className="text-xs font-mono text-[#F59E0B] mb-3">₹{truck.pricePerKm}/km • {truck.distance}</div>

                          <button
                            onClick={() => handleBookingRequest(truck)}
                            className="w-full bg-[#F59E0B] hover:bg-[#D97706] text-black font-bold py-1.5 px-3 rounded text-xs transition-colors"
                          >
                            REQUEST BOOKING
                          </button>
                        </div>
                      </Popup>
                    </Marker>
                  ))}

                  {/* Trip Preview Layers */}
                  {showBookingModal && (
                    <>
                      {(() => {
                        const pCity = bookingForm.pickupAddress.city || 'Navi Mumbai';
                        const dCity = bookingForm.deliveryAddress.city || 'Pune';
                        const pPosObj = CITY_COORDINATES[pCity] || CITY_COORDINATES['Navi Mumbai'];
                        const dPosObj = CITY_COORDINATES[dCity] || CITY_COORDINATES['Pune'];
                        const pPos = [pPosObj.lat, pPosObj.lng];
                        const dPos = [dPosObj.lat, dPosObj.lng];

                        return (
                          <>
                            <Marker position={pPos} icon={L.divIcon({
                              className: 'pickup-marker',
                              html: `<div style="width:12px;height:12px;background:#0DD9B0;border:2px solid #fff;border-radius:50%;box-shadow:0 0 10px #0DD9B0"></div>`,
                              iconSize: [12, 12]
                            })}>
                              <Popup>Pickup Origin: {pCity}</Popup>
                            </Marker>
                            <Marker position={dPos} icon={L.divIcon({
                              className: 'drop-marker',
                              html: `<div style="width:12px;height:12px;background:#F59E0B;border:2px solid #fff;border-radius:50%;box-shadow:0 0 10px #F59E0B"></div>`,
                              iconSize: [12, 12]
                            })}>
                              <Popup>Delivery Destination: {dCity}</Popup>
                            </Marker>
                            <Polyline
                              positions={[pPos, dPos]}
                              color="#F59E0B"
                              dashArray="5, 10"
                              weight={3}
                              opacity={0.6}
                            />
                          </>
                        );
                      })()}
                    </>
                  )}
                </MapContainer>
              </div>
            </div>

            {/* Right: Available Trucks */}
            <div className="flex flex-col h-full bg-[#111827] border border-[#1E2D45] rounded-md p-5 overflow-hidden">
              <h3 className="font-bold mb-4 text-lg flex items-center gap-2 text-[#E8F0FE]">
                <Truck size={20} className="text-[#F59E0B]" />
                Available Drivers Nearby
              </h3>
              <div className="space-y-4 overflow-auto pr-1">
                {truckLocations.map((truck) => (
                  <div key={truck.id} className="bg-[#0D1421] border border-[#1E2D45] rounded-md p-4 hover:border-[#F59E0B] transition-all">
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <div className="font-bold text-base text-[#E8F0FE]">{truck.driver}</div>
                        <div className="text-xs font-mono-data text-[#6B7FA8]">{truck.regNumber} • {truck.type}</div>
                        {truck.cargoPreferences && truck.cargoPreferences.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {truck.cargoPreferences.map(pref => (
                              <span key={pref} className="text-[9px] px-1.5 py-0.5 rounded bg-[#0DD9B0]/10 text-[#0DD9B0] border border-[#0DD9B0]/20 font-bold uppercase">{pref}</span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="text-right">
                        <div className="font-bold flex items-center gap-1 text-[#F59E0B] text-sm">
                          <MapPin size={14} /> {truck.distance}
                        </div>
                        <div className="text-xs font-mono-data font-bold text-[#E8F0FE] mt-1">₹{truck.pricePerKm}/km</div>
                      </div>
                    </div>
                    <div className="mb-4">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-[#6B7FA8]">Available Capacity</span>
                        <span className="font-mono-data font-bold text-[#0DD9B0]">{truck.capacity}%</span>
                      </div>
                      <div className="w-full bg-[#1E2D45] rounded-full h-2">
                        <div className="bg-[#0DD9B0] h-2 rounded-full" style={{ width: truck.capacity + '%' }}></div>
                      </div>
                    </div>
                    <button
                      onClick={() => handleBookingRequest(truck)}
                      className="w-full bg-transparent border-2 border-[#F59E0B] text-[#F59E0B] hover:bg-[#F59E0B] hover:text-black font-bold py-2 rounded transition-colors text-sm"
                    >
                      REQUEST BOOKING
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* DOCKS TAB */}
        {activeTab === 'DOCKS' && (
          <div className="space-y-6 animate-fade-in">
            {/* Dock Stats Banner */}
            <div className="bg-[#0D1421] border border-[#1E2D45] rounded-md p-6 flex flex-col md:flex-row justify-between items-center">
              <div className="flex items-center gap-8 text-center md:text-left">
                <div>
                  <div className="text-xs font-bold tracking-wider text-[#6B7FA8] mb-1">AVAILABLE DOCKS</div>
                  <div className="text-5xl font-mono-data font-bold text-[#0DD9B0]">{dockStats.availableDocks}</div>
                </div>
                <div className="w-px h-16 bg-[#1E2D45] hidden md:block"></div>
                <div>
                  <div className="text-xs font-bold tracking-wider text-[#6B7FA8] mb-1">OCCUPIED</div>
                  <div className="text-3xl font-mono-data font-bold text-[#F43F5E]">{dockStats.occupiedDocks}</div>
                </div>
                <div className="w-px h-16 bg-[#1E2D45] hidden md:block"></div>
                <div>
                  <div className="text-xs font-bold tracking-wider text-[#6B7FA8] mb-1">OCCUPANCY RATE</div>
                  <div className="text-2xl font-mono-data font-bold text-[#F59E0B]">{dockStats.occupancyRate}%</div>
                </div>
              </div>
            </div>

            {/* Docks Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {docks.map((dock) => (
                <div key={dock._id} className={"bg-[#111827] border rounded-md p-5 transition-all " + (dock.status === 'AVAILABLE' ? 'border-[#0DD9B0]/30 hover:border-[#0DD9B0]' : (dock.status === 'OCCUPIED' ? 'border-[#F43F5E]/30' : 'border-[#6B7FA8]/30'))}>
                  <div className="flex justify-between items-start mb-4">
                    <div className="text-2xl font-bold font-mono-data text-[#E8F0FE]">{dock.dockNumber}</div>
                    <StatusPill status={dock.status} />
                  </div>

                  {dock.status === 'OCCUPIED' ? (
                    <div className="space-y-3">
                      <div>
                        <div className="text-[10px] text-[#6B7FA8] uppercase font-bold">Truck</div>
                        <div className="text-sm font-bold text-[#E8F0FE]">{dock.assignedTruck}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#6B7FA8] uppercase font-bold">Challan</div>
                        <div className="text-xs font-mono-data text-[#F59E0B]">{dock.assignedChallanId?.challanId}</div>
                      </div>
                      <button
                        onClick={async () => {
                          const token = localStorage.getItem('logivision_token');
                          const res = await fetch(`http://localhost:5000/api/docks/${dock._id}/release`, {
                            method: 'PATCH',
                            headers: { 'Authorization': `Bearer ${token}` }
                          });
                          if (res.ok) showToast(`Dock ${dock.dockNumber} released`, 'success');
                        }}
                        className="w-full mt-2 py-2 text-xs font-bold text-[#F43F5E] border border-[#F43F5E]/30 rounded hover:bg-[#F43F5E] hover:text-white transition-all"
                      >
                        RELEASE DOCK
                      </button>
                    </div>
                  ) : (
                    <div className="h-[100px] flex items-center justify-center border-2 border-dashed border-[#1E2D45] rounded">
                      <span className="text-xs text-[#6B7FA8] font-bold">READY FOR ASSIGNMENT</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* WORKFORCE TAB */}
        {activeTab === 'WORKFORCE' && (
          <div className="space-y-6 animate-fade-in">
            {/* Headcount Banner */}
            <div className="bg-[#0D1421] border border-[#1E2D45] rounded-md p-6 flex flex-col md:flex-row justify-between items-center">
              <div className="flex items-center gap-8 text-center md:text-left">
                <div>
                  <div className="text-xs font-bold tracking-wider text-[#6B7FA8] flex items-center gap-2 mb-1">
                    <div className="w-2 h-2 rounded-full bg-[#0DD9B0] animate-pulse"></div>
                    ACTIVE NOW
                  </div>
                  <div className="text-5xl font-mono-data font-bold text-[#E8F0FE]">{workerStats.active}</div>
                  <div className="text-xs text-[#6B7FA8] mt-1">workers on shift</div>
                </div>
                <div className="w-px h-16 bg-[#1E2D45] hidden md:block"></div>
                <div>
                  <div className="text-xs font-bold tracking-wider text-[#6B7FA8] mb-1">TOTAL ROSTER</div>
                  <div className="text-3xl font-mono-data font-bold text-[#F59E0B]">{workerStats.total}</div>
                </div>
              </div>
              <div className="mt-4 md:mt-0 flex items-center gap-3 bg-[#F43F5E]/10 border border-[#F43F5E]/30 px-5 py-3 rounded-md">
                <AlertTriangle size={24} className="text-[#F43F5E] animate-pulse" />
                <div>
                  <div className="font-bold text-[#F43F5E] text-sm">{workerStats.overtime} workers OVERTIME</div>
                  <div className="text-xs text-[#6B7FA8]">Review attendance logs</div>
                </div>
              </div>
            </div>

            {/* Worker Table */}
            <div className="bg-[#111827] border border-[#1E2D45] rounded-md overflow-hidden">
              <div className="p-5 border-b border-[#1E2D45] bg-[#0D1421]">
                <h3 className="font-bold flex items-center gap-2 text-[#E8F0FE]">
                  <Users size={20} className="text-[#F59E0B]" />
                  WORKER DIRECTORY
                </h3>
              </div>
              <table className="w-full text-left text-sm">
                <thead className="bg-[#0D1421] border-b border-[#1E2D45]">
                  <tr className="text-[#6B7FA8] font-bold tracking-wider text-xs uppercase">
                    <th className="px-6 py-4">NAME</th>
                    <th className="px-6 py-4">ROLE</th>
                    <th className="px-6 py-4">CHECK-IN</th>
                    <th className="px-6 py-4">HOURS</th>
                    <th className="px-6 py-4">STATUS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2D45]">
                  {workers.map((worker) => (
                    <tr key={worker._id} className={"hover:bg-[#1A2235] transition-colors " + (worker.hoursWorked > 8 ? 'bg-[#F43F5E]/5' : '')}>
                      <td className="px-6 py-4 font-bold text-[#E8F0FE]">{worker.name}</td>
                      <td className="px-6 py-4 text-[#6B7FA8]">{worker.role}</td>
                      <td className="px-6 py-4 font-mono-data text-[#6B7FA8]">
                        {worker.checkinTime ? new Date(worker.checkinTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--'}
                      </td>
                      <td className={"px-6 py-4 font-mono-data font-bold " + (worker.hoursWorked > 8 ? 'text-[#F43F5E]' : 'text-[#E8F0FE]')}>
                        {worker.hoursWorked?.toFixed(1) || '0.0'}h
                      </td>
                      <td className="px-6 py-4"><StatusPill status={worker.hoursWorked > 8 ? 'OVERTIME' : (worker.isActive ? 'ACTIVE' : 'OFFLINE')} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* OCR VERIFICATION TAB */}
        {activeTab === 'OCR VERIFICATION' && (
          <div className="space-y-6 animate-fade-in pb-12">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-2xl font-bold flex items-center gap-3 text-[#E8F0FE]">
                <QrCode size={28} className="text-[#F59E0B]" />
                Verification Queue
              </h2>
              <div className="flex gap-4">
                <div className="bg-[#111827] border border-[#1E2D45] px-4 py-2 rounded flex items-center gap-2">
                  <Package size={16} className="text-[#0DD9B0]" />
                  <span className="text-sm font-bold text-[#E8F0FE]">{inboundShipments.filter(c => c.status === 'PENDING_VERIFICATION' || c.status === 'FLAGGED').length} Awaiting Review</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              <div className="xl:col-span-1 bg-[#111827] border border-[#1E2D45] rounded-lg overflow-hidden flex flex-col h-[600px]">
                <div className="p-4 bg-[#0D1421] border-b border-[#1E2D45] font-bold text-sm tracking-widest text-[#6B7FA8] uppercase">
                  Pending Verification
                </div>
                <div className="flex-1 overflow-y-auto custom-scrollbar">
                  {inboundShipments.filter(c => c.status === 'PENDING_VERIFICATION' || c.status === 'PENDING' || c.status === 'FLAGGED').length > 0 ? (
                    inboundShipments.filter(c => c.status === 'PENDING_VERIFICATION' || c.status === 'PENDING' || c.status === 'FLAGGED').map((challan, idx) => (
                      <button
                        key={challan._id || idx}
                        className="w-full text-left p-4 border-b border-[#1E2D45] hover:bg-[#1A2235] transition-all group border-l-4 border-l-transparent hover:border-l-[#F59E0B]"
                      >
                        <div className="flex justify-between mb-1">
                          <span className="font-mono-data font-bold text-[#F59E0B]">{challan.challanId}</span>
                          <span className="text-[10px] font-bold text-[#6B7FA8]">{new Date(challan.scannedAt).toLocaleTimeString()}</span>
                        </div>
                        <div className="text-sm text-[#E8F0FE] font-bold mb-1">{challan.vendorName}</div>
                        <div className="flex items-center gap-2">
                          <StatusPill status={challan.status} />
                          <span className="text-xs text-[#6B7FA8]">{challan.vehicleNo}</span>
                        </div>
                      </button>
                    ))
                  ) : (
                    <div className="flex flex-col items-center justify-center p-12 text-center opacity-40">
                      <Truck size={48} className="mb-4 text-[#6B7FA8]" />
                      <p className="text-sm font-jb italic text-[#6B7FA8]">No challans in the queue — all scans verified.</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="xl:col-span-2 space-y-6">
                <div className="bg-[#111827] border border-[#1E2D45] rounded-lg p-6">
                  <div className="flex flex-col lg:flex-row gap-6 h-auto lg:h-[450px]">
                    <div className="flex-1 bg-[#080C14] rounded border border-[#1E2D45] overflow-hidden flex flex-col">
                      <div className="p-2 border-b border-[#1E2D45] text-[10px] font-bold text-[#6B7FA8] uppercase tracking-widest bg-[#0D1421] flex justify-between">
                        Original Scan (Handwritten)
                        <span className="text-[#0DD9B0]">Handwriting Optimized</span>
                      </div>
                      <div className="flex-1 flex items-center justify-center p-8">
                        <div className="w-full h-full border-2 border-dashed border-[#1E2D45] rounded-lg flex flex-col items-center justify-center bg-[#0D1421]/50">
                          <Truck size={40} className="text-[#1E2D45] mb-2" />
                          <span className="text-[10px] text-[#6B7FA8] uppercase tracking-widest text-center px-4">Select a challan to view...</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex-1 bg-[#080C14] rounded border border-[#F59E0B]/20 overflow-hidden flex flex-col shadow-[0_0_30px_rgba(245,158,11,0.05)]">
                      <div className="p-2 border-b border-[#1E2D45] text-[10px] font-bold text-[#F59E0B] uppercase tracking-widest bg-[#0D1421] flex justify-between">
                        AI EXTRACTED DATA
                        <span className="text-[#0DD9B0]">READY</span>
                      </div>
                      <div className="flex-1 p-6 space-y-4 overflow-y-auto custom-scrollbar">
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-[#6B7FA8] uppercase tracking-widest">Vehicle Number</label>
                          <input type="text" defaultValue="MH12 XX 4421" className="w-full bg-[#111827] border border-[#1E2D45] rounded px-3 py-2 text-sm text-[#E8F0FE] font-mono-data focus:border-[#F59E0B] focus:outline-none focus:ring-1 focus:ring-[#F59E0B]/30 transition-all font-bold" />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-bold text-[#6B7FA8] uppercase tracking-widest">Vendor Name</label>
                          <input type="text" defaultValue="Sai Logistics Pvt Ltd" className="w-full bg-[#111827] border border-[#1E2D45] rounded px-3 py-2 text-sm text-[#E8F0FE] focus:border-[#F59E0B] focus:outline-none transition-all" />
                        </div>

                        <div className="space-y-2">
                          <label className="text-[10px] font-bold text-[#6B7FA8] uppercase tracking-widest">Extracted Items</label>
                          <div className="bg-[#111827] border border-[#1E2D45] rounded-md overflow-hidden">
                            {[
                              { name: 'PCB Boards', qty: 200, unit: 'pcs' },
                              { name: 'Sensors', qty: 50, unit: 'pcs' }
                            ].map((item, idx) => (
                              <div key={idx} className="flex gap-2 p-2 border-b border-[#1E2D45] last:border-0 hover:bg-[#1A2235] transition-colors">
                                <input type="text" defaultValue={item.name} className="flex-1 bg-transparent border-0 text-xs text-[#E8F0FE] focus:ring-0 focus:outline-none" />
                                <input type="text" defaultValue={item.qty} className="w-12 bg-[#080C14] border border-[#1E2D45] rounded px-1 text-xs text-[#0DD9B0] text-center font-bold" />
                                <span className="text-[10px] text-[#6B7FA8] self-center">{item.unit}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-[#6B7FA8] uppercase tracking-widest">Total Weight (KG)</label>
                            <input type="text" defaultValue="14,200" className="w-full bg-[#111827] border border-[#1E2D45] rounded px-3 py-2 text-sm text-[#E8F0FE] font-mono-data font-bold" />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold text-[#6B7FA8] uppercase tracking-widest">Load Type</label>
                            <select className="w-full bg-[#111827] border border-[#1E2D45] rounded px-3 py-2 text-sm text-[#E8F0FE] focus:border-[#F59E0B] focus:outline-none">
                              <option>FULL</option>
                              <option>HALF</option>
                              <option>EMPTY</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-8 flex gap-4">
                    <button
                      onClick={() => showToast('Flagged for correction', 'warning')}
                      className="flex-1 bg-transparent border-2 border-[#F43F5E] text-[#F43F5E] hover:bg-[#F43F5E]/10 font-bold py-4 rounded-lg transition-all uppercase tracking-widest flex items-center justify-center gap-2 text-sm shadow-[0_0_20px_rgba(244,63,94,0.1)] active:scale-95"
                    >
                      <AlertTriangle size={18} />
                      FLAG FOR MISMATCH
                    </button>
                    <button
                      onClick={() => showToast('Challan Digitized!', 'success')}
                      className="flex-1 bg-[#F59E0B] text-black hover:bg-[#D97706] font-bold py-4 rounded-lg transition-all uppercase tracking-widest flex items-center justify-center gap-2 text-sm shadow-[0_0_20px_rgba(245,158,11,0.2)] active:scale-95"
                    >
                      <Package size={18} />
                      APPROVE & DOCK
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>

      {/* BOOKING MODAL WITH RAZORPAY FLOW */}
      {showBookingModal && selectedTruck && (
        <div className="fixed inset-0 bg-[#080C14]/90 backdrop-blur-sm z-[9999] flex justify-center items-center p-4">
          {paymentStep === 'booking' && (
            <div className="bg-[#111827] border-t-4 border-t-[#F59E0B] rounded-lg shadow-2xl w-full max-w-lg overflow-hidden flex flex-col animate-fade-in">
              <div className="bg-[#0D1421] p-4 text-[#E8F0FE] flex justify-between items-center">
                <h3 className="font-bold font-mono text-lg flex items-center gap-2">
                  <Truck size={20} className="text-[#F59E0B]" />
                  CONFIRM FREIGHT BOOKING
                </h3>
                <button onClick={() => setShowBookingModal(false)} className="text-[#6B7FA8] hover:text-white text-2xl">&times;</button>
              </div>

              <div className="p-6 space-y-4 overflow-y-auto max-h-[80vh] custom-scrollbar">
                {/* Selected Truck Details */}
                <div className="bg-[#0D1421] border border-[#1E2D45] rounded-md p-3">
                  <div className="font-bold text-sm text-[#E8F0FE] mb-1">{selectedTruck?.driver || 'Loading...'}</div>
                  <div className="text-xs font-mono text-[#6B7FA8] mb-1">{selectedTruck?.regNumber || '---'} • {selectedTruck?.distance || 'Distance Unknown'}</div>
                  <div className="flex justify-between items-center mt-2">
                    <div className="text-xs font-mono text-[#F59E0B]">₹{selectedTruck?.pricePerKm || 0}/km</div>
                    <div className="text-[10px] font-bold text-[#0DD9B0] bg-[#0DD9B0]/10 px-2 py-0.5 rounded border border-[#0DD9B0]/30 font-mono">
                      AVAILABLE: {(selectedTruck?.availableKg || 0).toLocaleString()} KG / {(selectedTruck?.totalCapacityKg || 0).toLocaleString()} KG
                    </div>
                  </div>
                </div>

                {/* Form Fields */}
                <div>
                  <label className="block text-xs font-bold text-[#6B7FA8] uppercase tracking-wider mb-2">Cargo Description</label>
                  <textarea
                    value={bookingForm.cargoDescription}
                    onChange={(e) => setBookingForm({ ...bookingForm, cargoDescription: e.target.value })}
                    className="w-full border border-[#1E2D45] rounded-md p-3 text-sm bg-[#0D1421] text-[#E8F0FE] focus:ring-2 focus:ring-[#F59E0B] focus:outline-none placeholder-[#6B7FA8]"
                    rows="3"
                    placeholder="Describe the cargo..."
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#6B7FA8] uppercase tracking-wider mb-2">Weight in KG</label>
                    <input
                      type="number"
                      value={bookingForm.weightKg}
                      onChange={(e) => setBookingForm({ ...bookingForm, weightKg: e.target.value })}
                      className="w-full border border-[#1E2D45] rounded-md p-3 text-sm font-mono bg-[#0D1421] text-[#E8F0FE] focus:ring-2 focus:ring-[#F59E0B] focus:outline-none"
                      placeholder="e.g. 1500"
                    />
                  </div>
                </div>

                {/* Pickup Address Section */}
                <div className="space-y-3 pt-2 border-t border-[#1E2D45]">
                  <label className="block text-xs font-bold text-[#0DD9B0] uppercase tracking-wider">Pickup Origin</label>
                  <input
                    type="text"
                    value={bookingForm.pickupAddress.street}
                    onChange={(e) => setBookingForm({ ...bookingForm, pickupAddress: { ...bookingForm.pickupAddress, street: e.target.value } })}
                    className="w-full border border-[#1E2D45] rounded-md p-2.5 text-sm bg-[#0D1421] text-[#E8F0FE] focus:ring-2 focus:ring-[#0DD9B0] focus:outline-none"
                    placeholder="Street Address (Pickup)"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={bookingForm.pickupAddress.city}
                      onChange={(e) => setBookingForm({ ...bookingForm, pickupAddress: { ...bookingForm.pickupAddress, city: e.target.value } })}
                      className="w-full border border-[#1E2D45] rounded-md p-2.5 text-sm bg-[#0D1421] text-[#E8F0FE] focus:ring-2 focus:ring-[#0DD9B0] focus:outline-none"
                      placeholder="City"
                    />
                    <input
                      type="text"
                      value={bookingForm.pickupAddress.pincode}
                      onChange={(e) => setBookingForm({ ...bookingForm, pickupAddress: { ...bookingForm.pickupAddress, pincode: e.target.value } })}
                      className="w-full border border-[#1E2D45] rounded-md p-2.5 text-sm bg-[#0D1421] text-[#E8F0FE] focus:ring-2 focus:ring-[#0DD9B0] focus:outline-none font-mono"
                      placeholder="Pincode"
                    />
                  </div>
                </div>

                {/* Delivery Address Section */}
                <div className="space-y-3 pt-2 border-t border-[#1E2D45]">
                  <label className="block text-xs font-bold text-[#F59E0B] uppercase tracking-wider">Delivery Destination</label>
                  <input
                    type="text"
                    value={bookingForm.deliveryAddress.street}
                    onChange={(e) => setBookingForm({ ...bookingForm, deliveryAddress: { ...bookingForm.deliveryAddress, street: e.target.value } })}
                    className="w-full border border-[#1E2D45] rounded-md p-2.5 text-sm bg-[#0D1421] text-[#E8F0FE] focus:ring-2 focus:ring-[#F59E0B] focus:outline-none"
                    placeholder="Street Address"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={bookingForm.deliveryAddress.city}
                      onChange={(e) => setBookingForm({ ...bookingForm, deliveryAddress: { ...bookingForm.deliveryAddress, city: e.target.value } })}
                      className="w-full border border-[#1E2D45] rounded-md p-2.5 text-sm bg-[#0D1421] text-[#E8F0FE] focus:ring-2 focus:ring-[#F59E0B] focus:outline-none"
                      placeholder="City"
                    />
                    <input
                      type="text"
                      value={bookingForm.deliveryAddress.pincode}
                      onChange={(e) => setBookingForm({ ...bookingForm, deliveryAddress: { ...bookingForm.deliveryAddress, pincode: e.target.value } })}
                      className="w-full border border-[#1E2D45] rounded-md p-2.5 text-sm bg-[#0D1421] text-[#E8F0FE] focus:ring-2 focus:ring-[#F59E0B] focus:outline-none font-mono"
                      placeholder="Pincode"
                    />
                  </div>
                </div>

                {/* Auto-calculated cost */}
                <div className="bg-[#F59E0B]/10 border border-[#F59E0B]/30 rounded-md p-3">
                  <div className="flex justify-between items-center text-xs mb-1">
                    <span className="text-[#6B7FA8]">Distance(km) × Price/km × (Weight/10) = Total Cost</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-xs text-[#6B7FA8]">
                      {calculateCost().distance} km × ₹{selectedTruck?.pricePerKm || 0}/km × {(parseFloat(bookingForm.weightKg) / 1000 || 0).toFixed(1)} tons =
                    </span>
                  </div>
                  <div className="text-2xl font-mono font-bold text-[#F59E0B]">₹{(calculateCost().cost || 0).toLocaleString()}</div>
                </div>

                {/* Capacity Warning */}
                {parseFloat(bookingForm.weightKg) > (selectedTruck?.availableKg || 0) && (
                  <div className="flex items-center gap-2 p-2 bg-red-500/10 border border-red-500/50 rounded text-red-400 text-[10px] font-bold animate-pulse">
                    <AlertTriangle size={14} />
                    LOAD EXCEEDS AVAILABLE CAPACITY ({(selectedTruck?.availableKg || 0).toLocaleString()} KG Max)
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowBookingModal(false)}
                    className="flex-1 px-4 py-2.5 border-2 border-[#F43F5E] text-[#F43F5E] font-bold rounded-md hover:bg-[#F43F5E] hover:text-white transition-colors"
                  >
                    CANCEL
                  </button>
                  <button
                    onClick={handleProceedToPayment}
                    disabled={!bookingForm.weightKg || parseFloat(bookingForm.weightKg) <= 0 || parseFloat(bookingForm.weightKg) > (selectedTruck?.availableKg || 0)}
                    className="flex-1 px-4 py-2.5 bg-gradient-to-r from-[#F59E0B] to-[#D97706] hover:from-[#D97706] hover:to-[#B45309] text-black font-bold rounded-md transition-all shadow-lg disabled:opacity-50 disabled:grayscale disabled:cursor-not-allowed"
                  >
                    PROCEED TO PAYMENT
                  </button>
                </div>
              </div>
            </div>
          )}

          {paymentStep === 'payment' && (
            <div className="bg-[#111827] rounded-lg shadow-2xl w-full max-w-lg overflow-hidden flex flex-col animate-fade-in">
              {/* Razorpay Header */}
              <div className="bg-[#528FF0] p-4 text-white">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-white rounded flex items-center justify-center">
                      <span className="text-[#528FF0] font-bold text-sm">R</span>
                    </div>
                    <span className="text-xl font-bold">Razorpay</span>
                  </div>
                  <button onClick={() => setShowBookingModal(false)} className="text-white/80 hover:text-white text-2xl">&times;</button>
                </div>
              </div>

              <div className="p-6">
                {/* Amount Display */}
                <div className="text-center mb-6">
                  <span className="text-4xl font-bold">₹{calculateCost().cost.toLocaleString('en-IN')}</span>
                </div>

                {/* Payment Tabs */}
                <div className="flex mb-6">
                  <button
                    onClick={() => setPaymentTab('upi')}
                    className={"flex-1 py-3 font-bold transition-colors " + (paymentTab === 'upi' ? 'bg-white text-[#528FF0]' : 'bg-transparent text-white/60 border border-white/30')}
                  >
                    UPI
                  </button>
                  <button
                    onClick={() => setPaymentTab('cards')}
                    className={"flex-1 py-3 font-bold transition-colors " + (paymentTab === 'cards' ? 'bg-white text-[#528FF0]' : 'bg-transparent text-white/60 border border-white/30')}
                  >
                    Cards
                  </button>
                </div>

                {/* UPI Section */}
                {paymentTab === 'upi' && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm text-white mb-2">Enter UPI ID</label>
                      <input
                        type="text"
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        placeholder="yourname@upi"
                        className="w-full border border-white/30 rounded-lg p-3 text-white bg-white/10 placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-white"
                      />
                    </div>
                    <button
                      onClick={() => handlePayment('upi')}
                      className="w-full bg-[#528FF0] hover:bg-[#4169E1] text-white font-bold py-3 rounded-lg transition-colors"
                    >
                      VERIFY & PAY
                    </button>

                    {/* UPI App Icons */}
                    <div className="flex justify-center gap-4 mt-4">
                      <div className="text-center">
                        <div className="w-10 h-10 bg-green-500 rounded-full flex items-center justify-center mb-1">
                          <span className="text-white text-xs font-bold">G</span>
                        </div>
                        <span className="text-white/80 text-xs">GPay</span>
                      </div>
                      <div className="text-center">
                        <div className="w-10 h-10 bg-blue-500 rounded-full flex items-center justify-center mb-1">
                          <span className="text-white text-xs font-bold">P</span>
                        </div>
                        <span className="text-white/80 text-xs">PhonePe</span>
                      </div>
                      <div className="text-center">
                        <div className="w-10 h-10 bg-purple-500 rounded-full flex items-center justify-center mb-1">
                          <span className="text-white text-xs font-bold">P</span>
                        </div>
                        <span className="text-white/80 text-xs">Paytm</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Cards Section */}
                {paymentTab === 'cards' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4 mb-4">
                      <div>
                        <label className="block text-sm text-white mb-2">Card Number</label>
                        <input
                          type="text"
                          value={cardDetails.number}
                          onChange={(e) => setCardDetails({ ...cardDetails, number: e.target.value })}
                          placeholder="XXXX XXXX XXXX XXXX"
                          maxLength={19}
                          className="w-full border border-white/30 rounded-lg p-3 text-white bg-white/10 placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-white"
                        />
                      </div>
                      <div>
                        <label className="block text-sm text-white mb-2">Expiry (MM/YY)</label>
                        <input
                          type="text"
                          value={cardDetails.expiry}
                          onChange={(e) => setCardDetails({ ...cardDetails, expiry: e.target.value })}
                          placeholder="MM/YY"
                          maxLength={5}
                          className="w-full border border-white/30 rounded-lg p-3 text-white bg-white/10 placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-white"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm text-white mb-2">CVV</label>
                        <input
                          type="text"
                          value={cardDetails.cvv}
                          onChange={(e) => setCardDetails({ ...cardDetails, cvv: e.target.value })}
                          placeholder="XXX"
                          maxLength={3}
                          className="w-full border border-white/30 rounded-lg p-3 text-white bg-white/10 placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-white"
                        />
                      </div>
                      <div>
                        <label className="block text-sm text-white mb-2">Name on Card</label>
                        <input
                          type="text"
                          value={cardDetails.name}
                          onChange={(e) => setCardDetails({ ...cardDetails, name: e.target.value })}
                          placeholder="John Doe"
                          className="w-full border border-white/30 rounded-lg p-3 text-white bg-white/10 placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-white"
                        />
                      </div>
                    </div>
                    <button
                      onClick={() => handlePayment('cards')}
                      className="w-full bg-[#528FF0] hover:bg-[#4169E1] text-white font-bold py-3 rounded-lg transition-colors"
                    >
                      PAY ₹{calculateCost().cost.toLocaleString('en-IN')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {paymentStep === 'processing' && (
            <div className="bg-[#111827] rounded-lg shadow-2xl w-full max-w-lg overflow-hidden flex flex-col items-center justify-center p-8 animate-fade-in">
              <div className="w-16 h-16 border-4 border-t-transparent border-[#528FF0] rounded-full animate-spin"></div>
              <div className="mt-4 text-center">
                <div className="text-white text-lg font-bold">Processing payment...</div>
              </div>
            </div>
          )}

          {paymentStep === 'verifying' && (
            <div className="bg-[#111827] rounded-lg shadow-2xl w-full max-w-lg overflow-hidden flex flex-col items-center justify-center p-8 animate-fade-in">
              <div className="w-16 h-16 border-4 border-t-transparent border-[#528FF0] rounded-full animate-spin"></div>
              <div className="mt-4 text-center">
                <div className="text-white text-lg font-bold">Verifying with bank...</div>
              </div>
            </div>
          )}

          {paymentStep === 'confirming' && (
            <div className="bg-[#111827] rounded-lg shadow-2xl w-full max-w-lg overflow-hidden flex flex-col items-center justify-center p-8 animate-fade-in">
              <div className="w-16 h-16 border-4 border-t-transparent border-[#528FF0] rounded-full animate-spin"></div>
              <div className="mt-4 text-center">
                <div className="text-white text-lg font-bold">Confirming booking...</div>
              </div>
            </div>
          )}

          {paymentStep === 'success' && (
            <div className="bg-[#111827] rounded-lg shadow-2xl w-full max-w-lg overflow-y-auto max-h-[90vh] custom-scrollbar flex flex-col items-center justify-center p-8 animate-fade-in">
              {/* Animated Success Checkmark */}
              <div className="relative mb-8">
                <div className="w-24 h-24 border-4 border-[#0DD9B0] rounded-full flex items-center justify-center">
                  <svg className="w-16 h-16" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M9 12l2 2 2-2 7s2.293 0 4.293 0 6-2.293-2-2z"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="text-[#0DD9B0] animate-draw-check"
                    />
                  </svg>
                </div>
              </div>

              <div className="text-center space-y-4">
                <div className="text-2xl font-mono font-bold text-[#0DD9B0] mb-2">PAYMENT SUCCESSFUL</div>
                <div className="text-sm text-[#6B7FA8] mb-4">Transaction ID: <span className="font-mono text-[#F59E0B]">{transactionId}</span></div>
                <div className="text-lg text-white mb-6">Amount paid: <span className="font-mono text-[#F59E0B]">₹{calculateCost().cost.toLocaleString('en-IN')}</span></div>
                <div className="text-sm text-[#E8F0FE] mb-6">Booking ID: <span className="font-mono text-[#F59E0B]">{`BKG-2026-${Math.random().toString(36).substr(2, 9).toUpperCase()}`}</span></div>
                <div className="flex items-center justify-center gap-2 mb-6">
                  <div className="w-2 h-2 bg-[#F59E0B] rounded-full animate-pulse"></div>
                  <span className="text-sm text-white">Booking Status: PENDING ACCEPTANCE</span>
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={handleTrackBooking}
                    className="flex-1 px-4 py-2.5 bg-[#0DD9B0] hover:bg-[#0BAA8D] text-black font-bold rounded-md transition-colors"
                  >
                    TRACK BOOKING
                  </button>
                  <button
                    onClick={handleDone}
                    className="flex-1 px-4 py-2.5 bg-gradient-to-r from-[#F59E0B] to-[#D97706] hover:from-[#D97706] hover:to-[#B45309] text-black font-bold rounded-md transition-all"
                  >
                    DONE
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {showAddItemModal && (
        <div className="fixed inset-0 bg-black/70 z-[100] flex justify-center items-center p-4 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#111827] border border-[#1E2D45] rounded-lg shadow-2xl w-full max-w-lg overflow-hidden flex flex-col">
            <div className="bg-[#0D1421] p-4 text-[#E8F0FE] flex justify-between items-center border-b-2 border-[#0DD9B0]">
              <h3 className="font-bold flex items-center gap-2"><Plus size={20} className="text-[#0DD9B0]" /> Add New SKU</h3>
              <button onClick={() => setShowAddItemModal(false)} className="text-[#6B7FA8] hover:text-white text-2xl">&times;</button>
            </div>
            <div className="p-6 space-y-4 overflow-y-auto max-h-[80vh] custom-scrollbar">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#6B7FA8] uppercase tracking-wider mb-2">Item SKU</label>
                  <input type="text" className="w-full border border-[#1E2D45] rounded-md p-3 text-sm font-mono-data bg-[#0D1421] text-[#E8F0FE] focus:ring-2 focus:ring-[#0DD9B0] focus:outline-none" placeholder="e.g. SKU-9912" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#6B7FA8] uppercase tracking-wider mb-2">Category</label>
                  <select className="w-full border border-[#1E2D45] rounded-md p-3 text-sm bg-[#0D1421] text-[#E8F0FE] focus:ring-2 focus:ring-[#0DD9B0] focus:outline-none">
                    <option>Electronics</option><option>Steel</option><option>Pharma</option><option>FMCG</option><option>Machinery</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#6B7FA8] uppercase tracking-wider mb-2">Item Name</label>
                <input type="text" className="w-full border border-[#1E2D45] rounded-md p-3 text-sm bg-[#0D1421] text-[#E8F0FE] focus:ring-2 focus:ring-[#0DD9B0] focus:outline-none" placeholder="e.g. Industrial Pipe" />
              </div>
            </div>
            <div className="p-4 bg-[#0D1421] border-t border-[#1E2D45] flex gap-3">
              <button onClick={() => setShowAddItemModal(false)} className="flex-1 px-4 py-2.5 border border-[#1E2D45] text-[#6B7FA8] font-bold rounded-md hover:bg-[#1A2235]">CANCEL</button>
              <button onClick={handleSaveItem} className="flex-1 px-4 py-2.5 bg-[#0DD9B0] hover:bg-[#079A7D] text-black font-bold rounded-md shadow-lg shadow-[#0DD9B0]/20">SAVE ITEM</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ManagerDashboard;
