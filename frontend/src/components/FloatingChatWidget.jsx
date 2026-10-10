import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Bot, Sparkles, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export default function FloatingChatWidget() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const [isHovered, setIsHovered] = useState(false);

  // Không hiển thị nút nổi nếu đang ở chính trang /chat
  if (location.pathname === '/chat') {
    return null;
  }

  return (
    <div
      style={{ position: 'relative' }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <button
        onClick={() => navigate('/chat')}
        className="floating-chat-btn"
        aria-label="Trò chuyện với Trợ lý AI"
        title="Trò chuyện với Trợ lý AI"
      >
        <Bot size={28} />
      </button>

      {isHovered && (
        <div className="floating-chat-tooltip">
          <Sparkles size={14} color="#f59e0b" />
          <span>{t('chat.floating_tooltip', 'Trợ lý AI Vietual')}</span>
        </div>
      )}
    </div>
  );
}
