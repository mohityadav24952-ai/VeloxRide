import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import RequireRole from './components/RequireRole'
import Loading from './components/Loading'
import Start from './pages/Start'
import Drive from './pages/Drive'
import Login from './pages/Login'
import Signup from './pages/Signup'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import NotFound from './pages/NotFound'

// Loaded on demand, so the first page stays small
const RiderHome = lazy(() => import('./pages/RiderHome'))
const CaptainHome = lazy(() => import('./pages/CaptainHome'))
const History = lazy(() => import('./pages/History'))
const Admin = lazy(() => import('./pages/Admin'))
const Track = lazy(() => import('./pages/Track'))
const Profile = lazy(() => import('./pages/Profile'))

const guard = (role, Page) => <RequireRole role={role} key={role}><Page /></RequireRole>

const App = () => (
  <Suspense fallback={<Loading />}>
    <Routes>
      <Route path='/' element={<Start />} />

      <Route path='/drive' element={<Drive />} />

      <Route path='/login' element={<Login role='user' key='user' />} />
      <Route path='/signup' element={<Signup role='user' key='user' />} />
      <Route path='/home' element={guard('user', RiderHome)} />
      <Route path='/history' element={guard('user', History)} />
      <Route path='/profile' element={guard('user', Profile)} />

      <Route path='/captain-login' element={<Login role='captain' key='captain' />} />
      <Route path='/captain-signup' element={<Signup role='captain' key='captain' />} />
      <Route path='/captain-home' element={guard('captain', CaptainHome)} />
      <Route path='/captain/history' element={guard('captain', History)} />
      <Route path='/captain/profile' element={guard('captain', Profile)} />

      <Route path='/forgot-password' element={<ForgotPassword />} />
      <Route path='/reset-password' element={<ResetPassword />} />
      <Route path='/t/:token' element={<Track />} />
      <Route path='/admin' element={<Admin />} />

      {/* Addresses from the first version of the app */}
      <Route path='/riding' element={<Navigate to='/home' replace />} />
      <Route path='/captain-riding' element={<Navigate to='/captain-home' replace />} />
      <Route path='*' element={<NotFound />} />
    </Routes>
  </Suspense>
)

export default App
