import { StudyMusicCategoryId } from '../types/study';

export type SoundscapePreset =
  | 'brown_noise'
  | 'soft_rain'
  | 'deep_drone'
  | 'forest_wind'
  | 'pink_noise'
  | 'warm_pad'
  | 'night_crickets';

export interface StudyMusicTrack {
  id: string;
  title: string;
  artist: string;
  style: string;
  category: StudyMusicCategoryId;
  durationLabel: string;
  sourceType: 'ambient' | 'youtube';
  /** For Web Audio synthesized ambient soundscapes (100% copyright-free, offline-safe) */
  ambientPreset?: SoundscapePreset;
  /** Official YouTube video ID for optional official embed streams */
  youtubeId?: string;
}

export interface StudyMusicCategoryMeta {
  id: StudyMusicCategoryId;
  title: string;
  subtitle: string;
}

export const STUDY_MUSIC_CATEGORIES: StudyMusicCategoryMeta[] = [
  {
    id: 'deep_focus',
    title: 'Deep Focus',
    subtitle: 'Minimal ambient drones, brown noise, and long-form concentration soundscapes',
  },
  {
    id: 'memorization',
    title: 'Memorization / Learning',
    subtitle: 'Calm classical & alpha-friendly background textures for active retention',
  },
  {
    id: 'exam_mode',
    title: 'Exam Mode / Exam Preparation',
    subtitle: 'Steady, distraction-free noise floors built for mock exams and problem solving',
  },
  {
    id: 'general_study',
    title: 'General Study',
    subtitle: 'Relaxed lo-fi beats and soft instrumental playlists for everyday study blocks',
  },
  {
    id: 'morning_focus',
    title: 'Morning Focus',
    subtitle: 'Warm, uplifting acoustic & dawn ambience for early morning sessions',
  },
  {
    id: 'night_focus',
    title: 'Night Focus',
    subtitle: 'Gentle rainfall and low-luminance evening textures for calm late study',
  },
  {
    id: 'midnight_focus',
    title: 'Midnight Focus',
    subtitle: 'Deep quiet drones and subtle midnight soundscapes for late-night marathons',
  },
];

