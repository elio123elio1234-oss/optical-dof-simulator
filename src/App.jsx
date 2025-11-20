import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Upload, Sliders, Image as ImageIcon, Eye, EyeOff, Download, RotateCcw, MoveVertical, Maximize2, Layers, Box, Camera, CameraOff, Aperture } from 'lucide-react';

export default function TiltShiftApp() {
  const [imageSrc, setImageSrc] = useState(null);
  const [loading, setLoading] = useState(false);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  
  const fileInputRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  
  // פרמטרים התחלתיים
  const defaultParams = {
    blur: 6,            // עוצמת טשטוש
    position: 50,       // מיקום (אחוזים)
    width: 20,          // רוחב הפוקוס (אחוזים)
    feather: 15,        // ריכוך המעבר (אחוזים)
    contrast: 110,      // ניגודיות
    saturation: 120,    // רוויה
    angle: 0,           // זווית הפוקוס (מעלות)
    keystone: 0         // תיקון טרפז (מעלות)
  };

  const [params, setParams] = useState(defaultParams);
  const [showGuides, setShowGuides] = useState(true);
  
  // משתנים לגרירה
  const [isDragging, setIsDragging] = useState(false);
  const [dragTarget, setDragTarget] = useState(null); 
  const imageContainerRef = useRef(null);

  // טעינת תמונת ברירת מחדל
  useEffect(() => {
    if (!isCameraActive) {
       setImageSrc("/api/placeholder/800/600"); 
    }
    
    // Cleanup camera on unmount
    return () => {
      stopCamera();
    };
  }, []);

  // חיבור הזרם לוידאו ברגע שהמצלמה פעילה
  useEffect(() => {
    if (isCameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(e => console.error("Video play failed:", e));
    }
  }, [isCameraActive]);

  // --- Camera Logic ---

  const startCamera = async () => {
    try {
      setLoading(true);
      setCameraError(null);
      
      // בקשת גישה למצלמה
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          facingMode: 'environment', // מעדיף מצלמה אחורית בניידים
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        },
        audio: false // חשוב: לא לבקש אודיו כדי למנוע בעיות אבטחה והשתקה
      });
      
      streamRef.current = stream;
      setIsCameraActive(true);
      setImageSrc(null); // ניקוי תמונה סטטית
      setLoading(false);

    } catch (err) {
      console.error("Camera error:", err);
      setCameraError("לא ניתן לגשת למצלמה. אנא ודא שיש אישור גישה ושהאתר מאובטח (HTTPS).");
      setLoading(false);
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setIsCameraActive(false);
  };

  const capturePhoto = () => {
    if (videoRef.current) {
      const video = videoRef.current;
      const canvas = document.createElement('canvas');
      // Set canvas size to match video resolution
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      
      const ctx = canvas.getContext('2d');
      // שיקוף אופקי אם זו מצלמה קדמית (אופציונלי, כרגע לא מיושם כדי לשמור על פשטות)
      ctx.drawImage(video, 0, 0);
      
      // Convert to image URL
      const capturedImage = canvas.toDataURL('image/png');
      
      // Stop camera and switch to edit mode
      stopCamera();
      setImageSrc(capturedImage);
    }
  };

  // --- Image Upload Logic ---

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      stopCamera(); // Ensure camera is off
      setLoading(true);
      const reader = new FileReader();
      reader.onload = (event) => {
        setImageSrc(event.target.result);
        setLoading(false);
      };
      reader.readAsDataURL(file);
    }
    e.target.value = null; 
  };

  const triggerFileSelect = () => fileInputRef.current?.click();
  const handleReset = () => setParams(defaultParams);
  const handleUpdate = (key, value) => setParams(prev => ({ ...prev, [key]: Number(value) }));

  // --- Drag Logic ---

  const getRelativeY = (clientY) => {
    if (!imageContainerRef.current) return 0;
    const rect = imageContainerRef.current.getBoundingClientRect();
    const y = clientY - rect.top;
    return Math.max(0, Math.min(100, (y / rect.height) * 100));
  };

  const handleMouseDown = (e, target) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
    setDragTarget(target);
  };

  useEffect(() => {
    const handleMouseMove = (e) => {
      if (!isDragging || !dragTarget) return;

      const currentY = getRelativeY(e.clientY);

      if (dragTarget === 'center') {
        handleUpdate('position', currentY);
      } else if (dragTarget === 'top-edge') {
        const newHalfWidth = Math.abs(params.position - currentY);
        handleUpdate('width', newHalfWidth * 2);
      } else if (dragTarget === 'bottom-edge') {
        const newHalfWidth = Math.abs(currentY - params.position);
        handleUpdate('width', newHalfWidth * 2);
      }
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      setDragTarget(null);
    };

    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      window.addEventListener('touchmove', (e) => handleMouseMove(e.touches[0]));
      window.addEventListener('touchend', handleMouseUp);
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('touchmove', (e) => handleMouseMove(e.touches[0]));
      window.removeEventListener('touchend', handleMouseUp);
    };
  }, [isDragging, dragTarget, params.position]);


  // --- Mask & Styles ---

  const maskStyle = useMemo(() => {
    const pos = params.position;
    const halfWidth = params.width / 2;
    const feather = params.feather;

    const stop1 = Math.max(0, pos - halfWidth - feather);
    const stop2 = Math.max(0, pos - halfWidth);
    const stop3 = Math.min(100, pos + halfWidth);
    const stop4 = Math.min(100, pos + halfWidth + feather);

    // Rotation
    const gradientAngle = params.angle + 180;

    const gradient = `linear-gradient(${gradientAngle}deg, 
      black 0%, 
      black ${stop1}%, 
      transparent ${stop2}%, 
      transparent ${stop3}%, 
      black ${stop4}%, 
      black 100%
    )`;

    return {
      maskImage: gradient,
      WebkitMaskImage: gradient, 
    };
  }, [params]);

  const keystoneStyle = {
    transform: `perspective(1000px) rotateX(${params.keystone}deg)`,
    transformOrigin: 'center center',
    transition: 'transform 0.1s ease-out'
  };

  // --- Export Logic ---

  const handleDownload = () => {
    if (!imageSrc && !isCameraActive) return;
    
    // If in camera mode, capture first then download? 
    // Or just download current frame. Let's support capture-download.
    const sourceElement = isCameraActive ? videoRef.current : null;
    const currentSrc = imageSrc;

    try {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      
      const processExport = (imgOrVideo) => {
          const w = isCameraActive ? imgOrVideo.videoWidth : imgOrVideo.width;
          const h = isCameraActive ? imgOrVideo.videoHeight : imgOrVideo.height;

          canvas.width = w;
          canvas.height = h;
          
          // 1. Base
          ctx.filter = `contrast(${params.contrast}%) saturate(${params.saturation}%)`;
          ctx.drawImage(imgOrVideo, 0, 0, w, h);
          
          // 2. Blur Layer
          const blurCanvas = document.createElement('canvas');
          blurCanvas.width = w;
          blurCanvas.height = h;
          const bCtx = blurCanvas.getContext('2d');
          
          bCtx.filter = `blur(${params.blur * 2}px) contrast(${params.contrast}%) saturate(${params.saturation}%)`; 
          bCtx.drawImage(imgOrVideo, 0, 0, w, h);
          
          // 3. Gradient Mask
          const maskCanvas = document.createElement('canvas');
          maskCanvas.width = w;
          maskCanvas.height = h;
          const mCtx = maskCanvas.getContext('2d');
          
          const cx = w / 2;
          const cy = h / 2;
          const r = Math.sqrt(w*w + h*h);
          const angleRad = (params.angle - 90) * (Math.PI / 180);

          const x1 = cx - r * Math.cos(angleRad);
          const y1 = cy - r * Math.sin(angleRad);
          const x2 = cx + r * Math.cos(angleRad);
          const y2 = cy + r * Math.sin(angleRad);

          const gradient = mCtx.createLinearGradient(x1, y1, x2, y2);
          
          const pos = params.position / 100;
          const halfWidth = (params.width / 2) / 100;
          const feather = params.feather / 100;
          
          gradient.addColorStop(0, 'white');
          gradient.addColorStop(Math.max(0, 0.5 + (pos - 0.5) - halfWidth - feather), 'white');
          gradient.addColorStop(Math.max(0, 0.5 + (pos - 0.5) - halfWidth), 'black'); 
          gradient.addColorStop(Math.min(1, 0.5 + (pos - 0.5) + halfWidth), 'black');
          gradient.addColorStop(Math.min(1, 0.5 + (pos - 0.5) + halfWidth + feather), 'white');
          gradient.addColorStop(1, 'white');
          
          mCtx.fillStyle = gradient;
          mCtx.fillRect(0, 0, w, h);
          
          // Apply Mask
          bCtx.globalCompositeOperation = 'destination-in';
          bCtx.drawImage(maskCanvas, 0, 0);
          
          // 4. Combine
          ctx.globalCompositeOperation = 'source-over';
          ctx.filter = 'none'; 
          ctx.drawImage(blurCanvas, 0, 0);
          
          const link = document.createElement('a');
          link.download = 'tilt-shift-export.png';
          link.href = canvas.toDataURL('image/png');
          link.click();
      };

      if (isCameraActive && sourceElement) {
        processExport(sourceElement);
      } else {
        const img = new Image();
        img.crossOrigin = "Anonymous";
        img.onload = () => processExport(img);
        img.src = currentSrc;
      }

    } catch (err) {
      console.error(err);
      alert("Export failed");
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 font-sans selection:bg-pink-500 selection:text-white" dir="rtl">
      <div className="flex flex-col-reverse lg:flex-row min-h-screen lg:max-h-screen lg:overflow-hidden">
        
        {/* Controls Panel */}
        <div className="w-full lg:w-80 flex-shrink-0 bg-gray-800 border-l border-gray-700 flex flex-col shadow-xl z-20">
          <div className="p-6 border-b border-gray-700">
            <h1 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-pink-500 to-violet-500 flex items-center gap-2">
              <MoveVertical className="text-pink-500 w-6 h-6" />
              Tilt Shift Lab
            </h1>
          </div>

          <div className="p-6 space-y-8 flex-1 lg:overflow-y-auto">
            
            {/* Source Selection */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider">מקור תמונה</label>
              
              <div className="grid grid-cols-2 gap-2">
                {/* Upload Button */}
                <div className="relative">
                   <input 
                    ref={fileInputRef}
                    type="file" 
                    accept="image/*" 
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                  <button 
                    onClick={triggerFileSelect}
                    className={`flex flex-col items-center justify-center gap-2 w-full py-4 border-2 border-dashed rounded-lg transition-all text-xs ${!isCameraActive ? 'border-pink-500 bg-gray-750 text-white' : 'border-gray-600 text-gray-400 hover:bg-gray-750'}`}
                  >
                    <Upload size={20} />
                    <span>העלאה</span>
                  </button>
                </div>

                {/* Camera Button */}
                <button 
                  onClick={isCameraActive ? stopCamera : startCamera}
                  className={`flex flex-col items-center justify-center gap-2 w-full py-4 border-2 border-dashed rounded-lg transition-all text-xs ${isCameraActive ? 'border-pink-500 bg-gray-750 text-white' : 'border-gray-600 text-gray-400 hover:bg-gray-750'}`}
                >
                  {isCameraActive ? <CameraOff size={20} /> : <Camera size={20} />}
                  <span>{isCameraActive ? 'סגור מצלמה' : 'מצלמה'}</span>
                </button>
              </div>
            </div>

            {/* Sliders */}
            <div className="space-y-6">
              <ControlGroup 
                label="עוצמת טשטוש" 
                value={params.blur} 
                onChange={(v) => handleUpdate('blur', v)} 
                min={0} max={20} 
              />
              
              <ControlGroup 
                label="מיקום הפוקוס" 
                value={params.position} 
                onChange={(v) => handleUpdate('position', v)} 
                min={0} max={100} unit="%"
              />

              <ControlGroup 
                label="רוחב הפוקוס" 
                value={params.width} 
                onChange={(v) => handleUpdate('width', v)} 
                min={5} max={100} unit="%"
              />
              
              <ControlGroup 
                label="זווית (Angle)" 
                value={params.angle} 
                onChange={(v) => handleUpdate('angle', v)} 
                min={-90} max={90} unit="°"
                icon={<RotateCcw size={12} />}
              />

              <ControlGroup 
                label="תיקון טרפז (Keystone)" 
                value={params.keystone} 
                onChange={(v) => handleUpdate('keystone', v)} 
                min={-25} max={25} unit="°"
                icon={<Box size={12} />}
              />

               <ControlGroup 
                label="ריכוך מעבר (Feather)" 
                value={params.feather} 
                onChange={(v) => handleUpdate('feather', v)} 
                min={0} max={50} unit="%"
              />

              <div className="border-t border-gray-700 pt-6 space-y-6">
                 <div className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
                    <Sliders size={12} />
                    <span>עיבוד צבע</span>
                 </div>
                 <ControlGroup 
                  label="רוויה (Saturation)" 
                  value={params.saturation} 
                  onChange={(v) => handleUpdate('saturation', v)} 
                  min={0} max={200} unit="%" compact
                />
                 <ControlGroup 
                  label="ניגודיות (Contrast)" 
                  value={params.contrast} 
                  onChange={(v) => handleUpdate('contrast', v)} 
                  min={50} max={150} unit="%" compact
                />
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="p-6 bg-gray-850 border-t border-gray-700 grid grid-cols-2 gap-3">
            <button onClick={handleReset} className="btn-secondary flex items-center justify-center gap-2 px-4 py-2 rounded-md text-sm font-medium text-gray-300 hover:bg-gray-700">
              <RotateCcw size={14} /> איפוס
            </button>
            
            {isCameraActive ? (
               <button 
                  onClick={capturePhoto} 
                  className="flex items-center justify-center gap-2 px-4 py-2 rounded-md text-sm font-medium bg-pink-600 hover:bg-pink-500 text-white shadow-[0_0_15px_rgba(219,39,119,0.3)] transition-all"
                >
                <Aperture size={14} /> צלם תמונה
              </button>
            ) : (
              <button onClick={handleDownload} disabled={!imageSrc} className="flex items-center justify-center gap-2 px-4 py-2 rounded-md text-sm font-medium bg-pink-600 hover:bg-pink-500 text-white transition-all disabled:opacity-50">
                <Download size={14} /> שמירה
              </button>
            )}
          </div>
        </div>

        {/* Preview Area */}
        <div className="flex-1 bg-black relative overflow-hidden flex items-center justify-center p-0 lg:p-8 select-none cursor-default min-h-[50vh] lg:min-h-auto">
          
          {/* Top Bar Controls */}
          <div className="absolute top-4 left-4 z-30 flex gap-2">
             <div className="bg-gray-900/80 backdrop-blur text-xs text-gray-400 px-3 py-1.5 rounded-full border border-gray-700 pointer-events-none flex items-center gap-2">
                {isCameraActive && <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"/>}
                {isDragging ? 'מבצע התאמה...' : (isCameraActive ? 'מצלמה פעילה - גרור להתאמה' : 'גרור קווים להתאמה')}
             </div>
            <button 
              onClick={() => setShowGuides(!showGuides)}
              className={`p-2 rounded-full transition-colors ${showGuides ? 'bg-pink-500 text-white' : 'bg-gray-800 text-gray-400 hover:bg-gray-700'}`}
            >
              {showGuides ? <Eye size={18} /> : <EyeOff size={18} />}
            </button>
          </div>

          {/* Main Content: Image OR Video */}
          <div 
            className="relative shadow-2xl max-w-full max-h-full"
            style={{ perspective: '1000px' }}
          >
             {cameraError && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/90 z-50 text-center p-6">
                  <div className="text-red-400">{cameraError}</div>
                </div>
              )}

            <div ref={imageContainerRef} className="relative group origin-center" style={keystoneStyle}>
              
              {/* --- LAYER 1: SHARP BASE --- */}
              {isCameraActive ? (
                // Video Element for Sharp Base
                // Added 'muted' to prevent fullscreen native player on mobile
                <video 
                  ref={videoRef}
                  autoPlay 
                  playsInline
                  muted 
                  className="block max-w-full max-h-[85vh] object-contain pointer-events-none"
                  style={{ filter: `contrast(${params.contrast}%) saturate(${params.saturation}%)` }}
                />
              ) : imageSrc ? (
                // Image Element for Sharp Base
                <img 
                  src={imageSrc} 
                  alt="Original" 
                  className="block max-w-full max-h-[85vh] object-contain pointer-events-none"
                  style={{ filter: `contrast(${params.contrast}%) saturate(${params.saturation}%)` }}
                />
              ) : null}


              {/* --- LAYER 2: BLURRED OVERLAY (With Mask) --- */}
              
              {(isCameraActive || imageSrc) && (
                <div 
                  className="absolute inset-0 pointer-events-none"
                  style={maskStyle} // Applies the gradient mask (transparent in middle)
                >
                   {isCameraActive ? (
                      // Duplicated Video for Blur
                      <div className="w-full h-full overflow-hidden relative">
                          {streamRef.current && (
                            <VideoMirror 
                                stream={streamRef.current} 
                                className="w-full h-full object-contain" 
                                style={{ 
                                  width: '100%', 
                                  height: '100%',
                                  filter: `blur(${params.blur}px) contrast(${params.contrast}%) saturate(${params.saturation}%)` 
                                }}
                            />
                          )}
                      </div>
                   ) : (
                      // Image Background for Blur
                      <div 
                        className="w-full h-full"
                        style={{
                          backgroundImage: `url(${imageSrc})`,
                          backgroundSize: '100% 100%',
                          backgroundPosition: 'center',
                          backgroundRepeat: 'no-repeat',
                          filter: `blur(${params.blur}px) contrast(${params.contrast}%) saturate(${params.saturation}%)`
                        }}
                      />
                   )}
                </div>
              )}
            </div>

            {/* --- LAYER 3: GUIDES --- */}
            {showGuides && (isCameraActive || imageSrc) && (
              <div 
                className="absolute inset-0 pointer-events-none overflow-hidden"
                style={{ transform: `rotate(${params.angle}deg)` }}
              >
                <div className="w-full h-full relative pointer-events-auto">
                  
                  {/* Top Boundary Line */}
                  <div 
                    className="absolute w-[150%] left-[-25%] h-4 -mt-2 cursor-row-resize flex items-center justify-center group/line hover:bg-pink-500/10 transition-colors z-20"
                    style={{ top: `${Math.max(0, params.position - (params.width/2))}%` }}
                    onMouseDown={(e) => handleMouseDown(e, 'top-edge')}
                    onTouchStart={(e) => handleMouseDown(e.touches[0], 'top-edge')}
                  >
                    <div className="w-full h-[1px] bg-white/60 group-hover/line:bg-pink-400 shadow-[0_0_5px_rgba(0,0,0,0.5)]" />
                  </div>

                  {/* Center Focus Line */}
                  <div 
                    className="absolute w-[150%] left-[-25%] h-12 -mt-6 cursor-move flex items-center justify-center group/center z-10"
                    style={{ top: `${params.position}%` }}
                    onMouseDown={(e) => handleMouseDown(e, 'center')}
                    onTouchStart={(e) => handleMouseDown(e.touches[0], 'center')}
                  >
                    <div className="w-full h-[1px] border-t-2 border-pink-500/60 border-dashed group-hover/center:border-pink-400 shadow-[0_1px_3px_rgba(0,0,0,0.8)]" />
                    <div className="absolute bg-pink-600 text-white p-1 rounded shadow-lg transform transition-transform group-hover/center:scale-110">
                      <Maximize2 size={12} />
                    </div>
                  </div>

                  {/* Bottom Boundary Line */}
                  <div 
                    className="absolute w-[150%] left-[-25%] h-4 -mt-2 cursor-row-resize flex items-center justify-center group/line hover:bg-pink-500/10 transition-colors z-20"
                    style={{ top: `${Math.min(100, params.position + (params.width/2))}%` }}
                    onMouseDown={(e) => handleMouseDown(e, 'bottom-edge')}
                    onTouchStart={(e) => handleMouseDown(e.touches[0], 'bottom-edge')}
                  >
                    <div className="w-full h-[1px] bg-white/60 group-hover/line:bg-pink-400 shadow-[0_0_5px_rgba(0,0,0,0.5)]" />
                  </div>

                </div>
              </div>
            )}
            
            {/* Empty State */}
            {!isCameraActive && !imageSrc && !loading && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                 <div className="text-center text-gray-500 flex flex-col items-center gap-4">
                  <ImageIcon size={48} className="opacity-20" />
                  <p>בחר תמונה או הפעל מצלמה</p>
                </div>
              </div>
            )}
          </div>
          
          {loading && (
            <div className="absolute inset-0 bg-black/80 flex items-center justify-center z-50">
              <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-pink-500"></div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Helper component to render the blurred video layer
// This ensures the second video element gets the stream attached correctly
const VideoMirror = ({ stream, className, style }) => {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) {
      ref.current.srcObject = stream;
      ref.current.play();
    }
  }, [stream]);
  return <video ref={ref} className={className} style={style} autoPlay playsInline muted />;
};

function ControlGroup({ label, value, onChange, min, max, unit = "", compact = false, icon = null }) {
  return (
    <div className={compact ? "space-y-1" : "space-y-3"}>
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-2">
          {icon && <span className="text-pink-500">{icon}</span>}
          <label className="text-sm font-medium text-gray-300">{label}</label>
        </div>
        <span className="text-xs font-mono text-pink-400 bg-pink-500/10 px-1.5 py-0.5 rounded min-w-[3rem] text-center">
          {Math.round(value)}{unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-pink-500 hover:accent-pink-400 transition-all dir-ltr"
      />
    </div>
  );
}