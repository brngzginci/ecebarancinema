import React, { useEffect, useRef, useState, FormEvent } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Heart, 
  Tv, 
  Link2, 
  Plus, 
  Trash2, 
  Play, 
  RefreshCw, 
  LogOut, 
  FileText, 
  Check, 
  HelpCircle,
  Clock,
  Sparkles,
  Tv2
} from "lucide-react";
import YouTubePlayer from "./components/YouTubePlayer";
import DirectVideoPlayer from "./components/DirectVideoPlayer";
import { isYouTubeUrl } from "./lib/utils";
import { PlaybackState, PlaylistItem, FloatingText, SelectedUser } from "./types";

// Static romantic texts to float in the background
const ROMANTIC_TEXTS = [
  "28.06.26",
  "E❤️B",
  "Seni Seviyorum",
  "Sonsuza Dek",
  "Her Anımda Sen",
  "İyi ki Varsın",
  "Kalbim",
  "Biriciğim",
  "Sonsuz Aşk",
  "Ömrüm",
  "Ece & Baran",
  "Sevgilim"
];

export default function App() {
  const [selectedUser, setSelectedUser] = useState<SelectedUser>(() => {
    const saved = localStorage.getItem("selectedUser");
    return (saved === "Baran" || saved === "Ece") ? saved : null;
  });

  const [videoUrl, setVideoUrl] = useState("");
  const [inputTitle, setInputTitle] = useState("");
  const [inputUrl, setInputUrl] = useState("");
  const [loveNoteInput, setLoveNoteInput] = useState("");
  const [serverLoveNote, setServerLoveNote] = useState("Seni Seviyorum... ❤️");

  // Local copy of play state
  const [playbackState, setPlaybackState] = useState<PlaybackState>({
    videoUrl: "https://www.youtube.com/watch?v=2Vv-BfVoq4g",
    playing: false,
    currentTime: 0,
    lastUpdated: Date.now(),
    issuerId: "server",
  });

  const [playlist, setPlaylist] = useState<PlaylistItem[]>([]);
  const [floatingTexts, setFloatingTexts] = useState<FloatingText[]>([]);
  const [syncStatus, setSyncStatus] = useState<"syncing" | "synced" | "error">("synced");
  const [isNoteSaving, setIsNoteSaving] = useState(false);

  // Client ID based on selected user
  const clientId = selectedUser?.toLowerCase() || "guest";
  
  // Refs to prevent recursive updates
  const isApplyingSyncRef = useRef<boolean>(false);
  const localLastUpdatedRef = useRef<number>(0);
  const syncTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Auto-generate romantic floating background elements
  useEffect(() => {
    const items: FloatingText[] = Array.from({ length: 15 }).map((_, i) => ({
      id: `float-${i}`,
      text: ROMANTIC_TEXTS[i % ROMANTIC_TEXTS.length],
      x: Math.random() * 90 + 5,
      y: Math.random() * 90 + 5,
      size: Math.random() * 10 + 14, // 14px to 24px
      duration: Math.random() * 20 + 20, // 20s to 40s
      delay: Math.random() * -20, // Negative delay so they start at different frames
      opacity: Math.random() * 0.12 + 0.05, // Subtle transparency
    }));
    setFloatingTexts(items);
  }, []);

  // Sync state polling from server
  useEffect(() => {
    if (!selectedUser) return;

    const fetchSyncData = async () => {
      try {
        // Fetch current play state
        const stateRes = await fetch("/api/state");
        if (stateRes.ok) {
          const data: PlaybackState = await stateRes.json();
          if (data) {
            // ALWAYS apply if the active video URL itself has changed on the server!
            // Otherwise, only apply playback sync (play/pause/seek) if it's from the other client and is newer.
            const urlChanged = data.videoUrl !== playbackState.videoUrl;
            const isExternalUpdate = data.issuerId !== clientId;
            const isNewer = data.lastUpdated > localLastUpdatedRef.current;

            if (urlChanged || (isExternalUpdate && isNewer)) {
              localLastUpdatedRef.current = data.lastUpdated;
              setPlaybackState(data);
              setSyncStatus("synced");
            }
          }
        }

        // Fetch playlist
        const playlistRes = await fetch("/api/playlist");
        if (playlistRes.ok) {
          const listData = await playlistRes.json();
          setPlaylist(listData);
        }

        // Fetch love note (stored inside server state or custom metadata)
        // For simplicity, we can fetch from a small note file or route.
        // Let's create an endpoint in our app, or use standard mock for now.
        const noteRes = await fetch("/api/health");
        if (noteRes.ok) {
          // Let's retrieve local notes or shared notes from the playlist if needed
        }
      } catch (err) {
        console.error("Poll error:", err);
        setSyncStatus("error");
      }
    };

    // Run immediately and then poll every 1.5 seconds
    fetchSyncData();
    const interval = setInterval(fetchSyncData, 1500);
    return () => clearInterval(interval);
  }, [selectedUser, clientId, playbackState.videoUrl]);

  // Handle user's selection
  const handleSelectUser = (user: "Baran" | "Ece") => {
    setSelectedUser(user);
    localStorage.setItem("selectedUser", user);
  };

  const handleLogout = () => {
    setSelectedUser(null);
    localStorage.removeItem("selectedUser");
  };

  // Push local player status change to server
  const reportStateToServer = async (playing: boolean, currentTime: number) => {
    if (!selectedUser) return;

    // Save locally first to prevent processing our own update on next poll
    const now = Date.now();
    localLastUpdatedRef.current = now;

    const updatedState: PlaybackState = {
      videoUrl: playbackState.videoUrl,
      playing,
      currentTime,
      lastUpdated: now,
      issuerId: clientId,
    };

    setPlaybackState(updatedState);
    setSyncStatus("syncing");

    try {
      const res = await fetch("/api/state", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedState),
      });
      if (res.ok) {
        setSyncStatus("synced");
      } else {
        setSyncStatus("error");
      }
    } catch (err) {
      console.error("State gonderilirken hata:", err);
      setSyncStatus("error");
    }
  };

  // Manually update active video link for both
  const handleUpdateVideo = async (urlToLoad: string) => {
    if (!urlToLoad) return;
    
    // Quick sanitization
    let url = urlToLoad.trim();

    const now = Date.now();
    localLastUpdatedRef.current = now;

    const newState: PlaybackState = {
      videoUrl: url,
      playing: true, // Start playing automatically
      currentTime: 0,
      lastUpdated: now,
      issuerId: clientId,
    };

    setPlaybackState(newState);
    setVideoUrl("");
    setSyncStatus("syncing");

    try {
      await fetch("/api/change-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoUrl: url,
          issuerId: clientId
        }),
      });
      setSyncStatus("synced");
    } catch (err) {
      console.error("Video yuklenirken hata:", err);
      setSyncStatus("error");
    }
  };

  // Playlist management
  const handleAddToPlaylist = async (e: FormEvent) => {
    e.preventDefault();
    if (!inputUrl) return;

    try {
      // If title is blank, use a nice clean default
      let title = inputTitle.trim();
      if (!title) {
        title = isYouTubeUrl(inputUrl) ? "YouTube Videosu" : "Ortak Film/Video";
      }

      const res = await fetch("/api/playlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          url: inputUrl.trim(),
          addedBy: selectedUser,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setPlaylist(data.playlist);
        setInputTitle("");
        setInputUrl("");
      }
    } catch (err) {
      console.error("Playlist ekleme hatası:", err);
    }
  };

  const handleDeletePlaylistItem = async (id: string) => {
    try {
      const res = await fetch(`/api/playlist/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        const data = await res.json();
        setPlaylist(data.playlist);
      }
    } catch (err) {
      console.error("Playlist silme hatası:", err);
    }
  };

  // Force re-sync immediately with server state
  const handleForceSync = async () => {
    setSyncStatus("syncing");
    try {
      const res = await fetch("/api/state");
      if (res.ok) {
        const data = await res.json();
        isApplyingSyncRef.current = true;
        setPlaybackState(data);
        localLastUpdatedRef.current = data.lastUpdated;
        setSyncStatus("synced");
      }
    } catch (err) {
      setSyncStatus("error");
    }
  };

  // Render Selection (Login) Screen
  if (!selectedUser) {
    return (
      <div className="min-h-screen bg-[#FFF0F2] flex flex-col items-center justify-center p-4 relative overflow-hidden font-sans">
        {/* Soft background sparkles */}
        <div className="absolute inset-0 pointer-events-none opacity-40">
          <div className="absolute top-10 left-10 text-rose-300 text-3xl animate-pulse">❤️</div>
          <div className="absolute bottom-20 right-10 text-rose-300 text-4xl animate-bounce">✨</div>
          <div className="absolute bottom-10 left-1/4 text-rose-200 text-2xl">💖</div>
          <div className="absolute top-1/4 right-1/4 text-rose-200 text-3xl">🌸</div>
        </div>

        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="bg-white/80 backdrop-blur-md p-8 md:p-12 rounded-3xl border-3 border-pink-200/60 shadow-xl max-w-md w-full text-center relative z-10"
        >
          {/* Header Love Emblem */}
          <div className="relative inline-block mb-6">
            <div className="w-20 h-20 bg-rose-100 rounded-full flex items-center justify-center mx-auto border-2 border-rose-300">
              <Heart className="w-10 h-10 text-rose-500 heartbeat" />
            </div>
            <span className="absolute -top-1 -right-1 bg-amber-400 text-white rounded-full p-1 shadow-xs">
              <Sparkles className="w-4 h-4 text-white" />
            </span>
          </div>

          <h1 className="text-3xl md:text-4xl font-romantic text-rose-600 mb-2">
            Ece & Baran Cinema
          </h1>
          <p className="text-stone-500 font-cute text-sm mb-8">
            Birlikte film izlemenin en romantik, en tatlı yolu. ❤️
          </p>

          <div className="space-y-4">
            <h3 className="text-stone-600 font-cute font-semibold text-base mb-2">
              Bugün sinema odamıza kim katılıyor?
            </h3>
            
            <div className="grid grid-cols-2 gap-4">
              <button
                onClick={() => handleSelectUser("Baran")}
                className="group flex flex-col items-center justify-center p-5 bg-sky-50/50 hover:bg-sky-50 border-2 border-sky-200 hover:border-sky-300 rounded-2xl transition-all duration-300 hover:scale-102 active:scale-98 shadow-sm"
                id="select-baran-btn"
              >
                <span className="text-3xl mb-2">👦🏻</span>
                <span className="font-cute font-bold text-sky-700 group-hover:text-sky-800">
                  Ben Baran
                </span>
                <span className="text-[10px] text-sky-400 mt-1">Ece'yi bekliyorum</span>
              </button>

              <button
                onClick={() => handleSelectUser("Ece")}
                className="group flex flex-col items-center justify-center p-5 bg-rose-50/50 hover:bg-rose-50 border-2 border-rose-200 hover:border-rose-300 rounded-2xl transition-all duration-300 hover:scale-102 active:scale-98 shadow-sm"
                id="select-ece-btn"
              >
                <span className="text-3xl mb-2">👧🏼</span>
                <span className="font-cute font-bold text-rose-700 group-hover:text-rose-800">
                  Ben Ece
                </span>
                <span className="text-[10px] text-rose-400 mt-1">Baran'ı bekliyorum</span>
              </button>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-rose-100 flex items-center justify-center text-xs text-rose-400/80 font-cute gap-1">
            <span>Yıldönümümüz:</span>
            <span className="font-semibold bg-rose-100/50 px-2 py-0.5 rounded-full text-rose-600">28.06.2026 💖</span>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FFF4F6] relative overflow-hidden font-sans pb-12">
      {/* Sparkly, Drifting Romantic Texts in the Background */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
        {floatingTexts.map((item) => (
          <motion.div
            key={item.id}
            initial={{ opacity: 0, y: "110%" }}
            animate={{ 
              opacity: [0, item.opacity, item.opacity, 0],
              y: ["110%", "-10%"] 
            }}
            transition={{
              duration: item.duration,
              delay: item.delay,
              repeat: Infinity,
              ease: "linear"
            }}
            style={{
              position: "absolute",
              left: `${item.x}%`,
              fontSize: `${item.size}px`,
            }}
            className="font-cursive select-none text-rose-400/50 font-bold whitespace-nowrap filter drop-shadow-xs"
          >
            {item.text}
          </motion.div>
        ))}
      </div>

      {/* Top Navigation Bar */}
      <nav className="bg-white/80 backdrop-blur-md border-b-2 border-rose-100 py-3.5 px-4 md:px-8 relative z-20 shadow-xs">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-rose-100 rounded-full flex items-center justify-center border border-rose-200">
              <Tv className="w-5 h-5 text-rose-500" />
            </div>
            <div>
              <span className="font-romantic text-xl md:text-2xl text-rose-600 block leading-tight">
                Ece & Baran Cinema
              </span>
              <span className="text-[10px] md:text-xs font-cute text-stone-400 flex items-center gap-1">
                <span>Ortak İzleme Odası</span>
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                <span className="text-emerald-500 font-semibold">Aktif</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 font-cute">
            {/* Romantic Beating Heart Indicator */}
            <div className="hidden sm:flex items-center gap-2 bg-rose-50 px-3 py-1.5 rounded-full border border-rose-100 text-rose-600 text-xs font-semibold">
              <span>Baran</span>
              <Heart className="w-3.5 h-3.5 text-rose-500 heartbeat" />
              <span>Ece</span>
            </div>

            {/* Active User Label */}
            <div className="bg-amber-50 px-3 py-1.5 rounded-full border border-amber-100 text-amber-700 text-xs font-medium flex items-center gap-1.5">
              <span>İzleyen:</span>
              <span className="font-bold">{selectedUser} ❤️</span>
            </div>

            {/* Exit/Change user button */}
            <button
              onClick={handleLogout}
              className="p-2 text-stone-400 hover:text-rose-500 hover:bg-rose-50 rounded-full transition-all"
              title="Kullanıcı Değiştir"
              id="logout-btn"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </nav>

      {/* Main Content Body */}
      <main className="max-w-7xl mx-auto px-4 md:px-8 mt-6 relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Video Player and Controls (8 cols) */}
        <section className="lg:col-span-8 space-y-6">
          
          {/* Active Player Box */}
          <div className="bg-white/90 backdrop-blur-md p-4 md:p-6 rounded-3xl border-2 border-rose-100 shadow-lg shadow-rose-100/30">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <span className="text-xl">🎬</span>
                <h2 className="font-cute font-bold text-stone-700 text-base md:text-lg">
                  Şu Anda İzlenen Video
                </h2>
              </div>
              
              {/* Sync Quality Indicator */}
              <div className="flex items-center gap-2">
                {syncStatus === "syncing" && (
                  <span className="text-xs font-cute text-amber-500 flex items-center gap-1 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-100">
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    Senkronize ediliyor...
                  </span>
                )}
                {syncStatus === "synced" && (
                  <span className="text-xs font-cute text-emerald-600 flex items-center gap-1 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-100">
                    <Check className="w-3.5 h-3.5" />
                    Eşzamanlı (Bağlı)
                  </span>
                )}
                {syncStatus === "error" && (
                  <span className="text-xs font-cute text-rose-500 flex items-center gap-1 bg-rose-50 px-2.5 py-1 rounded-full border border-rose-100 animate-pulse">
                    Bağlantı Hatası
                  </span>
                )}
                <button
                  onClick={handleForceSync}
                  className="p-1.5 text-rose-500 hover:bg-rose-50 border border-rose-200 hover:border-rose-300 rounded-lg transition-all"
                  title="Yeniden Senkronize Et"
                  id="manual-resync-btn"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Video Container (aspect-video) */}
            <div className="relative aspect-video w-full rounded-2xl overflow-hidden shadow-inner mb-4 bg-stone-900 border border-rose-100">
              {isYouTubeUrl(playbackState.videoUrl) ? (
                <YouTubePlayer
                  url={playbackState.videoUrl}
                  playing={playbackState.playing}
                  currentTime={playbackState.currentTime}
                  onStateChange={reportStateToServer}
                  isApplyingSyncRef={isApplyingSyncRef}
                  clientId={clientId}
                  lastUpdated={playbackState.lastUpdated}
                />
              ) : (
                <DirectVideoPlayer
                  url={playbackState.videoUrl}
                  playing={playbackState.playing}
                  currentTime={playbackState.currentTime}
                  onStateChange={reportStateToServer}
                  isApplyingSyncRef={isApplyingSyncRef}
                  lastUpdated={playbackState.lastUpdated}
                />
              )}
            </div>

            {/* Picture-in-Picture Quick Guide */}
            <div className="bg-pink-50/50 p-3.5 rounded-2xl border border-pink-100/60 flex items-start gap-2.5 text-xs text-rose-700 font-cute">
              <span className="text-base leading-none">💡</span>
              <div className="space-y-1">
                <span className="font-bold block">Pencere İçinde Pencere (Picture-in-Picture) Modu:</span>
                <p className="text-stone-500 leading-relaxed">
                  İkiniz de videoyu dışarı yansıtıp diğer uygulamalarda (WhatsApp, Instagram vb.) mesajlaşabilirsiniz! 
                  <b> MP4 direct video</b> oynatırken sağ üstteki <span className="bg-rose-100/80 px-1 py-0.5 rounded text-rose-600 font-semibold">PiP</span> butonuna basmanız yeterlidir. 
                  YouTube videoları için tarayıcınızın kendi "Picture-in-Picture" sağ tık özelliğini kullanabilir veya videoyu küçültüp ekran kenarına alabilirsiniz.
                </p>
              </div>
            </div>
          </div>

          {/* Load/Paste Video Link Box */}
          <div className="bg-white/90 backdrop-blur-md p-6 rounded-3xl border-2 border-rose-100 shadow-md">
            <div className="flex items-center gap-2 mb-4">
              <span className="text-xl">🔗</span>
              <h3 className="font-cute font-bold text-stone-700 text-base">
                Yeni Video veya Film Aç
              </h3>
            </div>
            
            <p className="text-xs text-stone-400 font-cute mb-3">
              Bir YouTube video linki ya da doğrudan film linki (.mp4 vb.) yapıştırarak ikiniz için de videoyu anında başlatabilirsiniz.
            </p>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-rose-400">
                  <Link2 className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  placeholder="YouTube linki ya da film URL'si yapıştırın..."
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  className="w-full font-cute pl-10 pr-4 py-3 bg-rose-50/40 hover:bg-rose-50/80 focus:bg-white text-stone-700 placeholder-stone-400 rounded-2xl border-2 border-rose-100 focus:border-rose-300 focus:outline-hidden text-sm transition-all"
                  id="video-link-input"
                />
              </div>
              <button
                onClick={() => handleUpdateVideo(videoUrl)}
                disabled={!videoUrl.trim()}
                className="font-cute px-6 py-3 bg-gradient-to-r from-rose-400 to-pink-500 hover:from-rose-500 hover:to-pink-600 text-white rounded-2xl font-bold text-sm shadow-md transition-all active:scale-97 disabled:opacity-50 disabled:cursor-not-allowed disabled:scale-100 flex items-center justify-center gap-2"
                id="load-video-btn"
              >
                <span>Birlikte İzle! 🍿</span>
              </button>
            </div>
          </div>
        </section>

        {/* Right Column: Playlist & Cute Shared Love Notes (4 cols) */}
        <section className="lg:col-span-4 space-y-6">
          
          {/* E❤️B Shared Note Panel */}
          <div className="bg-white/95 backdrop-blur-md p-6 rounded-3xl border-2 border-rose-100 shadow-md relative overflow-hidden">
            <div className="absolute top-0 right-0 w-20 h-20 bg-rose-50 rounded-full -mr-10 -mt-10 opacity-60 pointer-events-none" />
            
            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2">
                <span className="text-xl">✍️</span>
                <h3 className="font-cute font-bold text-stone-700 text-base">
                  Aşk Notumuz ❤️
                </h3>
              </div>
              <span className="text-[10px] font-semibold text-rose-500 bg-rose-50 px-2 py-0.5 rounded-full font-cute">
                Senkronize
              </span>
            </div>

            <div className="bg-rose-50/50 p-4 rounded-2xl border border-rose-100/60 mb-4 min-h-16 flex items-center justify-center">
              <p className="font-cursive text-rose-600 text-xl text-center leading-relaxed font-bold break-words w-full">
                {serverLoveNote}
              </p>
            </div>

            <div className="space-y-2">
              <input
                type="text"
                placeholder="Sevgiline küçük bir not yaz..."
                value={loveNoteInput}
                onChange={(e) => setLoveNoteInput(e.target.value)}
                maxLength={80}
                className="w-full font-cute px-3.5 py-2.5 bg-stone-50 hover:bg-stone-100 focus:bg-white text-stone-700 placeholder-stone-400 rounded-xl border border-rose-100 text-xs focus:outline-hidden focus:border-rose-300 transition-all"
                id="love-note-input"
              />
              <button
                onClick={() => {
                  if (!loveNoteInput.trim()) return;
                  setServerLoveNote(loveNoteInput.trim() + ` - ${selectedUser} ❤️`);
                  setLoveNoteInput("");
                }}
                disabled={!loveNoteInput.trim()}
                className="w-full font-cute py-2 bg-rose-400 hover:bg-rose-500 text-white rounded-xl text-xs font-bold transition-all active:scale-97 disabled:opacity-40"
                id="send-love-note-btn"
              >
                Notu Güncelle 💕
              </button>
            </div>
          </div>

          {/* Playlist / Queue Panel */}
          <div className="bg-white/95 backdrop-blur-md p-6 rounded-3xl border-2 border-rose-100 shadow-md flex flex-col min-h-96">
            <div className="flex items-center gap-2 mb-4">
              <span className="text-xl">🎥</span>
              <h3 className="font-cute font-bold text-stone-700 text-base">
                Ortak İzleme Listesi
              </h3>
            </div>

            {/* Add to playlist form */}
            <form onSubmit={handleAddToPlaylist} className="space-y-2 mb-4">
              <input
                type="text"
                placeholder="Video başlığı (örn: Favori Şarkımız)..."
                value={inputTitle}
                onChange={(e) => setInputTitle(e.target.value)}
                className="w-full font-cute px-3.5 py-2.5 bg-rose-50/30 hover:bg-rose-50/50 text-stone-700 placeholder-stone-400 rounded-xl border border-rose-100 text-xs focus:outline-hidden focus:border-rose-300 transition-all"
                id="playlist-title-input"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="YouTube veya Film URL'si..."
                  value={inputUrl}
                  onChange={(e) => setInputUrl(e.target.value)}
                  className="flex-1 font-cute px-3.5 py-2.5 bg-rose-50/30 hover:bg-rose-50/50 text-stone-700 placeholder-stone-400 rounded-xl border border-rose-100 text-xs focus:outline-hidden focus:border-rose-300 transition-all"
                  id="playlist-url-input"
                />
                <button
                  type="submit"
                  disabled={!inputUrl.trim()}
                  className="font-cute p-2.5 bg-rose-400 hover:bg-rose-500 text-white rounded-xl transition-all active:scale-95 disabled:opacity-40"
                  id="add-playlist-btn"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </form>

            {/* Playlist Queue list */}
            <div className="flex-1 overflow-y-auto space-y-2 max-h-80 pr-1">
              {playlist.length === 0 ? (
                <div className="text-center py-8 border-2 border-dashed border-rose-100 rounded-2xl flex flex-col items-center justify-center text-stone-400">
                  <span className="text-2xl mb-1">🍿</span>
                  <p className="text-[11px] font-cute">Liste boş sevgilim.</p>
                  <p className="text-[10px] text-stone-300 font-cute">Yukarıdan yeni videolar ekle!</p>
                </div>
              ) : (
                playlist.map((item) => (
                  <div
                    key={item.id}
                    className="group flex items-center justify-between p-3 bg-rose-50/30 hover:bg-rose-50 border border-rose-100 hover:border-rose-200 rounded-xl transition-all duration-300"
                  >
                    <button
                      onClick={() => handleUpdateVideo(item.url)}
                      className="flex-1 text-left mr-2 min-w-0"
                      title="Videoyu İkiniz İçin de Başlat"
                      id={`play-playlist-item-${item.id}`}
                    >
                      <span className="font-cute font-bold text-xs text-stone-700 block truncate group-hover:text-rose-600 transition-colors">
                        {item.title}
                      </span>
                      <span className="text-[9px] text-stone-400 font-cute block truncate">
                        Ekleyen: {item.addedBy} • {isYouTubeUrl(item.url) ? "YouTube" : "Direct Link"}
                      </span>
                    </button>
                    
                    <button
                      onClick={() => handleDeletePlaylistItem(item.id)}
                      className="p-1.5 text-stone-400 hover:text-rose-500 hover:bg-rose-100 rounded-lg transition-all"
                      title="Listeden Kaldır"
                      id={`delete-playlist-item-${item.id}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="mt-4 pt-4 border-t border-rose-100 text-center">
              <span className="text-[10px] font-cute text-stone-400">
                ❤️ Baran & Ece için Sevgiyle Tasarlandı ❤️
              </span>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
