import React, { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import MobileBottomTabs from '../../components/layout/MobileBottomTabs';
import { Scan, History, AlertTriangle, UserCircle, Camera, CheckSquare, XSquare, FileText, ArrowLeft, LogOut, Volume2, Vibrate, RefreshCw, CheckCircle2 } from 'lucide-react';
import { useSocket } from '../../services/SocketProvider';
import { useToast } from '../../context/ToastContext';
import StatusPill from '../../components/ui/StatusPill';

/* ========================================
   SCAN TAB — Complete 6-Step Flow
   ======================================== */
const ScanTab = () => {
  const { emit } = useSocket();
  const { addToast: showToast } = useToast();

  // Flow states
  const [plateDone, setPlateDone] = useState(false);
  const [challanDone, setChallanDone] = useState(false);
  const [loadCheck, setLoadCheck] = useState(null);
  const [scanAnim, setScanAnim] = useState('IDLE');
  const [scanTarget, setScanTarget] = useState(null);
  const [flowScreen, setFlowScreen] = useState('MAIN');
  const [isOffline, setIsOffline] = useState(false);
  const [isOcrProcessing, setIsOcrProcessing] = useState(false);
  const [extractedChallanData, setExtractedChallanData] = useState(null);

  // File upload states
  const [plateImage, setPlateImage] = useState(null);
  const [challanImage, setChallanImage] = useState(null);
  const [mismatchCount, setMismatchCount] = useState(0);
  const [isEscalated, setIsEscalated] = useState(false);
  const plateInputRef = React.useRef(null);
  const challanInputRef = React.useRef(null);

  // Parsed data
  const [plateData, setPlateData] = useState({ plate: '', vendor: '', cargo: '', weight: '', declaredLoad: '', details: '' });

  const resetFlow = () => {
    setPlateDone(false);
    setChallanDone(false);
    setLoadCheck(null);
    setScanAnim('IDLE');
    setScanTarget(null);
    setFlowScreen('MAIN');
    setPlateImage(null);
    setChallanImage(null);
    setPlateData({ plate: '', vendor: '', cargo: '', weight: '', declaredLoad: '', details: '' });
    setExtractedChallanData(null);
  };

  const handleScanPlate = () => plateInputRef.current?.click();
  const handleScanChallan = () => challanInputRef.current?.click();

  /* ---- PLATE OCR ---- */
  const handlePlateFileSelect = (event) => {
    const file = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = async (e) => {
        const imageData = e.target.result;
        setPlateImage(imageData);
        setScanTarget('PLATE');
        setScanAnim('SCANNING');

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 60000); // 60s timeout

        try {
          console.log('[DEBUG] Starting Plate OCR fetch...');
          setScanAnim('PARSING');
          const response = await fetch('http://127.0.0.1:5000/api/challans/ocr-plate', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${localStorage.getItem('logivision_token')}`
            },
            body: JSON.stringify({ imageUrl: imageData }),
            signal: controller.signal
          });

          console.log('[DEBUG] Plate OCR response received:', response.status);
          clearTimeout(timeoutId);
          const result = await response.json();
          if (result.success) {
            setPlateData(prev => ({
              ...prev,
              plate: result.data.vehicleNo,
              details: result.data.vehicleNo === 'ERROR' ? result.data.details : ''
            }));
            setScanAnim('DONE');
            setPlateDone(true);
          } else {
            console.error('[DEBUG] Plate OCR result failed:', result);
            throw new Error(result.message || 'Plate OCR failed');
          }
        } catch (error) {
          console.error('[DEBUG] Plate OCR Error:', error);
          clearTimeout(timeoutId);
          const errorMsg = error.name === 'AbortError' ? 'Plate Scan timed out' : 'OCR Engine Error — Manual check';
          showToast(errorMsg, 'error');
          setScanAnim('IDLE');
        } finally {
          setIsOcrProcessing(false);
          // Safety fallback: if we're stuck in PARSING, force IDLE
          setScanAnim(prev => (prev === 'PARSING' || prev === 'SCANNING') ? 'IDLE' : prev);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  /* ---- CHALLAN OCR ---- */
  const handleChallanFileSelect = async (event) => {
    const file = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = async (e) => {
        const imageData = e.target.result;
        setChallanImage(imageData);
        setScanTarget('CHALLAN');
        setScanAnim('SCANNING');
        setIsOcrProcessing(true);

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 60000); // 60s for complex challan

        try {
          console.log('[DEBUG] Starting Challan OCR fetch...');
          setScanAnim('PARSING');
          const response = await fetch('http://127.0.0.1:5000/api/challans/ocr', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${localStorage.getItem('logivision_token')}`
            },
            body: JSON.stringify({ imageUrl: imageData }),
            signal: controller.signal
          });

          console.log('[DEBUG] Challan OCR response received:', response.status);
          clearTimeout(timeoutId);
          const result = await response.json();
          if (result.success) {
            setExtractedChallanData(result.data);
            setScanAnim('DONE');
            setChallanDone(true);
          } else {
            console.error('[DEBUG] Challan OCR result failed:', result);
            throw new Error(result.message || 'OCR failed');
          }
        } catch (error) {
          console.error('[DEBUG] Challan OCR Error:', error);
          clearTimeout(timeoutId);
          const errorMsg = error.name === 'AbortError' ? 'Challan Scan timed out' : 'OCR failed — Manual entry';
          showToast(errorMsg, 'error');
          setScanAnim('IDLE');
        } finally {
          setIsOcrProcessing(false);
          // Safety fallback
          setScanAnim(prev => (prev === 'PARSING' || prev === 'SCANNING') ? 'IDLE' : prev);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const normalize = (val) => val ? val.toString().replace(/[\s-]/g, '').toUpperCase() : '';

  const handleSubmitEntry = () => {
    const normalizedPlate = (plateData.plate || '').replace(/\s/g, '').toUpperCase();
    const normalizedChallan = (extractedChallanData?.vehicleNo || '').replace(/\s/g, '').toUpperCase();
    const isPlateMatch = normalizedPlate === normalizedChallan;

    if (!isPlateMatch && !isEscalated) {
      const newCount = mismatchCount + 1;
      setMismatchCount(newCount);
      if (newCount >= 4) {
        showToast('Mismatch persistent — Manager escalation required', 'error');
      } else {
        showToast(`Mismatch! Try again (${newCount}/4)`, 'warning');
      }
      return;
    }

    const declared = extractedChallanData?.declaredLoad || 'EMPTY';
    const isLoadMatch = loadCheck === declared;

    const reportData = {
      challanId: extractedChallanData?.challanId || 'MANUAL-ENTRY',
      vehicleNo: plateData.plate,
      extractedVehicleNo: extractedChallanData?.vehicleNo,
      vendor: extractedChallanData?.vendorName,
      declaredLoad: declared,
      visualLoad: loadCheck,
      plateMatch: isPlateMatch,
      loadMatch: isLoadMatch,
      escalated: isEscalated,
      timestamp: new Date().toISOString()
    };

    if (isPlateMatch && isLoadMatch) {
      emit('challan:verified', reportData);
      setFlowScreen('VERIFIED');
    } else {
      emit('challan:mismatch', reportData);
      setFlowScreen('MISMATCH');
    }
  };

  const handleFlag = () => {
    emit('mismatch:flagged', {
      plate: plateData.plate,
      timestamp: new Date().toISOString(),
      status: 'FLAGGED'
    });
    showToast('Mismatch flagged — Manager notified', 'warning');
    resetFlow();
  };

  const isPlateMatch = normalize(extractedChallanData?.vehicleNo) === normalize(plateData.plate);
  const isLoadMatch = loadCheck === (extractedChallanData?.declaredLoad || 'EMPTY');
  const isMatch = isPlateMatch && isLoadMatch;

  /* ---- SCREENS ---- */
  if (flowScreen === 'VERIFIED') {
    return (
      <div className="absolute inset-0 bg-[#080C14] z-50 flex flex-col items-center justify-center p-6 pb-24">
        <div className="bg-[#1A2235] border border-[#0DD9B0] w-full max-w-sm rounded p-8 text-center shadow-xl">
          <div className="w-20 h-20 mx-auto bg-[#0DD9B0]/20 rounded-full flex items-center justify-center mb-6">
            <CheckSquare size={40} className="text-[#0DD9B0]" />
          </div>
          <h2 className="text-2xl font-jb text-[#0DD9B0] font-bold mb-2">ENTRY CLEARED</h2>
          <div className="bg-[#0D1421] rounded border border-[#1E2D45] p-4 text-left space-y-3 mb-8 mt-4">
            <div className="flex justify-between"><span className="text-[#6B7FA8] text-xs">Vehicle</span><span className="text-white font-jb text-sm">{plateData.plate}</span></div>
            <div className="flex justify-between"><span className="text-[#6B7FA8] text-xs">Dock</span><span className="text-[#F59E0B] font-jb text-sm font-bold">D-07</span></div>
            <div className="flex justify-between"><span className="text-[#6B7FA8] text-xs">Load</span><span className="text-[#0DD9B0] font-jb text-sm">{loadCheck}</span></div>
          </div>
          <button onClick={resetFlow} className="w-full bg-[#F59E0B] text-black font-jb font-bold py-3.5 rounded">SCAN NEXT TRUCK</button>
        </div>
      </div>
    );
  }

  if (flowScreen === 'MISMATCH') {
    return (
      <div className="absolute inset-0 bg-[#080C14] z-50 flex flex-col items-center justify-center p-6 pb-24">
        <div className="w-24 h-24 bg-[#F43F5E]/20 rounded-full flex items-center justify-center mb-6">
          <AlertTriangle size={48} className="text-[#F43F5E]" />
        </div>
        <h2 className="text-lg font-jb text-white font-bold mb-8 text-center bg-[#F43F5E] px-4 py-2 w-full max-w-sm rounded">MISMATCH DETECTED</h2>
        <div className="w-full max-w-sm bg-[#1A2235] border border-[#1E2D45] p-6 rounded mb-8 space-y-4">
          <div className="flex justify-between text-sm">
            <span className="text-[#6B7FA8]">Plate:</span><span className="text-white font-jb font-bold">{plateData.plate}</span>
          </div>
          {!isPlateMatch && (
            <div className="text-xs text-[#F43F5E] bg-[#F43F5E]/10 p-2 rounded">Challan says: {extractedChallanData?.vehicleNo}</div>
          )}
          <div className="flex justify-between text-sm">
            <span className="text-[#6B7FA8]">Load Check:</span><span className="text-[#F43F5E] font-jb font-bold">{loadCheck} (Declared: {extractedChallanData?.declaredLoad})</span>
          </div>
        </div>
        <div className="w-full max-w-sm space-y-3">
          <button onClick={handleFlag} className="w-full bg-[#F43F5E] text-white font-jb font-bold py-4 rounded">FLAG FOR MANAGER</button>
          <button onClick={resetFlow} className="w-full border border-[#F59E0B] text-[#F59E0B] font-jb font-bold py-4 rounded">RE-SCAN</button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-[#080C14]">
      {/* Header */}
      <div className="px-4 py-3 flex justify-between items-center border-b border-[#1E2D45] bg-[#0D1421]">
        <div className="font-bold text-[#F59E0B]">LogiVision</div>
        <div className="text-sm font-bold text-white">Gate 3 · Panvel</div>
        <div className={`w-3 h-3 rounded-full ${isOffline ? 'bg-[#F59E0B]' : 'bg-[#0DD9B0]'}`}></div>
      </div>

      <div className="flex-1 overflow-y-auto pb-6">
        {/* Camera/Scan Area */}
        <div className="w-full h-[250px] bg-black relative flex items-center justify-center">
          <input ref={plateInputRef} type="file" accept="image/*" onChange={handlePlateFileSelect} className="hidden" />
          <input ref={challanInputRef} type="file" accept="image/*" onChange={handleChallanFileSelect} className="hidden" />

          {plateImage && scanTarget === 'PLATE' ? (
            <img src={plateImage} className="absolute inset-0 w-full h-full object-cover" alt="Scan" />
          ) : challanImage && scanTarget === 'CHALLAN' ? (
            <img src={challanImage} className="absolute inset-0 w-full h-full object-cover opacity-60" alt="Scan" />
          ) : (
            <div className="text-[#6B7FA8] text-xs font-jb uppercase tracking-widest border border-dashed border-[#1E2D45] p-8 rounded">
              Ready for Scan
            </div>
          )}

          {scanAnim !== 'IDLE' && scanAnim !== 'DONE' && (
            <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
              <div className="flex flex-col items-center gap-4">
                <div className="w-12 h-12 border-4 border-[#F59E0B] border-t-transparent rounded-full animate-spin"></div>
                <div className="text-[#F59E0B] font-jb font-bold animate-pulse">{scanAnim === 'SCANNING' ? 'SCANNING...' : 'AI PARSING...'}</div>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 space-y-4">
          <div className="flex gap-3">
            <button onClick={handleScanPlate} disabled={scanAnim !== 'IDLE' && scanAnim !== 'DONE'} className={`flex-1 border-2 rounded-lg p-4 flex flex-col items-center gap-2 ${plateDone ? 'border-[#0DD9B0] bg-[#0DD9B0]/10' : 'border-[#F59E0B]'}`}>
              <Camera size={24} className={plateDone ? 'text-[#0DD9B0]' : 'text-[#F59E0B]'} />
              <span className="text-[10px] font-bold">{plateDone ? 'PLATE ✓' : 'SCAN PLATE'}</span>
            </button>
            <button onClick={handleScanChallan} disabled={scanAnim !== 'IDLE' && scanAnim !== 'DONE'} className={`flex-1 border-2 rounded-lg p-4 flex flex-col items-center gap-2 ${challanDone ? 'border-[#0DD9B0] bg-[#0DD9B0]/10' : 'border-[#0DD9B0]'}`}>
              <FileText size={24} className="text-[#0DD9B0]" />
              <span className="text-[10px] font-bold">{challanDone ? 'CHALLAN ✓' : 'SCAN CHALLAN'}</span>
            </button>
          </div>

          {/* Result Cards */}
          {(plateDone || challanDone) && (
            <div className="space-y-4">
              {/* PLATE SCAN RESULT */}
              {plateDone && (
                <div className="bg-[#111827] border border-[#1E2D45] rounded-xl p-5 animate-fade-in shadow-xl relative overflow-hidden">
                  <div className="flex justify-between items-start mb-4">
                    <div className="text-[10px] text-[#6B7FA8] uppercase font-bold tracking-widest">Plate Scan Result</div>
                    <div className="bg-[#0DD9B0]/10 text-[#0DD9B0] text-[9px] px-2 py-0.5 rounded border border-[#0DD9B0]/20 font-bold">PLATE DETECTED</div>
                  </div>

                  <div className="text-3xl font-jb font-bold text-[#F59E0B] mb-6 tracking-wide">
                    {plateData.plate}
                  </div>

                  <div className="grid grid-cols-2 gap-y-4 gap-x-6">
                    <div>
                      <div className="text-[10px] text-[#6B7FA8] uppercase mb-1 flex items-center gap-1">
                        Vendor <span className="text-[#0DD9B0] text-[8px] opacity-60">AI PARSED</span>
                      </div>
                      <div className="text-white text-xs font-bold leading-tight">
                        {extractedChallanData?.vendorName || "Logistics Provider"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#6B7FA8] uppercase mb-1 flex items-center gap-1">
                        Cargo <span className="text-[#0DD9B0] text-[8px] opacity-60">AI PARSED</span>
                      </div>
                      <div className="text-white text-xs font-bold leading-tight">
                        {extractedChallanData?.cargoDescription || "Electronics"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#6B7FA8] uppercase mb-1 flex items-center gap-1">
                        Weight <span className="text-[#0DD9B0] text-[8px] opacity-60">AI PARSED</span>
                      </div>
                      <div className="text-white text-xs font-bold leading-tight">
                        {extractedChallanData?.totalWeight || "14.2T"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#6B7FA8] uppercase mb-1 flex items-center gap-1">
                        Declared Load <span className="text-[#0DD9B0] text-[8px] opacity-60">AI PARSED</span>
                      </div>
                      <div className="text-[#0DD9B0] text-xs font-bold">
                        {extractedChallanData?.declaredLoad || "FULL"}
                      </div>
                    </div>
                  </div>

                  {plateData.plate === 'ERROR' && plateData.details && (
                    <div className="absolute inset-x-0 bottom-0 bg-red-500/10 border-t border-red-500/20 p-2 text-[9px] text-red-400 font-jb">
                      {plateData.details}
                    </div>
                  )}
                </div>
              )}

              {/* CHALLAN SCAN RESULT */}
              {challanDone && (
                <div className="bg-[#111827] border border-[#1E2D45] rounded-xl p-5 animate-fade-in shadow-xl">
                  <div className="flex justify-between items-start mb-4">
                    <div className="text-[10px] text-[#6B7FA8] uppercase font-bold tracking-widest">Challan Scan Result</div>
                    <div className="bg-[#0DD9B0]/10 text-[#0DD9B0] text-[9px] px-2 py-0.5 rounded border border-[#0DD9B0]/20 font-bold">AI PARSED</div>
                  </div>

                  <div className="text-2xl font-jb font-bold text-[#F59E0B] mb-6">
                    {extractedChallanData?.challanId || 'CLN-2026-04471'}
                  </div>

                  <div className="space-y-4">
                    <div>
                      <div className="text-[10px] text-[#6B7FA8] uppercase mb-1 flex items-center gap-1">
                        Vendor <span className="text-[#0DD9B0] text-[8px] opacity-60">AI PARSED</span>
                      </div>
                      <div className="text-white text-sm font-bold">
                        {extractedChallanData?.vendorName}
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] text-[#6B7FA8] uppercase mb-1 flex items-center gap-1">
                        Cargo <span className="text-[#0DD9B0] text-[8px] opacity-60">AI PARSED</span>
                      </div>
                      <div className="text-white text-xs leading-relaxed opacity-80">
                        {extractedChallanData?.itemsList?.map(it => `${it.name} x${it.qty}`).join(', ') || "Electronics — PCB Boards x200, Sensors x50"}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <div className="text-[10px] text-[#6B7FA8] uppercase mb-1 flex items-center gap-1">
                          Weight <span className="text-[#0DD9B0] text-[8px] opacity-60">AI PARSED</span>
                        </div>
                        <div className="text-white text-xs font-bold">{extractedChallanData?.totalWeight || '—'}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#6B7FA8] uppercase mb-1 flex items-center gap-1">
                          Destination <span className="text-[#0DD9B0] text-[8px] opacity-60">AI PARSED</span>
                        </div>
                        <div className="text-[#F59E0B] text-xs font-bold">{extractedChallanData?.destination || 'Dock D-07'}</div>
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] text-[#6B7FA8] uppercase mb-1 flex items-center gap-1">
                        Declared Load <span className="text-[#0DD9B0] text-[8px] opacity-60">AI PARSED</span>
                      </div>
                      <div className="text-white text-xs font-bold">{extractedChallanData?.declaredLoad}</div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Visual Check */}
          <div className="bg-[#1A2235] rounded-lg p-4 border border-[#1E2D45]">
            <div className="text-[10px] text-[#6B7FA8] uppercase mb-3">Load Visual Check</div>
            <div className="grid grid-cols-3 gap-2">
              {['FULL', 'HALF', 'EMPTY'].map(opt => (
                <button key={opt} onClick={() => setLoadCheck(opt)} className={`py-2 rounded text-xs font-bold transition-all border ${loadCheck === opt ? 'bg-[#F59E0B] text-black border-[#F59E0B]' : 'bg-[#0D1421] text-[#6B7FA8] border-[#1E2D45]'}`}>{opt}</button>
              ))}
            </div>
          </div>

          {/* Banner / Mismatch Warning */}
          {plateDone && challanDone && (
            (() => {
              const p = (plateData.plate || '').replace(/\s/g, '').toUpperCase();
              const c = (extractedChallanData?.vehicleNo || '').replace(/\s/g, '').toUpperCase();
              const isPlateMismatch = p !== c && !isEscalated;

              if (isPlateMismatch) {
                return (
                  <div className="p-4 rounded-lg bg-red-500/10 border border-red-500/20 text-center animate-pulse">
                    <div className="text-red-500 font-bold text-sm mb-1">VEHICLE MISMATCH</div>
                    <div className="text-red-400 text-xs">Plate read {p} but Challan says {c}</div>
                    <div className="text-white text-[10px] mt-2 font-bold uppercase tracking-wider">Please try again</div>
                  </div>
                );
              }

              if (loadCheck) {
                return (
                  <div className={`p-3 rounded text-center text-xs font-bold ${isMatch ? 'bg-[#0DD9B0]/20 text-[#0DD9B0]' : 'bg-[#F43F5E]/20 text-[#F43F5E]'}`}>
                    {isMatch ? '✓ VERIFIED — ALL DATA MATCHES' : '⚠ WARNING — DATA MISMATCH detected'}
                  </div>
                );
              }
              return null;
            })()
          )}

          {/* Submit / Escalation Buttons */}
          {mismatchCount >= 4 && !isEscalated ? (
            <button
              onClick={() => {
                setIsEscalated(true);
                showToast('Escalated to Manager — Override Enabled', 'info');
              }}
              className="w-full bg-[#3B82F6] text-white font-jb font-bold py-4 rounded shadow-lg mt-4 animate-bounce"
            >
              ⚠ REQUEST MANAGER PERMISSION
            </button>
          ) : (
            <button
              onClick={() => {
                if (!plateDone || !challanDone) {
                  showToast('Scan both plate and challan', 'warning');
                  return;
                }
                const p = (plateData.plate || '').replace(/\s/g, '').toUpperCase();
                const c = (extractedChallanData?.vehicleNo || '').replace(/\s/g, '').toUpperCase();
                if (p !== c && !isEscalated) {
                  showToast('Vehicle numbers must match. Please try again.', 'error');
                  return;
                }
                if (!loadCheck) {
                  showToast('Please select visual load check', 'warning');
                  return;
                }
                handleSubmitEntry();
              }}
              className="w-full bg-[#F59E0B] text-black font-jb font-bold py-4 rounded shadow-lg mt-4 active:scale-95 transition-all disabled:opacity-50"
            >
              ✓ SUBMIT ENTRY
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

/* ========================================
   HISTORY TAB (unchanged)
   ======================================== */
const HistoryTab = () => {
  const { feed = [] } = useSocket();
  const [activeTab, setActiveTab] = useState('ALL');

  const displayedFeed = feed.filter(f => activeTab === 'ALL' || (activeTab === 'MISMATCH' && f.status === 'MISMATCH') || activeTab === 'TODAY');

  return (
    <div className="flex flex-col h-full animate-fade-in bg-[#0D1421]">
      <div className="p-4 border-b border-[#1E2D45] bg-[#080C14] shrink-0">
        <h2 className="text-lg font-bold text-white mb-4">Gate History</h2>
        <div className="flex gap-2">
          {['ALL', 'TODAY', 'MISMATCH'].map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)} className={`px-4 py-1.5 rounded-full text-xs font-bold transition-colors ${tab === activeTab ? 'bg-[#1E2D45] text-white' : 'bg-transparent text-[#6B7FA8] border border-[#1E2D45]'}`}>
              {tab}
            </button>
          ))}
        </div>
      </div>
      <div className="flex-1 overflow-auto p-4 space-y-3">
        {displayedFeed.length === 0 ? (
          <div className="text-center text-[#6B7FA8] text-sm py-10">No history found.</div>
        ) : displayedFeed.map(item => (
          <div key={item.id} className="bg-[#1A2235] border border-[#1E2D45] p-3 rounded-lg flex items-center justify-between active:scale-[0.98] transition-transform">
            <div>
              <div className="font-mono-data text-white font-bold mb-1">{item.plate || '—'}</div>
              <div className="text-xs text-[#6B7FA8] mb-2">{item.vendor || 'Unknown Provider'}</div>
              <div className="text-[10px] text-[#6B7FA8] font-mono-data opacity-50">
                {item.timestamp ? new Date(item.timestamp).toLocaleTimeString() : '—'}
              </div>
            </div>
            <div className="flex flex-col items-end gap-2">
              <StatusPill status={item.status || 'PENDING'} />
              <span className="text-xs text-white font-mono-data">{item.dock || '—'}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ========================================
   ALERTS TAB (Fully Functional)
   ======================================== */
const AlertsTab = () => {
  const showToast = useToast();
  const { mismatches = [] } = useSocket();
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [expandedCards, setExpandedCards] = useState(new Set());
  const [alertStatuses, setAlertStatuses] = useState({});

  // Mock alert data
  const mockAlerts = [
    {
      id: 1,
      plate: 'MH12 XX 4421',
      timeAgo: '2 min ago',
      cargo: 'Electronics',
      declaredLoad: 'FULL',
      visualLoad: 'HALF',
      vendor: 'Sai Logistics Pvt Ltd',
      weight: '14.2T',
      status: 'awaiting',
      challan: {
        id: 'CLN-2026-04471',
        items: 'Electronics — PCB Boards x200, Sensors x50',
        destination: 'Dock D-07',
        dock: 'D-07'
      }
    },
    {
      id: 2,
      plate: 'MH40 AK 7782',
      timeAgo: '5 min ago',
      cargo: 'FMCG',
      declaredLoad: 'FULL',
      visualLoad: 'EMPTY',
      vendor: 'FastMove Logistics',
      weight: '8.5T',
      status: 'awaiting',
      challan: {
        id: 'CLN-2026-04472',
        items: 'FMCG — Beverages x150, Snacks x300',
        destination: 'Dock B-12',
        dock: 'B-12'
      }
    },
    {
      id: 3,
      plate: 'GJ05 BZ 1190',
      timeAgo: '8 min ago',
      cargo: 'Auto Parts',
      declaredLoad: 'HALF',
      visualLoad: 'HALF',
      vendor: 'Auto Parts India',
      weight: '950 KG',
      status: 'approved',
      challan: {
        id: 'CLN-2026-04473',
        items: 'Auto Parts — Engine Components x75',
        destination: 'Dock C-03',
        dock: 'C-03'
      }
    },
    {
      id: 4,
      plate: 'KA09 RR 3312',
      timeAgo: '12 min ago',
      cargo: 'Textiles',
      declaredLoad: 'FULL',
      visualLoad: 'HALF',
      vendor: 'Textile Mills',
      weight: '1.8T',
      status: 'rejected',
      challan: {
        id: 'CLN-2026-04474',
        items: 'Textiles — Cotton Fabrics x150',
        destination: 'Dock A-08',
        dock: 'A-08'
      }
    }
  ];

  const alerts = mockAlerts;
  const filteredAlerts = activeFilter === 'PENDING'
    ? alerts.filter(a => a.status === 'awaiting')
    : alerts;

  // Auto-update statuses after 10 seconds
  useEffect(() => {
    const timer = setTimeout(() => {
      setAlertStatuses(prev => ({
        ...prev,
        1: Math.random() > 0.5 ? 'approved' : 'rejected',
        2: Math.random() > 0.5 ? 'approved' : 'rejected'
      }));
    }, 10000);

    return () => clearTimeout(timer);
  }, []);

  const toggleCardExpansion = (alertId) => {
    setExpandedCards(prev => {
      const newSet = new Set(prev);
      if (newSet.has(alertId)) {
        newSet.delete(alertId);
      } else {
        newSet.add(alertId);
      }
      return newSet;
    });
  };

  const handleEscalate = (alertId) => {
    showToast('Escalated to senior manager', 'info');
  };

  const getStatusDisplay = (alert) => {
    const currentStatus = alertStatuses[alert.id] || alert.status;

    switch (currentStatus) {
      case 'awaiting':
        return {
          text: 'Awaiting Manager Response',
          color: 'text-[#F59E0B]',
          bg: 'bg-[#F59E0B]/10',
          border: 'border-[#F59E0B]',
          pulse: true
        };
      case 'approved':
        return {
          text: `APPROVED — Proceed to ${alert.challan.dock}`,
          color: 'text-[#0DD9B0]',
          bg: 'bg-[#0DD9B0]/10',
          border: 'border-[#0DD9B0]',
          pulse: false
        };
      case 'rejected':
        return {
          text: 'REJECTED — Vehicle turned away',
          color: 'text-[#F43F5E]',
          bg: 'bg-[#F43F5E]/10',
          border: 'border-[#F43F5E]',
          pulse: false
        };
      default:
        return {
          text: 'Awaiting Manager Response',
          color: 'text-[#F59E0B]',
          bg: 'bg-[#F59E0B]/10',
          border: 'border-[#F59E0B]',
          pulse: true
        };
    }
  };

  const pendingCount = alerts.filter(a => a.status === 'awaiting').length;

  return (
    <div className="flex flex-col h-full animate-fade-in bg-[#0D1421]">
      {/* Header */}
      <div className="p-4 border-b border-[#1E2D45] bg-[#080C14] shrink-0">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-jb text-lg font-bold text-white">ACTION REQUIRED</h2>
          {pendingCount > 0 && (
            <span className="bg-[#F43F5E] text-white text-xs font-bold px-2 py-1 rounded-full font-jb">
              {pendingCount}
            </span>
          )}
        </div>
        <div className="flex gap-2">
          {['ALL', 'PENDING'].map(tab => (
            <button
              key={tab}
              onClick={() => setActiveFilter(tab)}
              className={`px-4 py-1.5 rounded-full text-xs font-bold transition-colors font-jb ${tab === activeFilter
                ? 'bg-[#F59E0B] text-black'
                : 'bg-[#1A2235] text-[#6B7FA8] border border-[#1E2D45]'
                }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Alerts List */}
      <div className="flex-1 overflow-auto p-4 space-y-4">
        {filteredAlerts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20">
            <CheckCircle2 size={48} className="text-[#0DD9B0] mb-4" />
            <div className="font-jb text-xl font-bold text-[#0DD9B0] mb-2">All Clear</div>
            <div className="text-[#6B7FA8] text-sm">No mismatches at this gate</div>
          </div>
        ) : (
          filteredAlerts.map(alert => {
            const statusDisplay = getStatusDisplay(alert);
            const isExpanded = expandedCards.has(alert.id);

            return (
              <div
                key={alert.id}
                className="bg-[#1A2235] border border-[#1E2D45] border-l-4 border-l-[#F43F5E] rounded-lg overflow-hidden"
              >
                {/* Alert Card Content */}
                <div className="p-4 space-y-3">
                  {/* Top Row */}
                  <div className="flex justify-between items-center">
                    <span className="font-jb text-lg font-bold text-[#F59E0B]">{alert.plate}</span>
                    <span className="text-[#6B7FA8] text-xs">{alert.timeAgo}</span>
                  </div>

                  {/* Second Row */}
                  <div className="flex items-center gap-3">
                    <span className="bg-[#F43F5E]/10 text-[#F43F5E] px-2 py-1 rounded text-xs font-bold">
                      ⚠ MISMATCH
                    </span>
                    <span className="text-[#E8F0FE] text-sm">{alert.cargo}</span>
                  </div>

                  {/* Third Row */}
                  <div className="flex items-center gap-2">
                    <span className="text-white text-sm">Declared: {alert.declaredLoad}</span>
                    <span className="text-[#6B7FA8] text-xs">→</span>
                    <span className="text-[#F43F5E] text-sm font-bold">Visual: {alert.visualLoad}</span>
                  </div>

                  {/* Fourth Row */}
                  <div className="flex justify-between items-center">
                    <span className="text-[#6B7FA8] text-sm">{alert.vendor}</span>
                    <span className="font-jb text-sm font-bold text-white">{alert.weight}</span>
                  </div>

                  {/* Status Bar */}
                  <div className={`px-3 py-2 rounded border text-xs font-bold font-jb ${statusDisplay.bg + ' ' + statusDisplay.border + ' ' + statusDisplay.color
                    }`}>
                    <span className={statusDisplay.pulse ? 'animate-pulse' : ''}>
                      {statusDisplay.text}
                    </span>
                  </div>

                  {/* Expanded Details */}
                  {isExpanded && (
                    <div className="pt-3 border-t border-[#1E2D45] space-y-2 animate-fade-in">
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <span className="text-[#6B7FA8]">Challan ID:</span>
                          <span className="text-white font-mono ml-2">{alert.challan.id}</span>
                        </div>
                        <div>
                          <span className="text-[#6B7FA8]">Dock:</span>
                          <span className="text-white ml-2">{alert.challan.dock}</span>
                        </div>
                      </div>
                      <div>
                        <span className="text-[#6B7FA8] text-xs">Items:</span>
                        <div className="text-white text-sm mt-1">{alert.challan.items}</div>
                      </div>
                      <div>
                        <span className="text-[#6B7FA8] text-xs">Destination:</span>
                        <div className="text-white text-sm mt-1">{alert.challan.destination}</div>
                      </div>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex gap-2 pt-2">
                    <button
                      onClick={() => toggleCardExpansion(alert.id)}
                      className="flex-1 border border-[#1E2D45] text-white text-xs font-bold py-2 rounded hover:bg-[#1E2D45] transition-colors font-jb"
                    >
                      {isExpanded ? 'HIDE DETAILS' : 'VIEW DETAILS'}
                    </button>
                    <button
                      onClick={() => handleEscalate(alert.id)}
                      className="flex-1 border border-[#F43F5E] text-[#F43F5E] text-xs font-bold py-2 rounded hover:bg-[#F43F5E]/10 transition-colors font-jb"
                    >
                      ESCALATE
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

/* ========================================
   PROFILE TAB — Complete
   ======================================== */
const ProfileTab = () => {
  const navigate = useNavigate();
  const [soundAlerts, setSoundAlerts] = useState(true);
  const [vibration, setVibration] = useState(true);
  const [autoSync, setAutoSync] = useState(true);

  const handleLogout = () => {
    localStorage.clear();
    sessionStorage.clear();
    navigate('/login');
  };

  const Toggle = ({ value, onChange }) => (
    <button
      onClick={() => onChange(!value)}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${value ? 'bg-[#F59E0B]' : 'bg-[#1E2D45]'}`}
    >
      <span className={`inline-block h-4 w-4 rounded-full bg-white shadow-md transition-transform ${value ? 'translate-x-6' : 'translate-x-1'}`} />
    </button>
  );

  return (
    <div className="flex flex-col h-full animate-fade-in bg-[#0D1421] overflow-y-auto pb-24">
      <style>{`.font-jb { font-family: 'JetBrains Mono', monospace; }`}</style>

      {/* Header */}
      <div className="bg-[#080C14] border-b border-[#1E2D45] p-6 flex flex-col items-center text-center">
        {/* Avatar */}
        <div className="w-20 h-20 rounded-full bg-[#F59E0B]/20 border-2 border-[#F59E0B] flex items-center justify-center mb-4">
          <span className="font-jb text-2xl font-bold text-[#F59E0B]">VP</span>
        </div>
        <h2 className="font-jb text-xl font-bold text-[#E8F0FE] mb-2">Vijay Yadav</h2>
        <span className="inline-flex items-center px-3 py-1 rounded-full text-[11px] font-jb font-bold bg-[#F59E0B]/20 text-[#F59E0B] border border-[#F59E0B]/50 tracking-wider mb-3">
          GATE GUARD
        </span>
        <div className="text-sm text-[#0DD9B0] font-jb font-medium">
          Gate 3 — JNPT Panvel
        </div>
      </div>

      <div className="p-4 space-y-4">
        {/* Stats Row */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Today's Scans", val: '24', color: 'text-[#E8F0FE]' },
            { label: 'Mismatches', val: '2', color: 'text-[#F43F5E]' },
            { label: 'Avg Scan', val: '16s', color: 'text-[#0DD9B0]' },
          ].map((stat, i) => (
            <div key={i} className="bg-[#111827] border border-[#1E2D45] rounded-md p-3 text-center">
              <div className={`font-jb text-2xl font-bold ${stat.color} mb-1`}>{stat.val}</div>
              <div className="text-[10px] text-[#6B7FA8] font-jb uppercase tracking-wider">{stat.label}</div>
            </div>
          ))}
        </div>

        {/* Shift Info */}
        <div className="bg-[#111827] border border-[#1E2D45] rounded-md p-4">
          <div className="text-[10px] font-jb text-[#6B7FA8] uppercase tracking-widest mb-3">Current Shift</div>
          <div className="flex justify-between items-center">
            <div>
              <div className="text-[#E8F0FE] font-jb font-bold text-lg">08:00 — 16:00</div>
              <div className="text-xs text-[#6B7FA8] mt-1">Standard Day Shift</div>
            </div>
            <div className="text-right">
              <div className="text-[10px] text-[#6B7FA8] font-jb uppercase tracking-wider mb-1">Time Left</div>
              <div className="text-[#F59E0B] font-jb font-bold text-2xl">5h 44m</div>
            </div>
          </div>
        </div>

        {/* Settings */}
        <div className="bg-[#111827] border border-[#1E2D45] rounded-md p-4">
          <div className="text-[10px] font-jb text-[#6B7FA8] uppercase tracking-widest mb-4">Settings</div>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Volume2 size={18} className="text-[#6B7FA8]" />
                <span className="text-sm text-[#E8F0FE]">Sound Alerts</span>
              </div>
              <Toggle value={soundAlerts} onChange={setSoundAlerts} />
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Vibrate size={18} className="text-[#6B7FA8]" />
                <span className="text-sm text-[#E8F0FE]">Vibration</span>
              </div>
              <Toggle value={vibration} onChange={setVibration} />
            </div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <RefreshCw size={18} className="text-[#6B7FA8]" />
                <span className="text-sm text-[#E8F0FE]">Auto-sync</span>
              </div>
              <Toggle value={autoSync} onChange={setAutoSync} />
            </div>
          </div>
        </div>

        {/* Logout */}
        <button
          onClick={handleLogout}
          className="w-full border-2 border-[#F43F5E] text-[#F43F5E] font-jb font-bold py-3 rounded flex items-center justify-center gap-2 hover:bg-[#F43F5E]/10 transition-colors tracking-wider"
        >
          <LogOut size={18} />
          LOGOUT
        </button>

        <div className="text-center text-[10px] text-[#3D4F6B] font-jb pt-2">
          LogiVision v2.4.1 • HackOverflow 4.0
        </div>
      </div>
    </div>
  );
};

/* ========================================
   GUARD APP — Main Shell
   ======================================== */
const GuardApp = () => {
  const { mismatches } = useSocket();
  const TABS = [
    { id: 'scan', label: 'SCAN', path: '/guard', icon: Scan, exact: true },
    { id: 'history', label: 'HISTORY', path: '/guard/history', icon: History, exact: false },
    { id: 'alerts', label: 'ALERTS', path: '/guard/alerts', icon: AlertTriangle, exact: false, badge: mismatches.length || null },
    { id: 'profile', label: 'PROFILE', path: '/guard/profile', icon: UserCircle, exact: false },
  ];

  return (
    <div className="w-full h-screen bg-black flex justify-center">
      <div className="w-full max-w-[390px] h-full bg-[#080C14] flex flex-col relative overflow-hidden ring-1 ring-[#1E2D45] shadow-2xl">
        <div className="flex-1 overflow-hidden">
          <Routes>
            <Route path="/" element={<ScanTab />} />
            <Route path="/history" element={<HistoryTab />} />
            <Route path="/alerts" element={<AlertsTab />} />
            <Route path="/profile" element={<ProfileTab />} />
            <Route path="*" element={<Navigate to="/guard" replace />} />
          </Routes>
        </div>
        <div className="h-[80px] shrink-0"></div>
        <MobileBottomTabs tabs={TABS} />
      </div>
    </div>
  );
};

export default GuardApp;
