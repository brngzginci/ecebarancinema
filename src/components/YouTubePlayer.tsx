import React, { useEffect, useRef, useState, MutableRefObject } from "react";
import { getYouTubeId } from "../lib/utils";
import { X, ExternalLink, HelpCircle, Monitor } from "lucide-react";

interface YouTubePlayerProps {
  url: string;
  playing: boolean;
  currentTime: number;
  onStateChange: (playing: boolean, time: number) => void;
  isApplyingSyncRef: MutableRefObject<boolean>;
  clientId: string;
  lastUpdated: number;
}

export default function YouTubePlayer({
  url,
  playing,
  currentTime,
  onStateChange,
  isApplyingSyncRef,
  clientId,
  lastUpdated,
}: YouTubePlayerProps) {
  const containerId = "youtube-player-frame";
  const playerRef = useRef<any>(null);
  const [apiReady, setApiReady] = useState(false);
  const lastProcessedUrlRef = useRef<string>("");
  const syncTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const [isPipSupported, setIsPipSupported] = useState(false);
  const [isPipActive, setIsPipActive] = useState(false);
  const [showPipWarning, setShowPipWarning] = useState(false);
  const playerWrapperRef = useRef<HTMLDivElement>(null);
  
  const silenceReportingUntilRef = useRef<number>(0);
  
  // Track previous external sync time and playing state to detect actual changes
  const prevExternalSyncRef = useRef<{ url: string; playing: boolean; time: number; lastUpdated: number }>({
    url: "",
    playing: false,
    time: 0,
    lastUpdated: 0,
  });

  // Set silence reporting window whenever url changes
  useEffect(() => {
    silenceReportingUntilRef.current = Date.now() + 6000;
  }, [url]);

  // Check PiP support on mount
  useEffect(() => {
    if (typeof window !== "undefined" && "documentPictureInPicture" in window) {
      setIsPipSupported(true);
    }
  }, []);

  const togglePiP = async () => {
    if (isPipActive) {
      if ((window as any).ytPipWindow) {
        (window as any).ytPipWindow.close();
      }
      return;
    }

    if (!isPipSupported) {
      alert("Bu tarayıcı YouTube için gelişmiş PiP modunu desteklemiyor. Alternatif olarak videoya iki kez sağ tıklayıp tarayıcının kendi 'Resim İçinde Resim' seçeneğini kullanabilirsiniz!");
      return;
    }

    // Check if we are inside an iframe (like the AI Studio preview pane)
    if (typeof window !== "undefined" && window.self !== window.top) {
      setShowPipWarning(true);
      return;
    }

    try {
      const pipWindow = await (window as any).documentPictureInPicture.requestWindow({
        width: 640,
        height: 360,
      });

      setIsPipActive(true);
      (window as any).ytPipWindow = pipWindow;

      // Copy styling so look and feel are preserved
      const styleSheets = Array.from(document.styleSheets);
      styleSheets.forEach((sheet) => {
        try {
          const style = document.createElement("style");
          const rules = Array.from(sheet.cssRules).map((r) => r.cssText).join("");
          style.textContent = rules;
          pipWindow.document.head.appendChild(style);
        } catch (e) {
          const link = document.createElement("link");
          link.rel = "stylesheet";
          link.href = sheet.href || "";
          pipWindow.document.head.appendChild(link);
        }
      });

      // Style pip body
      pipWindow.document.body.style.margin = "0";
      pipWindow.document.body.style.backgroundColor = "#0c0a09"; // slate-950

      const playerEl = playerWrapperRef.current;
      if (playerEl) {
        pipWindow.document.body.appendChild(playerEl);
        // Make full size inside PiP
        playerEl.style.width = "100vw";
        playerEl.style.height = "100vh";
        playerEl.style.position = "fixed";
        playerEl.style.top = "0";
        playerEl.style.left = "0";
      }

      pipWindow.addEventListener("pagehide", () => {
        setIsPipActive(false);
        (window as any).ytPipWindow = null;
        
        const originalContainer = document.getElementById("youtube-player-container-slot");
        if (originalContainer && playerEl) {
          playerEl.style.width = "100%";
          playerEl.style.height = "100%";
          playerEl.style.position = "relative";
          originalContainer.appendChild(playerEl);
        }
      });
    } catch (err) {
      console.error("PiP error:", err);
      setShowPipWarning(true);
    }
  };

  // Load YouTube Iframe API
  useEffect(() => {
    const loadYT = () => {
      if ((window as any).YT && (window as any).YT.Player) {
        setApiReady(true);
        return;
      }

      // If callback is already defined, just attach our listener
      const existingCallback = (window as any).onYouTubeIframeAPIReady;
      (window as any).onYouTubeIframeAPIReady = () => {
        if (existingCallback) existingCallback();
        setApiReady(true);
      };

      if (!document.getElementById("yt-iframe-api-script")) {
        const tag = document.createElement("script");
        tag.id = "yt-iframe-api-script";
        tag.src = "https://www.youtube.com/iframe_api";
        const firstScriptTag = document.getElementsByTagName("script")[0];
        firstScriptTag.parentNode?.insertBefore(tag, firstScriptTag);
      }
    };

    loadYT();
  }, []);

  // Initialize or update video player instance
  useEffect(() => {
    if (!apiReady) return;

    const videoId = getYouTubeId(url);
    if (!videoId) return;

    // If player already exists, and video changes
    if (playerRef.current && lastProcessedUrlRef.current !== url) {
      lastProcessedUrlRef.current = url;
      try {
        isApplyingSyncRef.current = true;
        playerRef.current.cueVideoById({ videoId });
      } catch (err) {
        console.error("Video yukleme hatası:", err);
      }
      return;
    }

    // Initialize player
    if (!playerRef.current) {
      lastProcessedUrlRef.current = url;
      try {
        playerRef.current = new (window as any).YT.Player(containerId, {
          height: "100%",
          width: "100%",
          videoId: videoId,
          playerVars: {
            autoplay: playing ? 1 : 0,
            controls: 1,
            modestbranding: 1,
            rel: 0,
            origin: window.location.origin,
          },
          events: {
            onReady: (event: any) => {
              // Set initial state
              if (playing) {
                isApplyingSyncRef.current = true;
                event.target.playVideo();
              }
              if (currentTime > 0) {
                isApplyingSyncRef.current = true;
                event.target.seekTo(currentTime, true);
              }
            },
            onStateChange: (event: any) => {
              const ytState = event.data;
              const YT = (window as any).YT;
              const currTime = event.target.getCurrentTime() || 0;

              // If this was triggered by a programmatic sync, don't propagate back
              if (isApplyingSyncRef.current) {
                // If it transitioned to playing/paused, we can reset the lock
                if (ytState === YT.PlayerState.PLAYING || ytState === YT.PlayerState.PAUSED) {
                  // Small delay to allow events to settle
                  setTimeout(() => {
                    isApplyingSyncRef.current = false;
                  }, 200);
                }
                return;
              }

              // Prevent sending state changes back to server if we are in initial silent/loading period
              if (Date.now() < silenceReportingUntilRef.current) {
                return;
              }

              if (ytState === YT.PlayerState.PLAYING) {
                onStateChange(true, currTime);
              } else if (ytState === YT.PlayerState.PAUSED) {
                onStateChange(false, currTime);
              }
            },
          },
        });
      } catch (err) {
        console.error("YT Player olusturulurken hata:", err);
      }
    }
  }, [apiReady, url]);

  // Handle playing state or current time sync updates from server
  useEffect(() => {
    if (!playerRef.current || !playerRef.current.getPlayerState) return;

    const player = playerRef.current;
    
    // Check if this is a genuinely new sync message we haven't processed
    const syncId = `${url}-${playing}-${currentTime}-${lastUpdated}`;
    const lastSyncId = `${prevExternalSyncRef.current.url}-${prevExternalSyncRef.current.playing}-${prevExternalSyncRef.current.time}-${prevExternalSyncRef.current.lastUpdated}`;
    
    if (syncId === lastSyncId) return;
    prevExternalSyncRef.current = { url, playing, time: currentTime, lastUpdated };

    try {
      const ytState = player.getPlayerState();
      const YT = (window as any).YT;
      const playerPlaying = ytState === YT.PlayerState.PLAYING;
      const playerTime = player.getCurrentTime() || 0;

      // Sync play state
      if (playing !== playerPlaying) {
        isApplyingSyncRef.current = true;
        if (playing) {
          player.playVideo();
        } else {
          player.pauseVideo();
        }
      }

      // Sync time if difference is larger than 2 seconds (to handle network latency/jitter)
      if (Math.abs(currentTime - playerTime) > 2.5) {
        isApplyingSyncRef.current = true;
        player.seekTo(currentTime, true);
      }
    } catch (err) {
      console.warn("Sync uygulanırken hata (Video henuz yuklenmemis olabilir):", err);
    }
  }, [playing, currentTime, lastUpdated, url]);

  // Periodic polling of time to detect local manual scrub/seek actions
  useEffect(() => {
    const interval = setInterval(() => {
      if (!playerRef.current || !playerRef.current.getCurrentTime || isApplyingSyncRef.current) return;
      
      const player = playerRef.current;
      const YT = (window as any).YT;
      
      if (player.getPlayerState && player.getPlayerState() === YT.PlayerState.PLAYING) {
        // Just report the current time regularly, but we don't need to force state updates unless we seeked.
        // Let's check if there was a seek action by comparing local state.
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [onStateChange]);

  return (
    <div id="youtube-player-container-slot" className="w-full h-full relative">
      <div
        ref={playerWrapperRef}
        className="w-full h-full bg-stone-900 rounded-2xl overflow-hidden aspect-video shadow-md border border-pink-100 relative group"
      >
        <div id={containerId} className="w-full h-full" />
        
        {isPipSupported && (
          <button
            onClick={togglePiP}
            className="absolute top-4 right-4 bg-white/85 hover:bg-white text-rose-600 p-2.5 rounded-full shadow-md transition-all duration-300 backdrop-blur-xs flex items-center justify-center hover:scale-105 active:scale-95 z-50"
            title="Resim İçinde Resim (PiP) Modu"
            id="pip-youtube-btn"
          >
            <span className="text-xs font-cute mr-1.5 font-semibold text-rose-600 hidden md:inline">
              {isPipActive ? "Ekranı Geri Al" : "Ekranda Yansıt (PiP)"}
            </span>
            <svg className="w-4 h-4 text-rose-500" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 01-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75a9.06 9.06 0 011.5.124m7.5 10.376A8.965 8.965 0 0012 12.75c-.125 0-.25.002-.374.007m0 0a15.998 15.998 0 00-3.376-3.376m0 0A6.002 6.002 0 005.25 12h.007" />
            </svg>
          </button>
        )}
      </div>

      {showPipWarning && (
        <div className="absolute inset-0 bg-stone-950/95 backdrop-blur-md rounded-2xl z-50 flex flex-col items-center justify-center p-4 text-center text-stone-100 animate-in fade-in zoom-in duration-300">
          <button
            onClick={() => setShowPipWarning(false)}
            className="absolute top-4 right-4 text-stone-400 hover:text-stone-200 transition-colors p-1"
          >
            <X className="w-5 h-5" />
          </button>
          
          <div className="w-12 h-12 bg-rose-500/10 rounded-full flex items-center justify-center mb-3 text-rose-500">
            <Monitor className="w-6 h-6 animate-pulse" />
          </div>
          
          <h3 className="text-base font-cute font-bold text-rose-300 mb-1">
            PiP Modu Sınırlaması (iFrame Güvenliği)
          </h3>
          
          <p className="text-xs text-stone-300 max-w-md mb-4 leading-relaxed px-2">
            Şu an uygulamayı geliştirici önizleme panelinde (iFrame) görüntülediğiniz için tarayıcı güvenlik sebebiyle PiP penceresi açılmasına izin vermiyor. 
            Ancak <strong>canlı sekmeyle girdiğinizde</strong> kusursuz çalışacaktır!
          </p>
          
          <div className="flex flex-col sm:flex-row gap-2.5 w-full max-w-sm px-4">
            <button
              onClick={() => {
                window.open(window.location.href, "_blank");
                setShowPipWarning(false);
              }}
              className="flex-1 bg-rose-600 hover:bg-rose-500 text-white py-2 px-3 rounded-xl text-xs font-semibold shadow-lg shadow-rose-900/30 transition-all flex items-center justify-center gap-1.5 hover:scale-[1.02] active:scale-[0.98]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Yeni Sekmede Aç & Dene
            </button>
            
            <button
              onClick={() => {
                alert("YouTube videosuna üst üste iki kez sağ tıklayın, ardından açılan tarayıcı menüsünden 'Resim içinde resim' (Picture in picture) seçeneğini seçin!");
              }}
              className="flex-1 bg-stone-800 hover:bg-stone-750 text-stone-200 py-2 px-3 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              Pratik Alternatif
            </button>
          </div>
          
          <p className="text-[10px] text-stone-500 mt-3.5 font-mono">
            * Ece ile birlikte izlemek için de bu yeni açılacak sekmeyi kullanabilirsiniz!
          </p>
        </div>
      )}
    </div>
  );
}
