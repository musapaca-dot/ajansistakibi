import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './lib/auth';
import { TimerProvider } from './components/timer';
import { Layout } from './components/Layout';
import { Login } from './pages/Login';
import { Today } from './pages/Today';
import { Jobs } from './pages/Jobs';
import { NewJob } from './pages/NewJob';
import { JobDetail } from './pages/JobDetail';
import { Proof } from './pages/Proof';
import { PublicProof } from './pages/PublicProof';
import { Approvals } from './pages/Approvals';
import { Timesheet } from './pages/Timesheet';
import { TimeApprovals } from './pages/TimeApprovals';
import { Capacity } from './pages/Capacity';
import { Traffic } from './pages/Traffic';
import { Clients } from './pages/Clients';
import { Settings } from './pages/Settings';
import { Portal } from './pages/Portal';

export function App() {
  const { me, ready } = useAuth();
  return (
    <Routes>
      <Route path="/p/:token" element={<PublicProof />} />
      <Route path="*" element={!ready ? null : !me ? <Login /> : (
        <TimerProvider>
          <Routes>
            <Route element={<Layout />}>
              {me.role === 'client' ? (
                <>
                  <Route index element={<Portal />} />
                  <Route path="onay/:id" element={<Proof />} />
                  <Route path="*" element={<Navigate to="/" />} />
                </>
              ) : (
                <>
                  <Route index element={<Today />} />
                  <Route path="isler" element={<Jobs />} />
                  <Route path="isler/yeni" element={<NewJob />} />
                  <Route path="isler/:id" element={<JobDetail />} />
                  <Route path="onay/:id" element={<Proof />} />
                  <Route path="onaylar" element={<Approvals />} />
                  <Route path="zaman" element={<Timesheet />} />
                  <Route path="zaman/onay" element={<TimeApprovals />} />
                  <Route path="kapasite" element={<Capacity />} />
                  <Route path="trafik" element={<Traffic />} />
                  <Route path="musteriler" element={<Clients />} />
                  <Route path="ayarlar" element={<Settings />} />
                  <Route path="*" element={<Navigate to="/" />} />
                </>
              )}
            </Route>
          </Routes>
        </TimerProvider>
      )} />
    </Routes>
  );
}
