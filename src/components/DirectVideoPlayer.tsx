import React, { useEffect, useRef, useState, MutableRefObject } from "react";
import { ExternalLink } from "lucide-react";

interface DirectVideoPlayerProps {
  url: string;
  playing: boolean;
  currentTime: number;
  onStateChange: (playing: boolean, time: number) => void;
  isApplyingSyncRef: MutableRefObject<boolean>;
  lastUpdated: number;
}

export default function DirectVideoPlayer({
  url,
  playing,
  currentTime,
  onStateChange,
  isApplyingSyncRef,
  lastUpdated,
}: DirectVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [supportPip, setSupportPip] = useState(false);
  const silenceReportingUntilRef = useRef<number>(0);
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

  // Check Picture-in-Picture support
  useEffect(() => {
    if (typeof document !== "undefined" && document.pictureInPictureEnabled) {
      setSupportPip(true);
    }
  }, []);

  // Sync external changes (from server) to local player
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    // Check if this is a genuinely new sync message we haven't processed
    const syncId = `${url}-${playing}-${currentTime}-${lastUpdated}`;
    const lastSyncId = `${prevExternalSyncRef.current.url}-${prevExternalSyncRef.current.playing}-${prevExternalSyncRef.current.time}-${prevExternalSyncRef.current.lastUpdated}`;

    if (syncId === lastSyncId) return;
    prevExternalSyncRef.current = { url, playing, time: currentTime, lastUpdated };

    try {
      // Sync url
      if (video.src !== url) {
        isApplyingSyncRef.current = true;
        video.src = url;
        video.load();
      }

      // Sync currentTime if difference is significant
      if (Math.abs(video.currentTime - currentTime) > 2.0) {
        isApplyingSyncRef.current = true;
        video.currentTime = currentTime;
      }

      // Sync play/pause state
      if (playing && video.paused) {
        isApplyingSyncRef.current = true;
        video.play().catch((err) => console.log("Play failed:", err));
      } else if (!playing && !video.paused) {
        isApplyingSyncRef.current = true;
        video.pause();
      }
    } catch (err) {
      console.warn("Direct video sync failed:", err);
    }
  }, [url, playing, currentTime, lastUpdated]);

  // Handle local user actions
  const handlePlay = () => {
    const video = videoRef.current;
    if (!video) return;

    if (isApplyingSyncRef.current) {
      isApplyingSyncRef.current = false;
      return;
    }

    if (Date.now() < silenceReportingUntilRef.current) {
      return;
    }

    onStateChange(true, video.currentTime);
  };

  const handlePause = () => {
    const video = videoRef.current;
    if (!video) return;

    if (isApplyingSyncRef.current) {
      isApplyingSyncRef.current = false;
      return;
    }

    if (Date.now() < silenceReportingUntilRef.current) {
      return;
    }

    onStateChange(false, video.currentTime);
  };

  const handleSeeked = () => {
    const video = videoRef.current;
    if (!video) return;

    if (isApplyingSyncRef.current) {
      isApplyingSyncRef.current = false;
      return;
    }

    if (Date.now() < silenceReportingUntilRef.current) {
      return;
    }

    onStateChange(!video.paused, video.currentTime);
  };

  // Toggle Picture in Picture Mode
  const togglePictureInPicture = async () => {
    const video = videoRef.current;
    if (!video) return;

    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch (err) {
      console.error("Picture-in-Picture hatası:", err);
    }
  };

  return (
    <div className="w-full h-full bg-stone-950 rounded-2xl overflow-hidden aspect-video shadow-md border border-pink-100 relative group">
      <video
        ref={videoRef}
        src={url}
        className="w-full h-full object-contain"
        controls
        onPlay={handlePlay}
        onPause={handlePause}
        onSeeked={handleSeeked}
        playsInline
      />
      {supportPip && (
        <button
          onClick={togglePictureInPicture}
          className="absolute top-4 right-4 bg-white/80 hover:bg-white text-pink-600 p-2.5 rounded-full shadow-md transition-all duration-300 backdrop-blur-xs flex items-center justify-center hover:scale-105 active:scale-95"
          title="Resim İçinde Resim (PiP) Modu"
          id="pip-native-btn"
        >
          <span className="text-xs font-cute mr-1.5 font-semibold text-pink-600 hidden md:inline">
            Ekranda Yansıt (PiP)
          </span>
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 100-6 3 3 0 000 6z" />
          </svg>
        </button>
      )}
    </div>
  );
}
