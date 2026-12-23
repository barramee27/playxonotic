import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import Home from './pages/Home';

const Login = lazy(() => import('./pages/Login'));
const Signup = lazy(() => import('./pages/Signup'));
const Play = lazy(() => import('./pages/Play'));

const PAGE_TITLES = {
  '/': 'PlayXonotic — Play Xonotic Free in Your Browser',
  '/play': 'Play — PlayXonotic',
  '/login': 'Log In — PlayXonotic',
  '/signup': 'Sign Up — PlayXonotic',
};

function TitleSync() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = PAGE_TITLES[pathname] || 'PlayXonotic';
  }, [pathname]);
  return null;
}

function PageFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center pt-16">
      <div className="w-8 h-8 rounded-full border-2 border-xon-primary border-t-transparent animate-spin" />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <TitleSync />
      <AuthProvider>
        <div className="min-h-screen flex flex-col">
          <Navbar />
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="/play" element={<Play />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
          <Footer />
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
}