export const STUDY_MUSIC_TRACKS: StudyMusicTrack[] = [
  // Deep Focus
  {
    id: 'df_brown',
    title: 'Deep Brown Noise Focus Floor',
    artist: 'ORCA Sound Lab',
    style: 'Soundscape · Brown Noise',
    category: 'deep_focus',
    durationLabel: 'Continuous',
    sourceType: 'ambient',
    ambientPreset: 'brown_noise',
  },
  {
    id: 'df_drone',
    title: 'Low Teal Harmonic Drone',
    artist: 'ORCA Sound Lab',
    style: 'Ambient · Harmonic',
    category: 'deep_focus',
    durationLabel: 'Continuous',
    sourceType: 'ambient',
    ambientPreset: 'deep_drone',
  },
  {
    id: 'df_yt_1',
    title: 'Deep Focus Music for Studying & Concentration',
    artist: 'YouTube Official Stream',
    style: 'Ambient Instrumental',
    category: 'deep_focus',
    durationLabel: 'Playlist',
    sourceType: 'youtube',
    youtubeId: '4xDzrJKXOOY',
  },

  // Memorization / Learning
  {
    id: 'mem_pink',
    title: 'Balanced Pink Noise for Recall',
    artist: 'ORCA Sound Lab',
    style: 'Soundscape · Pink Noise',
    category: 'memorization',
    durationLabel: 'Continuous',
    sourceType: 'ambient',
    ambientPreset: 'pink_noise',
  },
  {
    id: 'mem_pad',
    title: 'Warm Memory Pad (Soft Harmonic)',
    artist: 'ORCA Sound Lab',
    style: 'Ambient · Soft Pad',
    category: 'memorization',
    durationLabel: 'Continuous',
    sourceType: 'ambient',
    ambientPreset: 'warm_pad',
  },
  {
    id: 'mem_yt_1',
    title: 'Classical Music for Studying & Brain Power',
    artist: 'YouTube Official Stream',
    style: 'Classical Study Music',
    category: 'memorization',
    durationLabel: 'Long-form',
    sourceType: 'youtube',
    youtubeId: 'mIYzp5rcTvU',
  },

  // Exam Mode / Exam Preparation
  {
    id: 'ex_brown',
    title: 'Exam Room Silence Mask (Brown)',
    artist: 'ORCA Sound Lab',
    style: 'Noise Masking · Steady',
    category: 'exam_mode',
    durationLabel: 'Continuous',
    sourceType: 'ambient',
    ambientPreset: 'brown_noise',
  },
  {
    id: 'ex_rain',
    title: 'Measured Steady Rain (Zero Beats)',
    artist: 'ORCA Sound Lab',
    style: 'Nature Ambience · Rain',
    category: 'exam_mode',
    durationLabel: 'Continuous',
    sourceType: 'ambient',
    ambientPreset: 'soft_rain',
  },
  {
    id: 'ex_yt_1',
    title: 'Alpha Waves — Intense Exam Study Music',
    artist: 'YouTube Official Stream',
    style: 'Concentration Instrumental',
    category: 'exam_mode',
    durationLabel: 'Long-form',
    sourceType: 'youtube',
    youtubeId: 'WPni755-Krg',
  },

  // General Study
  {
    id: 'gs_wind',
    title: 'Open Window Forest Breeze',
    artist: 'ORCA Sound Lab',
    style: 'Nature Ambience · Wind',
    category: 'general_study',
    durationLabel: 'Continuous',
    sourceType: 'ambient',
    ambientPreset: 'forest_wind',
  },
  {
    id: 'gs_yt_1',
    title: 'Lofi Hip Hop Radio — Beats to Study/Relax to',
    artist: 'Lofi Girl (YouTube Official)',
    style: 'Lo-Fi Study Radio',
    category: 'general_study',
    durationLabel: 'Live Stream',
    sourceType: 'youtube',
    youtubeId: 'jfKfPfyJRdk',
  },
  {
    id: 'gs_pad',
    title: 'Gentle Calm Background Texture',
    artist: 'ORCA Sound Lab',
    style: 'Calm Background',
    category: 'general_study',
    durationLabel: 'Continuous',
    sourceType: 'ambient',
    ambientPreset: 'warm_pad',
  },

  // Morning Focus
  {
    id: 'mf_wind',
    title: 'Dawn Clearing Breeze',
    artist: 'ORCA Sound Lab',
    style: 'Morning Ambience',
    category: 'morning_focus',
    durationLabel: 'Continuous',
    sourceType: 'ambient',
    ambientPreset: 'forest_wind',
  },
  {
    id: 'mf_pad',
    title: 'First Light Soft Warm Pad',
    artist: 'ORCA Sound Lab',
    style: 'Acoustic Harmonic',
    category: 'morning_focus',
    durationLabel: 'Continuous',
    sourceType: 'ambient',
    ambientPreset: 'warm_pad',
  },
  {
    id: 'mf_yt_1',
    title: 'Morning Coffee Instrumental Study Music',
    artist: 'YouTube Official Stream',
    style: 'Soft Acoustic Instrumental',
    category: 'morning_focus',
    durationLabel: 'Long-form',
    sourceType: 'youtube',
    youtubeId: 'lTRiuFIWV54',
  },

  // Night Focus
  {
    id: 'nf_rain',
    title: 'Soft Evening Rain on Glass',
    artist: 'ORCA Sound Lab',
    style: 'Ambient Rain',
    category: 'night_focus',
    durationLabel: 'Continuous',
    sourceType: 'ambient',
    ambientPreset: 'soft_rain',
  },
  {
    id: 'nf_drone',
    title: 'Evening Low Frequency Calm',
    artist: 'ORCA Sound Lab',
    style: 'Ambient Drone',
    category: 'night_focus',
    durationLabel: 'Continuous',
    sourceType: 'ambient',
    ambientPreset: 'deep_drone',
  },
  {
    id: 'nf_yt_1',
    title: 'Calm Piano & Ambient Study Music',
    artist: 'YouTube Official Stream',
    style: 'Calm Piano Instrumental',
    category: 'night_focus',
    durationLabel: 'Long-form',
    sourceType: 'youtube',
    youtubeId: '7NOSDKb0HlU',
  },

  // Midnight Focus
  {
    id: 'md_night',
    title: 'Quiet Midnight Air & Crickets',
    artist: 'ORCA Sound Lab',
    style: 'Midnight Soundscape',
    category: 'midnight_focus',
    durationLabel: 'Continuous',
    sourceType: 'ambient',
    ambientPreset: 'night_crickets',
  },
  {
    id: 'md_drone',
    title: 'Deep Midnight Stillness Drone',
    artist: 'ORCA Sound Lab',
    style: 'Deep Ambient',
    category: 'midnight_focus',
    durationLabel: 'Continuous',
    sourceType: 'ambient',
    ambientPreset: 'deep_drone',
  },
  {
    id: 'md_yt_1',
    title: 'Late Night Lofi & Quiet Study Radio',
    artist: 'YouTube Official Stream',
    style: 'Midnight Lo-Fi Stream',
    category: 'midnight_focus',
    durationLabel: 'Live Stream',
    sourceType: 'youtube',
    youtubeId: 'n61ULEU7CO0',
  },
];
