export default function AppShell({ children }) {
  return (
    <main className="app-shell">
      <div className="app-shell__stage">
        {children}
      </div>
    </main>
  );
}
