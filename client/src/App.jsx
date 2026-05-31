import { BrowserRouter, Routes, Route } from 'react-router-dom';
import ClientPage from './pages/ClientPage';
import HostPage from './pages/HostPage';
import './App.css';


function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<ClientPage />} />
        <Route path="/host" element={<HostPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
