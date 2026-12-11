import { useState } from 'react';
import { Mail, Phone, MapPin, Send, AlertCircle } from 'lucide-react';

const INITIAL_FORM_DATA = {
  name: '',
  email: '',
  subject: 'General Inquiry',
  message: '',
};

export default function ContactPage() {
  const [formData, setFormData] = useState(INITIAL_FORM_DATA);
  const [submitNotice, setSubmitNotice] = useState(null);

  const handleSubmit = (e) => {
    e.preventDefault();
    setSubmitNotice(
      'Direct web inquiry submission is currently unavailable because no backend support endpoint is connected. Please retain or copy your message locally or use an authenticated clinical portal.'
    );
  };

  const handleReset = () => {
    setFormData(INITIAL_FORM_DATA);
    setSubmitNotice(null);
  };

  return (
    <div style={{ maxWidth: '1280px', margin: '40px auto 100px', padding: '0 24px' }}>
      <div style={{ textAlign: 'center', marginBottom: '40px' }}>
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '6px 16px',
          borderRadius: '30px',
          background: 'rgba(197, 22, 54, 0.08)',
          color: 'var(--crimson-primary)',
          fontSize: '0.8rem',
          fontWeight: 700,
          textTransform: 'uppercase',
          marginBottom: '12px',
        }}>
          <Phone size={14} />
          <span>24/7 Transfusion Helpdesk</span>
        </div>
        <h1 style={{ fontSize: 'clamp(2rem, 3.5vw, 2.8rem)', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '12px' }}>
          Contact HaemaLink Support
        </h1>
        <p style={{ color: 'var(--text-secondary)', maxWidth: '580px', margin: '0 auto', fontSize: '1rem' }}>
          Have questions about donor registration, institutional partnerships, or technical APIs? Our support team is on standby.
        </p>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
        gap: '40px',
      }}>
        {/* Left: Contact Information Cards */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="glass-panel" style={{ padding: '28px', borderRadius: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '12px' }}>
              <div style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                background: 'rgba(197, 22, 54, 0.1)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--crimson-primary)',
              }}>
                <Phone size={22} />
              </div>
              <div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>Emergency Transfusion Line</div>
                <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary)' }}>1800-HAEMA-HELP (Toll Free)</div>
              </div>
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: 0 }}>
              Available 24 hours a day, 7 days a week for hospitals and emergency cases.
            </p>
          </div>

          <div className="glass-panel" style={{ padding: '28px', borderRadius: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '12px' }}>
              <div style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                background: 'rgba(2, 132, 199, 0.1)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#0284c7',
              }}>
                <Mail size={22} />
              </div>
              <div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>Official Medical Communications (Sample)</div>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)' }}>support@haemalink-sample.org</div>
              </div>
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: 0 }}>
              For institutional credentialing, hospital onboarding, and research inquiries.
            </p>
          </div>

          <div className="glass-panel" style={{ padding: '28px', borderRadius: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '12px' }}>
              <div style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                background: 'rgba(16, 185, 129, 0.1)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#059669',
              }}>
                <MapPin size={22} />
              </div>
              <div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>Healthcare Systems Headquarters</div>
                <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-primary)' }}>BioTech Research Park, Sector 5</div>
              </div>
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: 0 }}>
              Mumbai / Bengaluru Health Corridor, India (Placeholder Location).
            </p>
          </div>
        </div>

        {/* Right: Contact Form */}
        <div className="glass-panel" style={{ padding: '36px', borderRadius: '28px', background: 'rgba(255, 255, 255, 0.95)' }}>
          <div style={{
            padding: '12px 16px',
            borderRadius: '12px',
            background: '#fffbeb',
            border: '1px solid #fde68a',
            color: '#92400e',
            fontSize: '0.82rem',
            lineHeight: 1.5,
            marginBottom: '18px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px',
          }}>
            <AlertCircle size={17} style={{ flexShrink: 0, marginTop: '2px', color: '#b45309' }} />
            <div>
              <strong>Support form submission unavailable:</strong> This form is a UI preview and does not transmit messages to a live backend support desk yet.
            </div>
          </div>

          {submitNotice && (
            <div role="status" style={{
              padding: '12px 16px',
              borderRadius: '12px',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#b91c1c',
              fontSize: '0.82rem',
              marginBottom: '16px',
            }}>
              {submitNotice}
            </div>
          )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <h3 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '4px' }}>
                Inquiry Form (Preview)
              </h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
                Leave a message for our clinical liaison and engineering teams.
              </p>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                  Your Full Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Dr. A. Sharma"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    border: '1px solid var(--glass-border)',
                    fontSize: '0.92rem',
                    fontFamily: 'inherit',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  placeholder="name@organization.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    border: '1px solid var(--glass-border)',
                    fontSize: '0.92rem',
                    fontFamily: 'inherit',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                  Topic of Inquiry
                </label>
                <select
                  value={formData.subject}
                  onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    border: '1px solid var(--glass-border)',
                    fontSize: '0.92rem',
                    fontFamily: 'inherit',
                    background: '#ffffff',
                  }}
                >
                  <option value="General Inquiry">General Platform Inquiry</option>
                  <option value="Hospital Onboarding">Hospital / Blood Bank Onboarding</option>
                  <option value="Donor Records">Donor Profile or De-listing</option>
                  <option value="Technical API">Developer & API Integration</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                  Message *
                </label>
                <textarea
                  rows="4"
                  required
                  placeholder="How can our clinical coordinator team assist you?"
                  value={formData.message}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    border: '1px solid var(--glass-border)',
                    fontSize: '0.92rem',
                    fontFamily: 'inherit',
                    resize: 'vertical',
                  }}
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '6px' }}>
                <button
                  type="submit"
                  disabled
                  aria-disabled="true"
                  className="btn-primary"
                  style={{ padding: '14px 20px', fontSize: '0.95rem', flex: 1, opacity: 0.6, cursor: 'not-allowed' }}
                >
                  <Send size={16} />
                  <span>Submission Unavailable (No Backend Endpoint)</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="btn-secondary"
                  style={{ padding: '14px 18px', fontSize: '0.9rem' }}
                >
                  Clear Form
                </button>
              </div>
            </form>
        </div>
      </div>
    </div>
  );
}
