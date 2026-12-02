import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Bot, Sparkles, ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export default function FloatingChatWidget({ onOpenEmergency }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const [hoveredBtn, setHoveredBtn] = useState(null);

  const isChatPage = location.pathname === '/chat';

  return (
    <div className="floating-action-dock" aria-label="Hỗ trợ nhanh">
      {/* Nút Khẩn cấp SOS kèm hiệu ứng sóng radar & bung nhãn */}
      <div
        className="floating-dock-item"
        onMouseEnter={() => setHoveredBtn('sos')}
        onMouseLeave={() => setHoveredBtn(null)}
      >
        {hoveredBtn === 'sos' && (
          <div className="floating-chat-tooltip floating-sos-tooltip">
            <ShieldAlert size={14} color="#ef4444" />
            <span>{t('emergency_hub.sos_tooltip', 'SOS Khẩn cấp 115 / 113')}</span>
          </div>
        )}
        <button
          type="button"
          onClick={() => (onOpenEmergency ? onOpenEmergency() : navigate('/emergency'))}
          className="floating-sos-btn"
          aria-label="Hỗ trợ khẩn cấp SOS 115/113"
          title="Hỗ trợ khẩn cấp SOS 115/113"
        >
          <span className="floating-sos-ring" aria-hidden="true" />
          <span className="floating-sos-ring floating-sos-ring-delay" aria-hidden="true" />
          <ShieldAlert size={22} className="floating-sos-icon" />
          <span className="floating-sos-label">SOS</span>
        </button>
      </div>

      {/* Nút Trợ lý AI Chatbot (ẩn khi đang ở /chat) — Đồng nhất hiệu ứng với nút SOS */}
      {!isChatPage && (
        <div
          className="floating-dock-item"
          onMouseEnter={() => setHoveredBtn('chat')}
          onMouseLeave={() => setHoveredBtn(null)}
        >
          {hoveredBtn === 'chat' && (
            <div className="floating-chat-tooltip">
              <Sparkles size={14} color="#0284c7" />
              <span>{t('chat.floating_tooltip', 'Trợ lý AI Vietual')}</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => navigate('/chat')}
            className="floating-chat-btn"
            aria-label="Trò chuyện với Trợ lý AI"
            title="Trò chuyện với Trợ lý AI"
          >
            <span className="floating-chat-ring" aria-hidden="true" />
            <span className="floating-chat-ring floating-chat-ring-delay" aria-hidden="true" />
            <Bot size={23} className="floating-chat-icon" />
            <span className="floating-chat-label">AI Chat</span>
          </button>
        </div>
      )}
    </div>
  );
}
