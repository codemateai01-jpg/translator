import React, { useState } from 'react';
import { Headset, Smartphone } from 'lucide-react';
import TranslatorPanel from './TranslatorPanel';

function App() {
  const [role, setRole] = useState<'agent' | 'customer' | null>(null);

  if (role) {
    return <TranslatorPanel role={role} onExit={() => setRole(null)} />;
  }

  return (
    <div className="app-container">
      <div style={{ textAlign: 'center', marginBottom: '3rem', marginTop: '2rem' }}>
        <h1 className="title" style={{ fontSize: '3rem', marginBottom: '1rem' }}>Deploying Aitel Translator</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '1.2rem' }}>Experience Real-Time Multilingual Communication</p>
      </div>

      <div className="role-selection">
        {/* Agent Role Card */}
        <div className="role-card" onClick={() => setRole('agent')}>
          <div className="role-icon">
            <Headset />
          </div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: '500' }}>Customer Care Agent</h2>
          <p style={{ textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Interface for the agent. Speak in your native language, we will translate it instantly for the customer.
          </p>
        </div>

        {/* Customer Role Card */}
        <div className="role-card" onClick={() => setRole('customer')}>
          <div className="role-icon">
            <Smartphone />
          </div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: '500' }}>Customer</h2>
          <p style={{ textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Interface for the caller. Hear the agent in your local language and reply naturally.
          </p>
        </div>
      </div>
    </div>
  );
}

export default App;
