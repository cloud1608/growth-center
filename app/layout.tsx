import './globals.css';
import '@fontsource/fraunces/400.css'; import '@fontsource/fraunces/600.css'; import '@fontsource/fraunces/400-italic.css';
import '@fontsource/ibm-plex-sans/400.css'; import '@fontsource/ibm-plex-sans/500.css'; import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/jetbrains-mono/500.css'; import '@fontsource/jetbrains-mono/700.css';
export const metadata = { title: 'Growth Center — Mumbai Inter-College Fest 2027', description: 'Attendee growth command center with AI Copilot' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
