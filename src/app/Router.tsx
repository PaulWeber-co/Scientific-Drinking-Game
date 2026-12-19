import { Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import { useEffect } from 'react';
import { FullLayout, Layout } from './Layout';
import { Onboarding } from '../features/onboarding/Onboarding';
import { GameDetail, GamesScreen } from '../features/games/GamesScreen';
import { LobbyScreen } from '../features/lobby/LobbyScreen';
import { PegelScreen } from '../features/bac/PegelScreen';
import { AlbumScreen } from '../features/camera/AlbumScreen';
import CameraScreen from '../features/camera/CameraScreen';
import { SharedAlbumScreen } from '../features/album/SharedAlbumScreen';
import { ProfileScreen } from '../features/settings/ProfileScreen';
import { PartyScreen } from '../features/party/PartyScreen';
import { Impressum } from '../legal/Impressum';
import { Datenschutz } from '../legal/Datenschutz';
import { usePlayer } from '../store/player';
import { useParty } from '../features/party/PartyContext';
import { useNavDirection } from './navigation';

/**
 * Rechtstexte muessen ohne Umweg erreichbar sein – auch fuer jemanden, der die
 * App noch nie geoeffnet hat. Deshalb umgehen sie den Onboarding-Redirect.
 */
const PUBLIC_PATHS = ['/onboarding', '/impressum', '/datenschutz'];

export function Router() {
  const onboarded = usePlayer((s) => s.onboarded);
  const location = useLocation();
  useNavDirection();

  if (!onboarded && !PUBLIC_PATHS.includes(location.pathname)) {
    return (
      <Navigate
        to="/onboarding"
        replace
        state={{ returnTo: `${location.pathname}${location.search}` }}
      />
    );
  }

  return (
    <Routes>
      <Route element={<FullLayout />}>
        <Route path="/onboarding" element={<Onboarding />} />
        <Route path="/spiel" element={<PartyScreen />} />
        <Route path="/kamera" element={<CameraScreen />} />
        <Route path="/album/geteilt/:id" element={<SharedAlbumScreen />} />
        <Route path="/impressum" element={<Impressum />} />
        <Route path="/datenschutz" element={<Datenschutz />} />
      </Route>
      <Route element={<Layout />}>
        <Route path="/" element={<GamesScreen />} />
        {/* Alte Route: gespeicherte Links und der Rücksprung aus
            einem Spiel sollen nicht ins Leere laufen. */}
        <Route path="/spiele" element={<Navigate to="/" replace />} />
        <Route path="/spiele/:id" element={<GameDetail />} />
        <Route path="/lobby" element={<LobbyWithInvite />} />
        <Route path="/pegel" element={<PegelScreen />} />
        <Route path="/album" element={<AlbumScreen />} />
        <Route path="/profil" element={<ProfileScreen />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

/** Nimmt ?code=XXXX aus einem geteilten Einladungslink entgegen. */
function LobbyWithInvite() {
  const [params, setParams] = useSearchParams();
  const party = useParty();
  const invite = params.get('code');

  useEffect(() => {
    if (!invite || party.code) return;
    party.joinOnline(invite).catch(() => {});
    setParams({}, { replace: true });
  }, [invite, party, setParams]);

  return <LobbyScreen />;
}
