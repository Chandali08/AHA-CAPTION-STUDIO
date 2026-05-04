export interface Caption {
  id: string;
  start: number; // in seconds
  end: number;   // in seconds
  text: string;
  confidence?: number; // 0-1 score
  style?: CaptionStyle;
}

export interface CaptionStyle {
  fontSize?: number;
  color?: string;
  backgroundColor?: string;
  fontFamily?: string;
  fontWeight?: string;
  textAlign?: 'left' | 'center' | 'right';
  animation?: 'none' | 'fade' | 'pop' | 'slide' | 'typewriter';
  shadow?: boolean;
}

export const FONTS = [
  'Inter', 
  'Space Grotesk', 
  'Outfit', 
  'JetBrains Mono', 
  'Playfair Display', 
  'Bebas Neue',
  'Montserrat'
];

export const ANIMATIONS = [
  { id: 'none', label: 'None' },
  { id: 'fade', label: 'Fade In' },
  { id: 'pop', label: 'Pop' },
  { id: 'slide', label: 'Slide Up' },
  { id: 'typewriter', label: 'Typewriter' },
];

export enum ProcessingStatus {
  IDLE = 'IDLE',
  EXTRACTING_AUDIO = 'EXTRACTING_AUDIO',
  TRANSCRIBING = 'TRANSCRIBING',
  TRANSLATING = 'TRANSLATING',
  GENERATING_SPEECH = 'GENERATING_SPEECH',
  RENDERING = 'RENDERING',
  COMPLETED = 'COMPLETED',
  ERROR = 'ERROR'
}

export interface ExportResolution {
  label: string;
  width: number;
  height: number;
}

export interface Draft {
  id: string;
  userId: string;
  title: string;
  captions: Caption[];
  selectedLang: string;
  videoName?: string;
  createdAt: any;
  updatedAt: any;
}

export const EXPORT_RESOLUTIONS: ExportResolution[] = [
  { label: 'Original', width: 0, height: 0 },
  { label: '720p (HD)', width: 1280, height: 720 },
  { label: '1080p (FHD)', width: 1920, height: 1080 },
];

export interface LanguageOption {
  code: string;
  name: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'ur-PK', name: 'Urdu (Pakistan)' },
  { code: 'pa-PK', name: 'Punjabi (Pakistan)' },
  { code: 'sd-PK', name: 'Sindhi (Pakistan)' },
  { code: 'ps-PK', name: 'Pashto (Pakistan)' },
  { code: 'bal-PK', name: 'Balochi (Pakistan)' },
  { code: 'skr-PK', name: 'Saraiki (Pakistan)' },
  { code: 'hno-PK', name: 'Hindko (Pakistan)' },
  { code: 'en-US', name: 'English' },
  { code: 'es-ES', name: 'Spanish' },
  { code: 'fr-FR', name: 'French' },
  { code: 'ja-JP', name: 'Japanese' },
  { code: 'zh-CN', name: 'Chinese' },
  { code: 'it-IT', name: 'Italian' },
  { code: 'pt-BR', name: 'Portuguese' },
  { code: 'ru-RU', name: 'Russian' },
  { code: 'de-DE', name: 'German' },
  { code: 'hi-IN', name: 'Hindi' },
  { code: 'ar-SA', name: 'Arabic' },
];