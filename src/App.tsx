import { useRoute } from './lib/router';
import { Shell } from './components/Layout';
import { ModalHost, Toasts } from './components/Modals';
import Home from './pages/Home';
import Search from './pages/Search';
import Library from './pages/Library';
import PlaylistPage from './pages/Playlist';
import PlayerPage from './pages/Player';

export default function App() {
  const route = useRoute();
  let page;
  if (route === '/' ) page = <Home />;
  else if (route.startsWith('/search')) page = <Search />;
  else if (route === '/library/videos') page = <Library tab="videos" />;
  else if (route.startsWith('/library')) page = <Library tab="playlists" />;
  else if (route === '/liked') page = <Library tab="liked" />;
  else if (route === '/recent') page = <Library tab="recent" />;
  else if (route.startsWith('/playlist/')) page = <PlaylistPage id={route.split('/')[2]} />;
  else if (route === '/player') page = <PlayerPage />;
  else page = <Home />;
  return (
    <Shell>
      {page}
      <ModalHost />
      <Toasts />
    </Shell>
  );
}
