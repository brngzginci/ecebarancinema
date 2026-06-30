export interface PlaybackState {
  videoUrl: string;
  playing: boolean;
  currentTime: number;
  lastUpdated: number;
  issuerId: string;
}

export interface PlaylistItem {
  id: string;
  title: string;
  url: string;
  addedBy: string;
}

export interface FloatingText {
  id: string;
  text: string;
  x: number; // horizontal percentage (0 to 100)
  y: number; // vertical percentage (0 to 100)
  size: number; // font size
  duration: number; // animation speed
  delay: number; // animation delay
  opacity: number;
}

export type SelectedUser = "Baran" | "Ece" | null;
