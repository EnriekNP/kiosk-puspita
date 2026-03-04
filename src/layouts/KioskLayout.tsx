import { Outlet } from 'react-router-dom';

export default function KioskLayout() {
  return (
    <div className="relative w-full h-screen bg-bg-light overflow-hidden">
      {/* Main Content Area (contains the Pindai Struk text and Scanner Box) */}
      <main className="w-full h-full">
        <Outlet />
      </main>
    </div>
  );
}