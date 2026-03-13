import React, { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate, useParams } from 'react-router-dom';
import MobileBottomTabs from '../../components/layout/MobileBottomTabs';
import { Map, Package, Truck, IndianRupee, MapPin, CheckSquare, Camera, Navigation, UserCircle, CheckCircle2, Star, LogOut, Volume2, Bell, Zap } from 'lucide-react';
import { useSocket } from '../../services/SocketProvider';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import StatusPill from '../../components/ui/StatusPill';
import { MapContainer, TileLayer, Marker, Popup, Polyline } from 'react-leaflet';
import L from 'leaflet';

// Helper: Calculate distance between two coordinates in km
const getDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371; // Radius of the earth in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c; // Distance in km
};

// Driver Sub-screens
const RouteTab = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { socket } = useSocket();
  const [stops, setStops] = useState([]);
  const [driverLocation, setDriverLocation] = useState({ lat: 19.1500, lng: 73.0200 });

  // Custom marker icons
  const createStopIcon = (color, number) => {
    return L.divIcon({
      className: '',
      html: `
        <div style="
          width: 24px;
          height: 24px;
          background: ${color};
          border-radius: 50%;
          border: 2px solid white;
          box-shadow: 0 2px 8px rgba(0,0,0,0.4);
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: 'JetBrains Mono', monospace;
          font-weight: bold;
          font-size: 12px;
          color: white;
        ">
          ${number}
        </div>
      `,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });
  };

  // Fetch real stops (Bookings)
  useEffect(() => {
    const fetchStops = async () => {
      try {
        const token = localStorage.getItem('logivision_token');
        const headers = { 'Authorization': `Bearer ${token}` };

        // Fetch Booking Stops
        const bookingRes = await fetch(`http://localhost:5000/api/freight/bookings?driverId=${user?._id}&status=ACCEPTED,IN_TRANSIT`, { headers });
        const bookingData = await bookingRes.json();

        // Fetch Challan Stops (Inbound)
        const challanRes = await fetch(`http://localhost:5000/api/challans?driverId=${user?._id}&status=PENDING`, { headers });
        const challanData = await challanRes.json();

        let allStops = [];

        if (bookingData.success) {
          allStops = [...allStops, ...bookingData.data.bookings.map(book => ({
            id: book._id,
            type: 'OUTBOUND',
            bookingId: book.bookingId,
            address: `${book.deliveryAddress.street}, ${book.deliveryAddress.city}`,
            cargo: book.cargoDescription,
            eta: book.estimatedArrivalTime ? new Date(book.estimatedArrivalTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'TBD',
            status: book.status === 'IN_TRANSIT' ? 'NEXT' : 'PENDING',
            lat: book.deliveryAddress.coordinates?.lat || 19.2813,
            lng: book.deliveryAddress.coordinates?.lng || 73.0587
          }))];
        }

        if (challanData.success) {
          allStops = [...allStops, ...challanData.data.challans.map(challan => ({
            id: challan._id,
            type: 'INBOUND',
            bookingId: challan.challanId,
            address: `TO: ${challan.deliveryAddress?.city || 'Warehouse'}`,
            cargo: `Inbound Cargo: ${challan.vendorName}`,
            eta: challan.eta ? new Date(challan.eta).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'TBD',
            status: 'PENDING',
            lat: challan.deliveryAddress?.coordinates?.lat || 18.9712,
            lng: challan.deliveryAddress?.coordinates?.lng || 72.9234
          }))];
        }

        setStops(allStops);
      } catch (err) {
        console.error('Error fetching driver stops:', err);
      }
    };

    if (user?._id) fetchStops();
  }, [user]);

  // Live Location Sync
  useEffect(() => {
    if (!socket || !user?._id) return;

    const interval = setInterval(async () => {
      const newLoc = {
        lat: driverLocation.lat + (Math.random() - 0.5) * 0.001,
        lng: driverLocation.lng + (Math.random() - 0.5) * 0.001
      };
      setDriverLocation(newLoc);

      // Persist to API if we have an active stop
      const activeStop = stops.find(s => s.status === 'NEXT') || stops[0];
      if (activeStop) {
        try {
          const token = localStorage.getItem('logivision_token');
          const endpoint = activeStop.type === 'OUTBOUND'
            ? `http://localhost:5000/api/freight/bookings/${activeStop.id}/location`
            : `http://localhost:5000/api/challans/${activeStop.bookingId}/location`;

          await fetch(endpoint, {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
              lat: newLoc.lat,
              lng: newLoc.lng,
              status: activeStop.type === 'OUTBOUND' ? 'IN_TRANSIT' : 'PENDING'
            })
          });
        } catch (err) {
          console.error('Failed to persist location:', err);
        }
      }
    }, 15000);

    return () => clearInterval(interval);
  }, [socket, user, stops, driverLocation]);

  const completedCount = stops.filter(s => s.status === 'DELIVERED').length;
  const routeCoordinates = stops.length > 0 ? stops.map(s => [s.lat, s.lng]) : [[19.0760, 72.8777]];
  const completedSegment = routeCoordinates.slice(0, completedCount + 1);
  const pendingSegment = routeCoordinates.slice(completedCount);

  return (
    <div className="flex flex-col h-full animate-fade-in bg-[#080C14]">
      <div className="h-[280px] w-full relative border-b border-[#1E2D45]">
        <MapContainer
          center={[19.0760, 72.8777]}
          zoom={10}
          style={{ height: '100%', width: '100%', background: '#080C14' }}
          zoomControl={false}
          attributionControl={false}
        >
          <TileLayer url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" />
          <Polyline positions={completedSegment} pathOptions={{ color: '#F59E0B', weight: 3 }} />
          <Polyline positions={pendingSegment} pathOptions={{ color: '#3D4F6B', weight: 2, dashArray: '6 6' }} />
          {stops.map((stop, index) => (
            <Marker
              key={stop.id}
              position={[stop.lat, stop.lng]}
              icon={createStopIcon(stop.status === 'DELIVERED' ? '#0DD9B0' : (stop.status === 'NEXT' ? '#F59E0B' : '#6B7FA8'), index + 1)}
            />
          ))}
          <Marker position={[driverLocation.lat, driverLocation.lng]} icon={L.divIcon({ className: 'bg-[#38BDF8] w-4 h-4 rounded-full border-2 border-white' })} />
        </MapContainer>
        <div className="absolute top-3 right-3 bg-[#111827] border border-[#F59E0B] rounded-md p-2.5 z-[1000] shadow-lg">
          <div className="text-xs text-[#6B7FA8] uppercase tracking-wider mb-1.5 font-bold">Route Progress</div>
          <div className="text-sm text-[#E8F0FE] font-mono-data">{completedCount} of {stops.length} stops</div>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4 space-y-3 bg-[#080C14]">
        {stops.map((stop, index) => (
          <div
            key={stop.id}
            onClick={() => stop.status !== 'DELIVERED' && navigate(`/driver/stop/${stop.id}`)}
            className={`bg-[#0D1421] border border-[#1E2D45] rounded-xl p-4 flex gap-4 hover:border-[#F59E0B] transition-all cursor-pointer relative ${stop.status === 'DELIVERED' ? 'opacity-60 grayscale' : 'shadow-lg'}`}
          >
            <div className="flex flex-col items-center shrink-0">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${stop.status === 'DELIVERED' ? 'bg-[#0DD9B0] text-black' : (stop.status === 'NEXT' ? 'bg-[#F59E0B] text-black' : 'bg-[#1E2D45] text-white')}`}>
                {stop.status === 'DELIVERED' ? <CheckSquare size={16} /> : index + 1}
              </div>
              {index < stops.length - 1 && <div className="w-[2px] h-full bg-[#1E2D45] my-1"></div>}
            </div>
            <div className="flex-1 pt-0.5">
              <div className={`font-bold text-lg mb-1 leading-tight ${stop.status === 'DELIVERED' ? 'line-through text-gray-400' : 'text-white'}`}>
                {stop.address}
              </div>
              <div className="text-[#6B7FA8] text-sm mb-2">{stop.cargo}</div>
              <div className="flex justify-between items-center">
                <span className={`font-mono-data text-sm font-bold ${stop.status === 'NEXT' ? 'text-[#F59E0B]' : 'text-gray-500'}`}>ETA: {stop.eta}</span>
                <StatusPill status={stop.status === 'DELIVERED' ? 'COMPLETED' : (stop.status === 'NEXT' ? 'IN TRANSIT' : 'PENDING')} />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const StopDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const showToast = useToast();
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [podState, setPodState] = useState('IDLE');

  useEffect(() => {
    const fetchBooking = async () => {
      try {
        const token = localStorage.getItem('logivision_token');
        const res = await fetch(`http://localhost:5000/api/freight/bookings/${id}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
          setBooking(data.data.booking);
        }
      } catch (err) {
        showToast('Error loading booking details', 'error');
      } finally {
        setLoading(false);
      }
    };
    if (id) fetchBooking();
  }, [id, showToast]);

  const handleDelivery = async () => {
    setPodState('UPLOADING');
    try {
      const token = localStorage.getItem('logivision_token');
      const res = await fetch(`http://localhost:5000/api/freight/bookings/${id}/complete`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ notes: 'Delivered via Driver App' })
      });
      const data = await res.json();
      if (data.success) {
        setPodState('SAVED');
        showToast('Proof of Delivery uploaded and job completed!', 'success');
        setTimeout(() => navigate('/driver'), 1500);
      } else {
        throw new Error(data.message);
      }
    } catch (err) {
      setPodState('IDLE');
      showToast(err.message || 'Error completing delivery', 'error');
    }
  };

  if (loading) return <div className="h-full flex items-center justify-center bg-black"><div className="w-8 h-8 rounded-full border-t-2 border-[#F59E0B] animate-spin"></div></div>;
  if (!booking) return <div className="h-full flex items-center justify-center bg-black text-[#6B7FA8]">Booking not found</div>;

  return (
    <div className="flex flex-col h-full bg-[#080C14] animate-[slideInRight_0.3s_ease-out]">
      <div className="p-4 border-b border-[#1E2D45] bg-[#1A2235] flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="text-[#6B7FA8] p-1">&larr; Back</button>
        <h2 className="flex-1 text-center font-bold text-white mr-8 text-lg">Stop Details</h2>
      </div>
      <div className="p-6 space-y-6 flex-1 overflow-auto">
        <div className="text-center">
          <div className="text-[10px] text-[#0DD9B0] font-bold uppercase tracking-widest mb-1">Pickup From</div>
          <h2 className="text-lg font-bold text-white mb-4">{booking.pickupAddress.street}, {booking.pickupAddress.city}</h2>
          <div className="text-[10px] text-[#F59E0B] font-bold uppercase tracking-widest mb-1">Deliver To</div>
          <h1 className="text-2xl font-bold text-white mb-2 leading-tight">{booking.deliveryAddress.street}, {booking.deliveryAddress.city}</h1>
          <p className="text-[#6B7FA8] font-mono-data">ETA: {booking.estimatedArrivalTime ? new Date(booking.estimatedArrivalTime).toLocaleTimeString() : 'TBD'}</p>
        </div>
        <div className="bg-[#1A2235] border-l-4 border-l-[#F59E0B] p-4 rounded-r-lg space-y-3">
          <div className="flex justify-between text-sm"><span className="text-gray-400">Cargo</span><span className="font-bold text-white">{booking.cargoDescription}</span></div>
          <div className="flex justify-between text-sm"><span className="text-gray-400">Total Weight</span><span className="font-mono-data text-white font-bold">{booking.weightKg} KG</span></div>
          <div className="pt-3 border-t border-[#1E2D45]"><span className="text-xs text-[#F59E0B] uppercase font-bold tracking-wider block mb-1">Instructions</span><p className="text-sm text-gray-300">{booking.notes || 'No special instructions.'}</p></div>
        </div>
        <button onClick={() => showToast('Navigation starting...', 'info')} className="w-full bg-gradient-to-r from-[#F59E0B] to-[#D97706] text-black font-bold py-4 rounded-lg flex items-center justify-center gap-2"><Navigation size={20} /> NAVIGATE</button>
        {podState === 'IDLE' ? (
          <button onClick={handleDelivery} className="w-full border-2 border-[#0DD9B0] text-[#0DD9B0] font-bold py-4 rounded-lg flex items-center justify-center gap-2 mt-4"><Camera size={20} /> MARK DELIVERED</button>
        ) : (
          <div className="w-full bg-[#1A2235] py-4 rounded-lg flex items-center justify-center gap-3 mt-4">
            <span className="text-[#0DD9B0] font-bold">{podState === 'UPLOADING' ? 'UPLOADING...' : 'DELIVERED'}</span>
          </div>
        )}
      </div>
    </div>
  );
};

