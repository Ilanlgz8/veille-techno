const base = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
const I = (paths) => (props) => <svg {...base} {...props}>{paths}</svg>;

export const SearchIcon = I(<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>);
export const CheckIcon = I(<path d="m5 12 5 5 9-10" />);
export const CloseIcon = I(<path d="M6 6l12 12M18 6 6 18" />);
export const ArrowLeft = I(<path d="M15 18 9 12l6-6" />);
export const ArrowRight = I(<path d="m9 18 6-6-6-6" />);
export const ArrowUp = I(<path d="m6 15 6-6 6 6" />);
export const ArrowUpRight = I(<path d="M7 17 17 7M8 7h9v9" />);
export const ExternalIcon = I(<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />);
export const HomeIcon = I(<><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V20h14V9.5" /></>);
export const BoltIcon = I(<path d="M13 2 4 14h7l-1 8 9-12h-7z" />);
export const EyeOffIcon = I(<><path d="M3 3l18 18" /><path d="M10.6 5.1A9.9 9.9 0 0 1 12 5c5 0 9 4.5 10 7a13 13 0 0 1-3 4.2M6.6 6.6C4.3 8 2.7 10.1 2 12c1 2.5 5 7 10 7a9.8 9.8 0 0 0 5.4-1.6" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>);
export const SlidersIcon = I(<><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></>);
export const DownloadIcon = I(<><path d="M12 4v11" /><path d="m7 10 5 5 5-5" /><path d="M5 20h14" /></>);
export const StarIcon = ({ filled, ...p }) => (
  <svg {...base} {...p} fill={filled ? 'currentColor' : 'none'}><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" /></svg>
);

// Icônes des sujets
const TOPIC = {
  code: <><path d="m8 7-5 5 5 5" /><path d="m16 7 5 5-5 5" /><path d="m14 4-4 16" /></>,
  sparkles: <><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" /></>,
  phone: <><rect x="6" y="2.5" width="12" height="19" rx="3" /><path d="M11 18h2" /></>,
  shield: <><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.1 7.5 9.5 4.3-1.4 7.5-4.9 7.5-9.5V6z" /><path d="m9 12 2 2 4-4" /></>,
  news: <><rect x="3" y="4" width="14" height="16" rx="2" /><path d="M17 8h3v10a2 2 0 0 1-2 2" /><path d="M7 8h6M7 12h6M7 16h4" /></>,
  home: <><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V20h14V9.5" /></>,
};
export const TopicIcon = ({ name, ...p }) => <svg {...base} {...p}>{TOPIC[name] ?? TOPIC.news}</svg>;