const FreightTab = () => {
  const showToast = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { socket } = useSocket();
  const [truck, setTruck] = useState(null);
  const [incomingJobs, setIncomingJobs] = useState([]);
  const [marketStats, setMarketStats] = useState({ averageMonthlyRate: 45, totalMarketBookings: 0 });
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);

  const CARGO_CATEGORIES = [
    { id: 'ELECTRONICS', label: 'Electronics', color: '#38BDF8' },
    { id: 'FMCG', label: 'FMCG', color: '#F59E0B' },
    { id: 'AUTO_PARTS', label: 'Auto Parts', color: '#F43F5E' },
    { id: 'PHARMA', label: 'Pharma', color: '#0DD9B0' },
    { id: 'TEXTILES', label: 'Textiles', color: '#A855F7' },
    { id: 'GENERAL', label: 'Any Cargo', color: '#6B7FA8' }
  ];

  useEffect(() => {
    const fetchMarketData = async () => {
      try {
        const token = localStorage.getItem('logivision_token');
        const headers = { 'Authorization': `Bearer ${token}` };

        // 1. Fetch My Truck State
        const truckRes = await fetch(`http://localhost:5000/api/freight/my-truck`, { headers });
        const truckData = await truckRes.json();
        if (truckData.success) {
          setTruck(truckData.data.truck);
        }

        // 2. Fetch Market Stats
        const statsRes = await fetch(`http://localhost:5000/api/freight/market/stats`, { headers });
        const statsData = await statsRes.json();
        if (statsData.success) {
          setMarketStats(statsData.data);
        }

        // 3. Fetch Available/Pending Market Jobs
        const jobsRes = await fetch(`http://localhost:5000/api/freight/bookings?driverId=${user?._id}&status=PENDING`, { headers });
        const jobsData = await jobsRes.json();
        if (jobsData.success) {
          setIncomingJobs(jobsData.data.bookings);
        }
      } catch (err) {
        console.error('Market fetch failed:', err);
      } finally {
        setLoading(false);
      }
    };

    if (user?._id) fetchMarketData();
  }, [user]);

  // Real-time socket listener for new jobs
  useEffect(() => {
    if (!socket || !user?._id) return;

    const handleNewFreight = (data) => {
      if (data.booking.driverId?._id === user?._id || data.booking.driverId === user?._id) {
        setIncomingJobs(prev => [data.booking, ...prev.filter(j => j._id !== data.booking._id)]);
        showToast(`New request from ${data.booking.createdBy?.name || 'Manager'}!`, 'info');
      }
    };

    socket.on('freight:available', handleNewFreight);
    return () => socket.off('freight:available');
  }, [socket, user, showToast]);

  const updateMarketStatus = async (updates) => {
    setUpdating(true);
    try {
      const token = localStorage.getItem('logivision_token');
      const res = await fetch(`http://localhost:5000/api/freight/my-truck/market`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(updates)
      });
      const data = await res.json();
      if (data.success) {
        setTruck(data.data.truck);
        showToast('Market availability updated!', 'success');
      }
    } catch (err) {
      showToast('Update failed', 'error');
    } finally {
      setUpdating(false);
    }
  };

  const handleToggleCargo = (category) => {
    const current = truck?.cargoPreferences || [];
    const updated = current.includes(category)
      ? current.filter(c => c !== category)
      : [...current, category];
    updateMarketStatus({ cargoPreferences: updated });
  };

  const handleLoadChange = (e) => {
    const val = parseInt(e.target.value);
    setTruck(prev => {
      if (!prev) return prev;
      return { ...prev, currentLoadKg: val, availableCapacityPercent: 100 - (val / prev.totalCapacityKg * 100) };
    });
  };

  const handleAcceptJob = async (jobId) => {
    try {
      const token = localStorage.getItem('logivision_token');
      const res = await fetch(`http://localhost:5000/api/freight/bookings/${jobId}/accept`, {
        method: 'PATCH',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ estimatedArrivalTime: new Date(Date.now() + 3600 * 1000) })
      });

      if (res.ok) {
        showToast('Job accepted! Moving to your route.', 'success');
        navigate('/driver');
      }
    } catch (err) {
      showToast('Action failed', 'error');
    }
  };

  if (loading) return (
    <div className="flex-1 flex items-center justify-center bg-[#080C14]">
      <div className="w-10 h-10 border-4 border-[#F59E0B] border-t-transparent rounded-full animate-spin"></div>
    </div>
  );

  return (
    <div className="flex flex-col h-full bg-[#080C14] overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-[#1E2D45] bg-[#0D1421] shrink-0">
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <Truck className="text-[#F59E0B]" /> Freight Market
        </h2>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6 custom-scrollbar pb-10">
        {/* Capacity Overview */}
        <div className="text-center py-4 bg-[#0D1421]/50 rounded-2xl border border-[#1E2D45] relative overflow-hidden">
          <div className="relative z-10">
            <h1 className="text-3xl font-mono-data font-black text-[#F59E0B] tracking-tighter">
              {truck ? (truck.availableCapacityPercent || 0).toFixed(0) : 100}% CAPACITY FREE
            </h1>
            <p className="text-[#6B7FA8] text-[10px] mt-1 uppercase tracking-widest font-bold">
              Broadcast availability to earn more
            </p>
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-[#F59E0B]/5 to-transparent"></div>
        </div>

        {/* Vehicle Load Card */}
        <div className="bg-[#111827] border border-[#1E2D45] rounded-2xl p-5 shadow-xl">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 rounded-full bg-[#38BDF8]/10 flex items-center justify-center text-[#38BDF8]">
              <Truck size={20} />
            </div>
            <div>
              <h3 className="text-white font-bold text-sm">Vehicle Load Status</h3>
              <p className="text-[10px] text-[#6B7FA8] uppercase font-bold tracking-widest">Total: {truck?.totalCapacityKg || 0} KG</p>
            </div>
          </div>

          <div className="space-y-6">
            <div>
              <div className="flex justify-between items-center mb-3">
                <span className="text-[#E8F0FE] text-xs font-bold">Current Load:</span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    value={truck?.currentLoadKg || 0}
                    onChange={(e) => updateMarketStatus({ currentLoadKg: parseInt(e.target.value) })}
                    className="w-20 bg-[#080C14] border border-[#1E2D45] rounded px-2 py-1 text-right text-[#F59E0B] font-mono-data text-xs"
                  />
                  <span className="text-[#6B7FA8] font-bold text-[10px]">KG</span>
                </div>
              </div>
              <input
                type="range"
                min="0"
                max={truck?.totalCapacityKg || 25000}
                value={truck?.currentLoadKg || 0}
                onChange={handleLoadChange}
                onMouseUp={() => truck && updateMarketStatus({ currentLoadKg: truck.currentLoadKg })}
                onTouchEnd={() => truck && updateMarketStatus({ currentLoadKg: truck.currentLoadKg })}
                className="w-full accent-[#38BDF8] h-1.5 bg-[#1E2D45] rounded-full appearance-none cursor-pointer"
              />
              <div className="flex justify-between mt-2">
                <span className="text-[10px] font-bold text-[#0DD9B0]">AVAILABLE: {(truck?.totalCapacityKg || 0) - (truck?.currentLoadKg || 0)} KG</span>
                <span className="text-[10px] font-bold text-[#6B7FA8]">{(100 - (truck?.availableCapacityPercent || 0)).toFixed(1)}% USED</span>
              </div>
            </div>
          </div>
        </div>

        {/* Pricing Strategy Card */}
        <div className="bg-[#111827] border border-[#1E2D45] rounded-2xl p-5 shadow-xl">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 rounded-full bg-[#0DD9B0]/10 flex items-center justify-center text-[#0DD9B0]">
              <IndianRupee size={20} />
            </div>
            <div>
              <h3 className="text-white font-bold text-sm">Pricing Strategy</h3>
              <p className="text-[10px] text-[#6B7FA8] uppercase font-bold tracking-widest">Optimize your earnings</p>
            </div>
          </div>

          <div className="space-y-6">
            <div className="bg-[#080C14] p-4 rounded-xl border border-[#1E2D45] flex items-center justify-between">
              <div>
                <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mb-1">Your Rate per KM</p>
                <div className="flex items-center gap-2">
                  <span className="text-[#F59E0B] font-bold">₹</span>
                  <input
                    type="number"
                    value={truck?.pricePerKm || 0}
                    onChange={(e) => setTruck(prev => ({ ...prev, pricePerKm: parseInt(e.target.value) }))}
                    onBlur={(e) => updateMarketStatus({ pricePerKm: parseInt(e.target.value) })}
                    className="w-16 bg-transparent border-none text-2xl font-mono-data font-black text-[#F59E0B] focus:ring-0 p-0"
                  />
                </div>
              </div>
              <div className="text-right">
                <div className={`text-[9px] font-black px-2 py-0.5 rounded-full inline-block mb-1 ${(truck?.pricePerKm || 0) <= marketStats.averageMonthlyRate
                  ? 'bg-[#0DD9B0]/10 text-[#0DD9B0]'
                  : 'bg-[#F43F5E]/10 text-[#F43F5E]'
                  }`}>
                  {(truck?.pricePerKm || 0) <= marketStats.averageMonthlyRate ? 'COMPETITIVE' : 'PREMIUM RATE'}
                </div>
                <p className="text-[10px] text-gray-500 font-bold uppercase">MKT AVG: ₹{marketStats.averageMonthlyRate}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Specialized cargo details */}
        <div className="space-y-3">
          <h3 className="text-[#6B7FA8] text-[10px] font-bold uppercase tracking-[0.2em] ml-2">Market Description</h3>
          <div className="bg-[#111827] border border-[#1E2D45] rounded-2xl p-4 shadow-xl">
            <textarea
              placeholder="Tell managers about your specialization... (e.g., 'Expert in fragile glass transport')"
              value={truck?.cargoDescription || ''}
              onChange={(e) => setTruck(prev => ({ ...prev, cargoDescription: e.target.value }))}
              onBlur={(e) => updateMarketStatus({ cargoDescription: e.target.value })}
              className="w-full bg-[#080C14] border border-[#1E2D45] rounded-xl p-3 text-xs text-white placeholder:text-gray-600 focus:border-[#F59E0B] transition-all min-h-[80px]"
            />
          </div>
        </div>

        {/* Preferred Cargo */}
        <div className="space-y-3">
          <h3 className="text-[#6B7FA8] text-[10px] font-bold uppercase tracking-[0.2em] ml-2">Preferred Cargo</h3>
          <div className="grid grid-cols-2 gap-3">
            {CARGO_CATEGORIES.map(cat => (
              <button
                key={cat.id}
                onClick={() => handleToggleCargo(cat.id)}
                disabled={updating}
                className={`py-4 rounded-xl border-2 transition-all flex flex-col items-center justify-center gap-2 ${truck?.cargoPreferences?.includes(cat.id)
                  ? 'bg-[#1A2235] border-[#F59E0B] shadow-[0_0_15px_rgba(245,158,11,0.2)] scale-[1.02]'
                  : 'bg-[#0D1421] border-[#1E2D45] opacity-50'
                  }`}
              >
                <div
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: truck?.cargoPreferences?.includes(cat.id) ? cat.color : '#4B5563' }}
                ></div>
                <span className={`text-[11px] font-bold uppercase tracking-wider ${truck?.cargoPreferences?.includes(cat.id) ? 'text-white' : 'text-[#6B7FA8]'}`}>
                  {cat.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Real-time Jobs Section */}
        <div className="space-y-4">
          <div className="flex items-center justify-between ml-2">
            <h3 className="text-[#F59E0B] text-[10px] font-bold uppercase tracking-[0.2em]">Live Job Marketplace</h3>
            <div className="flex gap-1 items-center">
              <span className="w-1.5 h-1.5 rounded-full bg-[#0DD9B0] animate-pulse"></span>
              <span className="text-[9px] text-[#0DD9B0] font-bold">ONLINE</span>
            </div>
          </div>

          <div className="space-y-4">
            {incomingJobs.length === 0 ? (
              <div className="py-12 border-2 border-dashed border-[#1E2D45] rounded-3xl flex flex-col items-center justify-center opacity-40">
                <Package size={32} className="text-[#6B7FA8] mb-3" />
                <p className="text-xs text-[#6B7FA8] font-bold">Waiting for booking requests...</p>
              </div>
            ) : (
              incomingJobs.map(job => (
                <div key={job._id} className="bg-[#1A2235] rounded-2xl p-5 border border-[#1E2D45] shadow-2xl animate-[slideInUp_0.4s_ease-out] relative overflow-hidden group">
                  <div className="absolute top-0 right-0 px-4 py-1 bg-[#F59E0B] text-black text-[10px] font-black uppercase tracking-tighter rounded-bl-xl z-10 shadow-lg">
                    HOT REQUEST
                  </div>

                  <div className="flex justify-between items-start mb-6">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[10px] text-[#0DD9B0] font-bold uppercase tracking-widest">{job.createdBy?.name || 'Manager'}</span>
                        <span className="text-[10px] text-[#6B7FA8]">wants your service</span>
                      </div>
                      <h4 className="text-white font-bold text-lg leading-tight uppercase">{job.cargoDescription}</h4>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-mono-data font-black text-[#F59E0B]">₹{job.totalCost?.toLocaleString()}</div>
                      <div className="text-[9px] text-[#6B7FA8] font-bold uppercase">Estimated Pay</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 bg-[#080C14]/50 p-4 rounded-xl border border-[#1E2D45] mb-6">
                    <div className="flex flex-col items-center shrink-0">
                      <div className="w-2.5 h-2.5 rounded-full border-2 border-[#F59E0B]"></div>
                      <div className="w-px h-6 bg-gradient-to-b from-[#F59E0B] to-[#0DD9B0]"></div>
                      <div className="w-2.5 h-2.5 rounded-full bg-[#0DD9B0]"></div>
                    </div>
                    <div className="flex-1 space-y-3">
                      <div>
                        <div className="text-[9px] text-gray-500 font-bold uppercase tracking-widest leading-none mb-1">From</div>
                        <div className="text-white text-xs font-bold truncate">{job.pickupAddress?.city || 'Origin'}</div>
                      </div>
                      <div>
                        <div className="text-[9px] text-gray-400 font-bold uppercase tracking-widest leading-none mb-1">Deliver To</div>
                        <div className="text-white text-xs font-bold truncate">{job.deliveryAddress?.city || 'Destination'}</div>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-4 mb-6">
                    <div className="flex-1 bg-[#080C14] p-3 rounded-xl border border-[#1E2D45] text-center">
                      <div className="text-[9px] text-gray-500 font-bold uppercase">Weight</div>
                      <div className="text-white text-sm font-mono-data font-bold">{job.weightKg} KG</div>
                    </div>
                    <div className="flex-1 bg-[#080C14] p-3 rounded-xl border border-[#1E2D45] text-center">
                      <div className="text-[9px] text-gray-500 font-bold uppercase">Dist.</div>
                      <div className="text-white text-sm font-mono-data font-bold">{job.distanceKm} KM</div>
                    </div>
                  </div>

                  <button
                    onClick={() => handleAcceptJob(job._id)}
                    className="w-full bg-[#F59E0B] hover:bg-[#D97706] text-black font-black py-4 rounded-xl transition-all shadow-[0_4px_20px_rgba(245,158,11,0.2)] text-xs uppercase tracking-widest active:scale-95"
                  >
                    ACCEPT AND BOOK TRUCK
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const EarningsTab = () => {
  const { user } = useAuth();
  const [earnings, setEarnings] = useState({ total: 0, transactions: [] });

  useEffect(() => {
    const fetchEarnings = async () => {
      try {
        const token = localStorage.getItem('logivision_token');
        const res = await fetch(`http://localhost:5000/api/freight/bookings?driverId=${user?._id}&status=COMPLETED`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
          const total = data.data.bookings.reduce((acc, b) => acc + (b.totalCost || 0), 0);
          setEarnings({ total, transactions: data.data.bookings });
        }
      } catch (err) { console.error(err); }
    };
    if (user?._id) fetchEarnings();
  }, [user]);

  return (
    <div className="flex flex-col h-full bg-[#080C14]">
      <div className="p-8 bg-[#1A2235] border-b border-[#F59E0B] text-center">
        <h2 className="text-xs font-bold text-gray-400 uppercase mb-2">Total Earnings</h2>
        <div className="text-4xl font-mono-data font-bold text-[#F59E0B]">₹{earnings.total.toLocaleString()}</div>
      </div>
      <div className="p-4 flex-1 overflow-auto space-y-4">
        {earnings.transactions.map(t => (
          <div key={t._id} className="bg-[#0D1421] border border-[#1E2D45] p-4 rounded-xl flex justify-between items-center">
            <div><div className="font-bold text-white">{t.deliveryAddress.city} trip</div><div className="text-xs text-gray-500">{new Date(t.updatedAt).toLocaleDateString()}</div></div>
            <div className="text-[#0DD9B0] font-bold">₹{t.totalCost}</div>
          </div>
        ))}
      </div>
    </div>
  );
};

const DriverProfileTab = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [truck, setTruck] = useState(null);
  const [stats, setStats] = useState({ todayDeliveries: 0, totalDistance: 0, todayEarnings: 0 });
  const [activeBooking, setActiveBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [editData, setEditData] = useState({ regNo: '', make: '', model: '', totalCapacityKg: 0 });
  const showToast = useToast();

  useEffect(() => {
    const fetchProfileData = async () => {
      try {
        const token = localStorage.getItem('logivision_token');
        const headers = { 'Authorization': `Bearer ${token}` };

        // 1. Fetch My Truck
        const truckRes = await fetch(`http://localhost:5000/api/freight/my-truck`, { headers });
        const truckData = await truckRes.json();
        if (truckData.success) {
          setTruck(truckData.data.truck);
          setEditData({
            regNo: truckData.data.truck.regNo,
            make: truckData.data.truck.make,
            model: truckData.data.truck.model,
            totalCapacityKg: truckData.data.truck.totalCapacityKg
          });
        }

        // 2. Fetch Today's Stats & Active Route
        const bookingsRes = await fetch(`http://localhost:5000/api/freight/bookings?driverId=${user?._id}`, { headers });
        const bookingsData = await bookingsRes.json();
        if (bookingsData.success) {
          const bookings = bookingsData.data.bookings;

          // Current active route (IN_TRANSIT or PENDING)
          const active = bookings.find(b => ['IN_TRANSIT', 'PENDING'].includes(b.status));
          setActiveBooking(active);

          // Today's Stats (Completed)
          const today = new Date().setHours(0, 0, 0, 0);
          const completedToday = bookings.filter(b => b.status === 'COMPLETED' && new Date(b.completedAt) >= today);

          setStats({
            todayDeliveries: completedToday.length,
            totalDistance: completedToday.reduce((acc, b) => acc + (b.distanceKm || 0), 0),
            todayEarnings: completedToday.reduce((acc, b) => acc + (b.totalCost || 0), 0)
          });
        }
      } catch (err) {
        console.error('Profile fetch failed:', err);
      } finally {
        setLoading(false);
      }
    };

    if (user?._id) fetchProfileData();
  }, [user]);

  const handleLogout = () => {
    localStorage.clear();
    navigate('/login');
  };

  const handleUpdateVehicle = async () => {
    setUpdating(true);
    try {
      const token = localStorage.getItem('logivision_token');
      const res = await fetch(`http://localhost:5000/api/freight/my-truck`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(editData)
      });
      const data = await res.json();
      if (data.success) {
        setTruck(data.data.truck);
        showToast('Vehicle information updated!', 'success');
        setIsEditing(false);
      } else {
        showToast(data.message || 'Update failed', 'error');
      }
    } catch (err) {
      showToast('Connection error', 'error');
    } finally {
      setUpdating(false);
    }
  };

  if (loading) return (
    <div className="flex-1 flex items-center justify-center bg-[#080C14]">
      <div className="w-10 h-10 border-4 border-[#F59E0B] border-t-transparent rounded-full animate-spin"></div>
    </div>
  );

  return (
    <div className="flex flex-col h-full bg-[#080C14] overflow-y-auto custom-scrollbar pb-24">
      {/* Profile Header */}
      <div className="flex flex-col items-center pt-10 pb-6 px-6 relative">
        <div className="w-24 h-24 rounded-full border-2 border-[#1E2D45] flex items-center justify-center mb-4 bg-[#0D1421] shadow-[0_0_20px_rgba(0,0,0,0.5)]">
          <UserCircle size={60} className="text-[#6B7FA8]" />
        </div>

        <h2 className="text-2xl font-bold text-white tracking-tight mb-1">{user?.name}</h2>

        <div className="bg-[#F59E0B] text-black text-[10px] font-black px-4 py-1 rounded-full uppercase tracking-widest mb-3">
          Truck Driver
        </div>

        <div className="text-[#0DD9B0] font-mono-data font-bold text-sm tracking-[0.2em] mb-3">
          {truck?.regNo || 'NO VEHICLE'}
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex gap-0.5">
            {[1, 2, 3, 4].map(s => <Star key={s} size={14} fill="#F59E0B" className="text-[#F59E0B]" />)}
            <Star size={14} className="text-[#F59E0B]" />
          </div>
          <span className="text-[#F59E0B] text-xs font-bold ml-1">4.8 rating</span>
        </div>
      </div>

      {/* Stats Quick View */}
      <div className="px-6 grid grid-cols-3 gap-3 mb-8">
        {[
          { label: "Today's Deliveries", value: stats.todayDeliveries, id: 'deliveries' },
          { label: "Total Distance", value: `${stats.totalDistance} km`, id: 'dist' },
          { label: "Earnings Today", value: `₹${stats.todayEarnings.toLocaleString()}`, id: 'earn' }
        ].map(stat => (
          <div key={stat.id} className="bg-[#111827] border border-[#1E2D45] p-3 rounded-xl flex flex-col items-center text-center">
            <div className="text-xl font-mono-data font-black text-[#F59E0B] mb-1">{stat.value}</div>
            <div className="text-[8px] text-[#6B7FA8] font-bold uppercase leading-tight tracking-wider">{stat.label}</div>
          </div>
        ))}
      </div>

      {/* Profile Content */}
      <div className="px-6 space-y-6">
        {/* Current Route Card */}
        <div className="bg-[#111827] border border-[#1E2D45] rounded-2xl p-5 shadow-xl relative overflow-hidden group">
          <div className="absolute top-0 left-0 w-1 h-full bg-[#38BDF8]"></div>

          <div className="flex flex-col gap-4">
            <div className="flex justify-between items-start">
              <div>
                <span className="text-[10px] text-[#38BDF8] font-bold uppercase tracking-widest block mb-2">Current Route</span>
                {activeBooking ? (
                  <>
                    <h3 className="text-white font-bold text-base flex items-center gap-2">
                      {activeBooking.pickupAddress?.city} <span className="text-[#6B7FA8]">→</span> {activeBooking.deliveryAddress?.city}
                    </h3>
                    <div className="mt-2 space-y-1">
                      <p className="text-sm text-[#F59E0B] font-bold">1 of 2 stops completed</p>
                      <p className="text-[11px] text-[#0DD9B0] font-bold">Est. arrival 18:45</p>
                    </div>
                  </>
                ) : (
                  <p className="text-gray-500 text-sm font-bold italic">No active route today</p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Vehicle Info Card */}
        <div className="bg-[#111827] border border-[#1E2D45] rounded-2xl p-6 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 left-0 w-1 h-full bg-[#0DD9B0]"></div>

          <span className="text-[10px] text-[#0DD9B0] font-bold uppercase tracking-widest block mb-5">Vehicle Info</span>

          <div className="space-y-4">
            <div className="flex justify-between items-center text-xs">
              <span className="text-[#6B7FA8] font-bold">Registration</span>
              <span className="text-white font-bold font-mono-data tracking-tighter">{truck?.regNo || 'N/A'}</span>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="text-[#6B7FA8] font-bold">Capacity</span>
              <span className="text-white font-bold">{(truck?.totalCapacityKg / 1000).toFixed(0)}T</span>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="text-[#6B7FA8] font-bold">Current Load</span>
              <span className="text-white font-bold">{(truck?.currentLoadKg / 1000).toFixed(1)}T</span>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="text-[#6B7FA8] font-bold">Available</span>
              <span className="text-[#0DD9B0] font-bold">{((truck?.totalCapacityKg - truck?.currentLoadKg) / 1000).toFixed(1)}T</span>
            </div>
          </div>

          <button
            onClick={() => setIsEditing(true)}
            className="w-full mt-6 bg-[#0DD9B0]/10 border border-[#0DD9B0]/30 text-[#0DD9B0] py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-[#0DD9B0]/20 transition-all"
          >
            Edit Vehicle Details
          </button>
        </div>

        {/* Edit Vehicle Modal */}
        {isEditing && (
          <div className="fixed inset-0 z-[2000] flex items-center justify-center p-6 bg-black/80 backdrop-blur-sm animate-fade-in">
            <div className="bg-[#111827] border border-[#1E2D45] w-full max-w-sm rounded-[32px] overflow-hidden shadow-2xl animate-scale-up">
              <div className="p-8 border-b border-[#1E2D45] bg-[#0D1421]">
                <h3 className="text-xl font-bold text-white flex items-center gap-3">
                  <Truck size={24} className="text-[#38BDF8]" /> Edit Vehicle
                </h3>
              </div>

              <div className="p-8 space-y-5">
                <div>
                  <label className="text-[10px] text-[#6B7FA8] font-black uppercase tracking-widest block mb-2">Registration No</label>
                  <input
                    type="text"
                    value={editData.regNo}
                    onChange={(e) => setEditData({ ...editData, regNo: e.target.value.toUpperCase() })}
                    className="w-full bg-[#080C14] border border-[#1E2D45] rounded-xl px-4 py-3 text-white font-mono-data text-sm focus:border-[#38BDF8] outline-none transition-all"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] text-[#6B7FA8] font-black uppercase tracking-widest block mb-2">Make</label>
                    <input
                      type="text"
                      value={editData.make}
                      onChange={(e) => setEditData({ ...editData, make: e.target.value })}
                      className="w-full bg-[#080C14] border border-[#1E2D45] rounded-xl px-4 py-3 text-white text-sm focus:border-[#38BDF8] outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-[#6B7FA8] font-black uppercase tracking-widest block mb-2">Model</label>
                    <input
                      type="text"
                      value={editData.model}
                      onChange={(e) => setEditData({ ...editData, model: e.target.value })}
                      className="w-full bg-[#080C14] border border-[#1E2D45] rounded-xl px-4 py-3 text-white text-sm focus:border-[#38BDF8] outline-none transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10px] text-[#6B7FA8] font-black uppercase tracking-widest block mb-2">Total Capacity (KG)</label>
                  <input
                    type="number"
                    value={editData.totalCapacityKg}
                    onChange={(e) => setEditData({ ...editData, totalCapacityKg: parseInt(e.target.value) })}
                    className="w-full bg-[#080C14] border border-[#1E2D45] rounded-xl px-4 py-3 text-white font-mono-data text-sm focus:border-[#38BDF8] outline-none transition-all"
                  />
                </div>

                <div className="flex gap-4 pt-4">
                  <button
                    onClick={() => setIsEditing(false)}
                    className="flex-1 border border-[#1E2D45] text-white py-4 rounded-2xl text-xs font-black uppercase tracking-widest active:scale-95 transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleUpdateVehicle}
                    disabled={updating}
                    className="flex-1 bg-[#38BDF8] text-black py-4 rounded-2xl text-xs font-black uppercase tracking-widest active:scale-95 transition-all shadow-lg shadow-[#38BDF8]/20 flex items-center justify-center gap-2"
                  >
                    {updating ? (
                      <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin"></div>
                    ) : 'SAVE CHANGES'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="pt-4 space-y-4">
          <button
            onClick={handleLogout}
            className="w-full bg-transparent border border-[#F43F5E] text-[#F43F5E] font-black py-4 rounded-xl text-xs uppercase tracking-widest flex items-center justify-center gap-2 hover:bg-[#F43F5E]/5 active:scale-95 transition-all mb-8"
          >
            <LogOut size={16} /> Logout System
          </button>
        </div>
      </div>
    </div>
  );
};

const DriverApp = () => {
  const TABS = [
    { id: 'route', label: 'ROUTE', path: '/driver', icon: Map, exact: true },
    { id: 'freight', label: 'FREIGHT', path: '/driver/freight', icon: Package, exact: false },
    { id: 'earnings', label: 'EARNINGS', path: '/driver/earnings', icon: IndianRupee, exact: false },
    { id: 'profile', label: 'PROFILE', path: '/driver/profile', icon: UserCircle, exact: false },
  ];

  return (
    <div className="w-full h-screen bg-black flex justify-center">
      <div className="w-full max-w-[390px] h-full bg-[#080C14] flex flex-col relative overflow-hidden ring-1 ring-[#1E2D45] shadow-2xl">
        <div className="flex-1 overflow-hidden relative">
          <Routes>
            <Route path="/" element={<RouteTab />} />
            <Route path="/stop/:id" element={<StopDetail />} />
            <Route path="/freight" element={<FreightTab />} />
            <Route path="/earnings" element={<EarningsTab />} />
            <Route path="/profile" element={<DriverProfileTab />} />
            <Route path="*" element={<Navigate to="/driver" replace />} />
          </Routes>
        </div>
        <div className="h-[80px] shrink-0"></div>
        <MobileBottomTabs tabs={TABS} />
      </div>
    </div>
  );
};

export default DriverApp;
